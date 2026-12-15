package learning

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgtype"
)

// SkillMastery aggregates the owner's own per-skill mastery from the
// append-only learning_event attempt log (same derivation the educator
// snapshot uses, but scoped to the signed-in learner and unfiltered by
// sharing). masteryPct is the average scored evidence per skill.
//
// Only server-trusted sources count: detail.fsrsGrade (POST /api/reviews/grade)
// or detail.scheduler (memory-house). Client-pushed learning_event rows without
// those keys are ignored. Score prefers learningEvent fields when present,
// otherwise maps fsrsGrade.rating (>= 3 → 100, else 0).
const skillMasterySQL = `
select mastery.skill_id,
       mastery.mastery_pct,
       mastery.evidence_count,
       representative.problem_id as rep_item_id
from (
  select skill_id,
         round(avg(score))::int as mastery_pct,
         count(*)::int as evidence_count
  from public.learning_skill_evidence
  where profile_id = $1 and created_at >= $3
  group by skill_id
  order by mastery_pct asc, evidence_count desc, skill_id
  limit $2
) mastery
cross join lateral (
  select evidence.problem_id
  from public.learning_skill_evidence evidence
  where evidence.profile_id = $1
    and evidence.skill_id = mastery.skill_id
    and evidence.created_at >= $3
  order by evidence.score asc, evidence.created_at desc
  limit 1
) representative
order by mastery.mastery_pct asc, mastery.evidence_count desc, mastery.skill_id`

func (r *Repository) SkillMastery(ctx context.Context, ownerID string, limit int) ([]SkillMasteryStat, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	if limit <= 0 || limit > maxMasterySkills {
		limit = maxMasterySkills
	}
	// Window recent evidence so mastery/recommendations stay O(recent) as
	// attempt history grows (indexes are profile_id + created_at).
	const masteryLookback = 180 * 24 * time.Hour
	since := time.Now().UTC().Add(-masteryLookback)
	rows, err := r.db.Pool().Query(ctx, skillMasterySQL, uid, int32(limit), since)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []SkillMasteryStat
	for rows.Next() {
		var stat SkillMasteryStat
		if err := rows.Scan(&stat.SkillID, &stat.MasteryPct, &stat.EvidenceCount, &stat.RepItemID); err != nil {
			return nil, err
		}
		out = append(out, stat)
	}
	return out, rows.Err()
}

// ProblemMistakes returns the latest wrong answer from each learner for one
// problem. Learner ids stay inside the query; the miner receives answer text
// only, ordered newest-first and capped by limit.
func (r *Repository) ProblemMistakes(ctx context.Context, problemID string, limit int) ([]MistakeSample, error) {
	if limit <= 0 || limit > 2000 {
		limit = 2000
	}
	// Callers often pass a catalog item id; attempts may store either the item
	// id or the content problem_id. Match both so misconception mining sees data.
	rows, err := r.db.Pool().Query(ctx, `
select latest.picked
from (
  select distinct on (pa.profile_id)
    pa.profile_id, coalesce(pa.detail #>> '{picked}', '') as picked,
    pa.created_at, pa.id
  from public.problem_attempts pa
  where pa.correct = false
    and btrim(coalesce(pa.detail #>> '{picked}', '')) <> ''
    and pa.problem_id in (
      select $1::text
      union all
      select i.problem_id from public.items i
        where i.id = $1 and i.problem_id is not null and i.problem_id <> ''
      union all
      select i.id from public.items i
        where i.problem_id = $1 and i.archived_at is null
    )
  order by pa.profile_id, pa.created_at desc, pa.id desc
) latest
order by latest.created_at desc, latest.id desc
limit $2`, problemID, int32(limit))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []MistakeSample
	for rows.Next() {
		var m MistakeSample
		if err := rows.Scan(&m.Picked); err != nil {
			return nil, err
		}
		out = append(out, m)
	}
	return out, rows.Err()
}

