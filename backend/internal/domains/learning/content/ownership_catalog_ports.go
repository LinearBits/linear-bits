package content

import (
	"context"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
)

// on is where a catalog read runs: the caller's batch or transaction, or the
// pool when q is nil.
func (r *Repository) on(q database.DBTX) database.DBTX {
	if q != nil {
		return q
	}
	return r.db.Pool()
}

// PrereqEdges returns authored (item_id, prereq_id) prerequisite edges from live published items.
func (r *Repository) PrereqEdges(ctx context.Context) ([]PrereqEdgeRow, error) {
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
	var out []PrereqEdgeRow
	for rows.Next() {
		var e PrereqEdgeRow
		if err := rows.Scan(&e.ItemID, &e.PrereqID); err != nil {
			return nil, err
		}
		if e.ItemID != "" && e.PrereqID != "" && e.ItemID != e.PrereqID {
			out = append(out, e)
		}
	}
	return out, rows.Err()
}

// PublishedProblemItemMap maps problem_id and item_id references to canonical item_id.
func (r *Repository) PublishedProblemItemMap(ctx context.Context) (map[string]string, error) {
	rows, err := r.db.Pool().Query(ctx, `
with eligible as (
  select it.id, it.problem_id
  from public.items it
  where it.archived_at is null
    and it.published_at is not null
    and it.kind = 'problem'
)
select ref, (array_agg(item_id order by rank, item_id))[1] as item_id
from (
  select id as ref, id as item_id, 0 as rank from eligible
  union all
  select problem_id, id, 1 from eligible where problem_id is not null
) refs
group by ref`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make(map[string]string)
	for rows.Next() {
		var ref, itemID string
		if err := rows.Scan(&ref, &itemID); err != nil {
			return nil, err
		}
		out[ref] = itemID
	}
	return out, rows.Err()
}

// TypeAlongItemRequirements returns required flags for live published items keyed by item ID.
func (r *Repository) TypeAlongItemRequirements(ctx context.Context, itemIDs []string) (map[string]bool, error) {
	out := make(map[string]bool, len(itemIDs))
	if len(itemIDs) == 0 {
		return out, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select i.id,
       case
         when i.kind = 'problem' then exists (
           select 1 from public.solutions s
           where s.problem_id = coalesce(nullif(i.problem_id, ''), i.id)
             and length(btrim(s.code)) > 0
         )
         when i.kind = 'reading' then
           coalesce(i.lesson_body, '{}'::jsonb) @? '$.** ? (@.kind == "code")'
         else false
       end as required
from public.items i
join public.courses c on c.id = i.course_id and c.archived_at is null
left join public.topics t on t.id = i.topic_id and t.course_id = i.course_id
left join public.problems p on p.id = coalesce(nullif(i.problem_id, ''), i.id)
where i.id = any($1::text[])
  and i.archived_at is null
  and i.published_at is not null
  and (i.topic_id is null or (t.id is not null and t.archived_at is null))
  and (i.kind <> 'problem' or (p.id is not null and p.archived_at is null))`, itemIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var required bool
		if err := rows.Scan(&id, &required); err != nil {
			return nil, err
		}
		out[id] = required
	}
	return out, rows.Err()
}

// CourseEvidenceCatalogItems lists live required items for one course (or all when courseID == "").
func (r *Repository) CourseEvidenceCatalogItems(ctx context.Context, q database.DBTX, courseID string) ([]CourseEvidenceCatalogItem, error) {
	var courseArg *string
	if strings.TrimSpace(courseID) != "" {
		c := strings.TrimSpace(courseID)
		courseArg = &c
	}
	rows, err := r.on(q).Query(ctx, `
select i.course_id, i.id, i.kind,
       coalesce(i.content_version, '1'),
       case when i.kind = 'quiz' then 100 else coalesce(i.pass_pct, 100) end,
       coalesce(nullif(i.problem_id, ''), i.id),
       coalesce(nullif(p.plugin_id, ''), p.id, '')
from public.items i
join public.courses c on c.id = i.course_id and c.archived_at is null
left join public.topics t on t.id = i.topic_id and t.course_id = i.course_id
left join public.problems p on p.id = coalesce(nullif(i.problem_id, ''), i.id)
where ($1::text is null or i.course_id = $1::text)
  and i.archived_at is null
  and i.published_at is not null
  and t.id is not null and t.archived_at is null
  and (i.kind <> 'problem' or (p.id is not null and p.archived_at is null))
  and coalesce(
        i.required_for_completion,
        coalesce(i.curriculum_role, case
          when i.kind = 'reading' then 'core'
          when i.kind = 'quiz' then 'assessment'
          when i.kind = 'problem' and coalesce(i.topic_id, '') like 'prep-%-all' then 'reference'
          else 'core'
        end) in ('core', 'assessment')
      )
  and coalesce(i.curriculum_role, case
        when i.kind = 'reading' then 'core'
        when i.kind = 'quiz' then 'assessment'
        when i.kind = 'problem' and coalesce(i.topic_id, '') like 'prep-%-all' then 'reference'
        else 'core'
      end) <> 'reference'
order by i.course_id, t.sort_order, t.id, i.sort_order, i.id`, courseArg)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []CourseEvidenceCatalogItem
	for rows.Next() {
		var it CourseEvidenceCatalogItem
		if err := rows.Scan(&it.CourseID, &it.ItemID, &it.Kind, &it.ContentVersion, &it.PassPct, &it.ProblemKey, &it.PluginKey); err != nil {
			return nil, err
		}
		out = append(out, it)
	}
	return out, rows.Err()
}

// PublishedReadingIDsAll returns all live published reading item IDs.
func (r *Repository) PublishedReadingIDsAll(ctx context.Context, q database.DBTX) ([]string, error) {
	rows, err := r.on(q).Query(ctx, `
select i.id
from public.items i
join public.courses c on c.id = i.course_id and c.archived_at is null
left join public.topics t on t.id = i.topic_id and t.course_id = i.course_id
where i.kind = 'reading'
  and i.archived_at is null
  and i.published_at is not null
  and (i.topic_id is null or (t.id is not null and t.archived_at is null))`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out = append(out, id)
	}
	return out, rows.Err()
}

// ItemToProblemMap maps every problem-kind item whose problem has another id to
// that problem, live or not.
func (r *Repository) ItemToProblemMap(ctx context.Context, q database.DBTX) (map[string]string, error) {
	rows, err := r.on(q).Query(ctx, `
select i.id, i.problem_id
from public.items i
where i.kind = 'problem' and nullif(i.problem_id, '') is not null and i.problem_id <> i.id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]string{}
	for rows.Next() {
		var itemID, problemID string
		if err := rows.Scan(&itemID, &problemID); err != nil {
			return nil, err
		}
		out[itemID] = problemID
	}
	return out, rows.Err()
}

// RewardTopicProblemsList returns all live published topics and their problem items.
func (r *Repository) RewardTopicProblemsList(ctx context.Context, q database.DBTX) ([]RewardTopicProblems, error) {
	rows, err := r.on(q).Query(ctx, `
select i.topic_id, i.id, coalesce(nullif(i.problem_id, ''), i.id), coalesce(i.content_version, '1')
from public.items i
join public.courses c on c.id = i.course_id and c.archived_at is null
join public.topics t on t.id = i.topic_id and t.course_id = i.course_id and t.archived_at is null
join public.problems problem on problem.id = coalesce(nullif(i.problem_id, ''), i.id) and problem.archived_at is null
where i.kind = 'problem'
  and i.topic_id is not null
  and i.archived_at is null
  and i.published_at is not null
order by i.topic_id, i.id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	idx := map[string]int{}
	var out []RewardTopicProblems
	for rows.Next() {
		var topicID string
		var it RewardTopicProblemItem
		if err := rows.Scan(&topicID, &it.ItemID, &it.ProblemKey, &it.ContentVersion); err != nil {
			return nil, err
		}
		pos, ok := idx[topicID]
		if !ok {
			pos = len(out)
			idx[topicID] = pos
			out = append(out, RewardTopicProblems{TopicID: topicID})
		}
		out[pos].Items = append(out[pos].Items, it)
	}
	return out, rows.Err()
}

// AccessibleReviewProblemIDs returns the subset of reviewProblemIDs that match
// a live published problem item visible to the caller (respecting freeIDs when
// !fullLibrary).
func (r *Repository) AccessibleReviewProblemIDs(
	ctx context.Context, reviewProblemIDs []string, fullLibrary bool, freeIDs []string,
) (map[string]bool, error) {
	out := make(map[string]bool, len(reviewProblemIDs))
	if len(reviewProblemIDs) == 0 {
		return out, nil
	}
	if !fullLibrary && len(freeIDs) == 0 {
		return out, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select req.problem_id
from unnest($1::text[]) as req(problem_id)
where exists (
  select 1
  from public.items i
  join public.problems problem on problem.id = i.problem_id and problem.archived_at is null
  join public.courses course on course.id = i.course_id and course.archived_at is null
  left join public.topics topic on topic.id = i.topic_id and topic.course_id = i.course_id and topic.archived_at is null
  where i.kind = 'problem'
    and i.published_at is not null
    and i.archived_at is null
    and (i.topic_id is null or topic.id is not null)
    and (
      i.problem_id = req.problem_id
      or i.id = case req.problem_id
        when 'memory-house:two-pointers' then 'two-sum-sorted'
        else req.problem_id
      end
    )
    and ($2::boolean or i.id = any($3::text[]))
)`, reviewProblemIDs, fullLibrary, freeIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out[id] = true
	}
	return out, rows.Err()
}

// ItemPoolCandidate is a published problem item with placement metadata for daily pool filtering.
type ItemPoolCandidate struct {
	ItemID    string
	ProblemID string
	TopicID   string
	CourseID  string
}

const curatedDailyCandidatesSQL = `
select distinct i.id, i.problem_id, coalesce(i.topic_id, ''), i.course_id
from public.items i
join unnest($1::text[]) as curated(id) on curated.id = i.id
join public.courses c on c.id = i.course_id and c.archived_at is null
left join public.topics t on t.id = i.topic_id and t.course_id = i.course_id
join public.problems problem on problem.id = i.problem_id and problem.archived_at is null
where i.kind = 'problem'
  and i.problem_id is not null
  and i.published_at is not null
  and i.archived_at is null
  and (i.topic_id is null or (t.id is not null and t.archived_at is null))
order by i.id`

const positionalDailyCandidatesSQL = `
with ranked as (
  select i.id, i.topic_id, i.course_id, i.problem_id,
         row_number() over (partition by i.topic_id order by i.sort_order, i.id) as pos
  from public.items i
  join public.courses c on c.id = i.course_id and c.archived_at is null
  join public.topics t on t.id = i.topic_id and t.course_id = i.course_id and t.archived_at is null
  join public.problems problem on problem.id = i.problem_id and problem.archived_at is null
  where i.kind = 'problem'
    and i.topic_id is not null
    and i.problem_id is not null
    and i.published_at is not null
    and i.archived_at is null
)
select id, problem_id, topic_id, course_id
from ranked
where pos <= $1
order by id`

const liveProblemPlacementsSQL = `
select placement.problem_id, placement.id
from public.items placement
join public.courses placement_course
  on placement_course.id = placement.course_id
 and placement_course.archived_at is null
left join public.topics placement_topic
  on placement_topic.id = placement.topic_id
 and placement_topic.course_id = placement.course_id
 and placement_topic.archived_at is null
where placement.problem_id = any($1::text[])
  and placement.published_at is not null
  and placement.archived_at is null
  and (placement.topic_id is null or placement_topic.id is not null)`

// DailyCandidatePool returns live published problem items eligible under either
// curated IDs (when useCurated is true) or the positional per-topic allowance.
// It has no limit: the caller still drops paywalled items, so a cut here could
// leave a day without a challenge.
func (r *Repository) DailyCandidatePool(
	ctx context.Context, useCurated bool, curated []string, perTopic int,
) ([]ItemPoolCandidate, error) {
	var (
		rows pgx.Rows
		err  error
	)
	if useCurated {
		rows, err = r.db.Pool().Query(ctx, curatedDailyCandidatesSQL, curated)
	} else {
		rows, err = r.db.Pool().Query(ctx, positionalDailyCandidatesSQL, int32(perTopic))
	}
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []ItemPoolCandidate
	for rows.Next() {
		var c ItemPoolCandidate
		if err := rows.Scan(&c.ItemID, &c.ProblemID, &c.TopicID, &c.CourseID); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

// LiveProblemPlacements maps each problemID to all of its live published item IDs.
func (r *Repository) LiveProblemPlacements(ctx context.Context, problemIDs []string) (map[string][]string, error) {
	out := make(map[string][]string, len(problemIDs))
	if len(problemIDs) == 0 {
		return out, nil
	}
	rows, err := r.db.Pool().Query(ctx, liveProblemPlacementsSQL, problemIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var problemID, itemID string
		if err := rows.Scan(&problemID, &itemID); err != nil {
			return nil, err
		}
		out[problemID] = append(out[problemID], itemID)
	}
	return out, rows.Err()
}