// PrereqEdges returns the authored prerequisite edges from the content catalog:
// one row per (item, prerequisite-item) pair unnested from items.prereqs.
func (r *Repository) PrereqEdges(ctx context.Context) ([]PrereqEdge, error) {
	rows, err := r.db.Pool().Query(ctx, `
select i.id as item_id, p as prereq_id
from public.items i
cross join lateral unnest(i.prereqs) as p
where i.prereqs is not null and array_length(i.prereqs, 1) > 0
  and i.published_at is not null and i.archived_at is null`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []PrereqEdge
	for rows.Next() {
		var e PrereqEdge
		if err := rows.Scan(&e.ItemID, &e.PrereqID); err != nil {
			return nil, err
		}
		if e.ItemID != "" && e.PrereqID != "" && e.ItemID != e.PrereqID {
			out = append(out, e)
		}
	}
	return out, rows.Err()
}

// AttemptOutcomes returns per-(learner, item) first-attempt time and whether the
// learner ever succeeded, plus the first success time. It powers the offline
// prerequisite-graph audit; identities are opaque profile ids used only for
// grouping. Capped by limit.
func (r *Repository) AttemptOutcomes(ctx context.Context, limit int) ([]AttemptOutcome, error) {
	// Ceiling is headroom above the only caller's cap (maxPrereqAuditOutcomes+1
	// in prereq_audit.go), not a real default: a future caller passing
	// limit<=0 should not accidentally materialize half a million rows.
	const maxAttemptOutcomes = 100_000
	if limit <= 0 || limit > maxAttemptOutcomes {
		limit = maxAttemptOutcomes
	}
	// Emit catalog item ids so scores join authored prereq edges (item↔item).
	// Attempts may store either item id or content problem_id; left-join items
	// and prefer the item id when resolvable.
	//
	// problem_attempts is an append-only, ever-growing attempt log (see
	// db/migrations/018_learning_progress.sql) and this query has no other
	// selective predicate — every call previously aggregated the ENTIRE table
	// before the limit above ever applied, holding a pooled connection for
	// however long that took, and getting slower every month regardless of
	// this function's own limit. The audit is already a heuristic over a
	// capped sample (see maxPrereqAuditOutcomes in prereq_audit.go), so a
	// recent window is consistent with its existing design intent, not a
	// behavior change to it. Backed by problem_attempts_created_idx
	// (db/migrations/204_problem_attempts_created_index.sql).
	//
	// The attempt -> item mapping is resolved once over the published problem
	// items and hash-joined, rather than probed per attempt row with an OR across
	// two columns. An item whose own id matches wins over one that only links the
	// problem, as before.
	rows, err := r.db.Pool().Query(ctx, `
with eligible as (
  select it.id, it.problem_id
  from public.items it
  where it.archived_at is null
    and it.published_at is not null
    and it.kind = 'problem'
),
resolved as (
  select ref, (array_agg(item_id order by rank, item_id))[1] as item_id
  from (
    select id as ref, id as item_id, 0 as rank from eligible
    union all
    select problem_id, id, 1 from eligible where problem_id is not null
  ) refs
  group by ref
)
select pa.profile_id::text as profile_id,
       coalesce(i.item_id, pa.problem_id) as problem_id,
       min(pa.created_at) as first_at,
       bool_or(pa.correct) as ever_correct,
       min(pa.created_at) filter (where pa.correct) as first_correct_at
from public.problem_attempts pa
left join resolved i on i.ref = pa.problem_id
where pa.created_at > now() - interval '180 days'
group by pa.profile_id, coalesce(i.item_id, pa.problem_id)
order by pa.profile_id
limit $1`, int32(limit))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []AttemptOutcome
	for rows.Next() {
		var o AttemptOutcome
		var firstCorrect pgtype.Timestamptz
		if err := rows.Scan(&o.ProfileID, &o.ProblemID, &o.FirstAt, &o.EverCorrect, &firstCorrect); err != nil {
			return nil, err
		}
		if firstCorrect.Valid {
			t := firstCorrect.Time
			o.FirstCorrectAt = &t
		}
		out = append(out, o)
	}
	return out, rows.Err()
}
