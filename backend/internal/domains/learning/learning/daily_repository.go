package learning

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// freeDailyProblemsPerTopic mirrors content.freeProblemsPerTopic: problem-kind
// items past that position in their topic sit behind the positional
// premium_content gate. The daily must come from the free side of that line or
// it dead-ends every free learner at the Store.
const freeDailyProblemsPerTopic = 1

const freeDailyPoolSQL = `
with ranked as (
  select i.id, i.topic_id, i.course_id, i.problem_id,
         row_number() over (
           partition by i.topic_id order by i.sort_order, i.id
         ) as pos
  from public.items i
  join public.courses c
    on c.id = i.course_id
   and c.archived_at is null
  join public.topics t
    on t.id = i.topic_id
   and t.course_id = i.course_id
   and t.archived_at is null
  join public.problems problem
    on problem.id = i.problem_id
   and problem.archived_at is null
  where i.kind = 'problem'
    and i.topic_id is not null
    and i.problem_id is not null
    and i.published_at is not null
    and i.archived_at is null
)
select r.id
from ranked r
where r.pos <= $1
  and not exists (
    select 1 from billing.paywalls p
    where (p.ref_type = 'item' and exists (
             select 1
             from public.items placement
             join public.courses placement_course
               on placement_course.id = placement.course_id
              and placement_course.archived_at is null
             left join public.topics placement_topic
               on placement_topic.id = placement.topic_id
              and placement_topic.course_id = placement.course_id
              and placement_topic.archived_at is null
             where placement.id = p.ref_id
               and placement.problem_id = r.problem_id
               and placement.published_at is not null
               and placement.archived_at is null
               and (placement.topic_id is null or placement_topic.id is not null)
           ))
       or (p.ref_type = 'topic' and p.ref_id = r.topic_id)
       or (p.ref_type = 'course' and p.ref_id = r.course_id)
       or (p.ref_type = 'problem' and p.ref_id = r.problem_id)
  )
order by r.id
limit $2`

const curatedDailyPoolSQL = `
select distinct i.id
from public.items i
join unnest($1::text[]) as curated(id) on curated.id = i.id
join public.courses c
  on c.id = i.course_id
 and c.archived_at is null
left join public.topics t
  on t.id = i.topic_id
 and t.course_id = i.course_id
join public.problems problem
  on problem.id = i.problem_id
 and problem.archived_at is null
where i.kind = 'problem'
  and i.problem_id is not null
  and i.published_at is not null
  and i.archived_at is null
  and (i.topic_id is null or (t.id is not null and t.archived_at is null))
  and not exists (
    select 1 from billing.paywalls p
    where (p.ref_type = 'item' and exists (
             select 1
             from public.items placement
             join public.courses placement_course
               on placement_course.id = placement.course_id
              and placement_course.archived_at is null
             left join public.topics placement_topic
               on placement_topic.id = placement.topic_id
              and placement_topic.course_id = placement.course_id
              and placement_topic.archived_at is null
             where placement.id = p.ref_id
               and placement.problem_id = i.problem_id
               and placement.published_at is not null
               and placement.archived_at is null
               and (placement.topic_id is null or placement_topic.id is not null)
           ))
       or (p.ref_type = 'topic' and p.ref_id = i.topic_id)
       or (p.ref_type = 'course' and p.ref_id = i.course_id)
       or (p.ref_type = 'problem' and p.ref_id = i.problem_id)
  )
order by i.id
limit $2`

// FreeDailyPool returns the ids eligible to be a daily challenge: problem-kind
// catalog items a learner without a subscription may actually practice, minus
// anything with an explicit paywall on the problem, any of its published item
// placements, the candidate item's topic, or its course.
// Ordered by id so the pool is stable across calls and the day's pick is
// reproducible.
//
// Which problems those are depends on which free-tier rule is in force. An
// active free-set policy is authoritative; only an explicitly local/development
// runtime may fall back to the positional per-topic allotment. Drawing from the
// wrong one dead-ends every free learner on a daily they cannot open.
func (r *Repository) FreeDailyPool(ctx context.Context, limit int) ([]string, error) {
	if limit <= 0 || limit > maxDailyPoolSize {
		limit = maxDailyPoolSize
	}
	if curated, authoritative := r.dailyPoolAllowlist(ctx); authoritative {
		if len(curated) == 0 {
			slog.Warn("learning: free-set policy has no catalog ids the daily challenge can safely serve")
			return []string{}, nil
		}
		return r.curatedDailyPool(ctx, curated, limit)
	}
	rows, err := r.db.Pool().Query(
		ctx, freeDailyPoolSQL, int32(r.dailyPoolPerTopic(ctx)), int32(limit),
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]string, 0, limit)
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out = append(out, id)
	}
	return out, rows.Err()
}

// dailyPoolAllowlist mirrors the catalog gate's runtime fallback. An active
// policy is authoritative even when category rules, rather than explicit item
// ids, made it active; the daily repository cannot evaluate those rules, so an
// empty list must fail closed instead of reopening positional items. Outside an
// explicitly local/development runtime, an inactive policy preserves only its
// authored first item, matching content.explicitStarterPracticeable.
func (r *Repository) dailyPoolAllowlist(ctx context.Context) ([]string, bool) {
	legacyPositional := config.IsDevelopment() && !config.IsProduction()
	if r.freeSet == nil {
		return nil, !legacyPositional
	}
	if r.freeSet.Active(ctx) {
		return r.freeSet.ItemIDs(ctx), true
	}
	if legacyPositional {
		return nil, false
	}
	ids := r.freeSet.ItemIDs(ctx)
	if len(ids) > 1 {
		ids = ids[:1]
	}
	return ids, true
}

// curatedDailyPool is the FreeDailyPool body for an authoritative allowlist:
// active curated ids or the fail-closed starter fallback, filtered to entries
// that are actually servable as a daily.
//
// The filters are the ones the positional query applies, minus the per-topic
// ranking that the curated list replaces:
//   - kind/problem_id: the daily opens a problem, not a reading or quiz.
//   - published/not archived: an unpublished curated id would 404 the day.
//   - no explicit billing.paywalls row: an explicit paywall outranks the curated
//     list in the practice gate too, so a curated problem with a problem-level
//     row or any paywalled published placement is still locked and must not
//     become the daily.
//
// topic_id is deliberately NOT required: the positional query needs it to
// partition, this one does not, and a topic-less problem is never
// position-locked anyway.
//
// An empty result is returned as an empty pool, NOT as a fallback to the
// positional pool. Reaching here means the curated list is non-empty but none of
// its ids resolve to a servable problem — a misconfiguration — and the
// positional pool is precisely the set the curated rule has stopped unlocking,
// so falling back to it would serve a daily the practice gate then refuses. An
// empty pool is already a supported state (the day goes unclaimed and the client
// keeps its offline pick), so it degrades to "no server pick" rather than to a
// dead end. The warning is what an operator needs to see.
func (r *Repository) curatedDailyPool(ctx context.Context, curated []string, limit int) ([]string, error) {
	rows, err := r.db.Pool().Query(ctx, curatedDailyPoolSQL, curated, int32(limit))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	cap := len(curated)
	if limit < cap {
		cap = limit
	}
	out := make([]string, 0, cap)
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out = append(out, id)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(out) == 0 {
		slog.Warn("learning: curated free set is active but no curated id resolves to a published, unpaywalled problem — the daily challenge has nothing to serve",
			"curatedCount", len(curated))
	}
	return out, nil
}

// DailyChallenge returns the item already claimed for `date`, or "" when the day
// is unclaimed. It is the read half of the pair: the GET runs on every dashboard
// load, and it must not cost a catalog-wide pool scan plus a write once the day
// has already been decided.
func (r *Repository) DailyChallenge(ctx context.Context, date time.Time) (string, error) {
	var stored string
	err := r.db.Pool().QueryRow(ctx, `
select item_id from public.learning_daily_challenges where challenge_date = $1`,
		pgDate(utcDay(date)),
	).Scan(&stored)
	if err != nil {
		// No row (first request of the day, or an unseeded catalog) is not an
		// error, just no pick yet. A real query failure still surfaces.
		if errors.Is(err, pgx.ErrNoRows) {
			return "", nil
		}
		return "", err
	}
	return dailyItemOrEmpty(stored), nil
}

// EnsureDailyChallenge claims `date` for `itemID` on the first request of the
// day and returns whatever the day actually holds. The insert is
// on-conflict-do-nothing followed by a read, so two concurrent first requests
// converge on one item instead of racing to overwrite each other.
//
// The `do update` heals a day that a completion claimed with the placeholder
// before the catalog was seeded; without it that day would be stuck without a
// pick forever, because on-conflict-do-nothing never revisits it.
func (r *Repository) EnsureDailyChallenge(
	ctx context.Context,
	date time.Time,
	itemID string,
) (string, error) {
	day := pgDate(utcDay(date))
	if itemID != "" {
		if _, err := r.db.Pool().Exec(ctx, `
insert into public.learning_daily_challenges (challenge_date, item_id)
values ($1, $2)
on conflict (challenge_date) do update set item_id = excluded.item_id
where public.learning_daily_challenges.item_id = $3`,
			day, itemID, dailyUnassignedItem); err != nil {
			return "", err
		}
	}
	return r.DailyChallenge(ctx, date)
}

// CompleteDailyChallenge records the owner's completion of `date`. It reports
// whether this call created the row so a replay does not re-award anything.
//
// `date` is always the server's UTC day — the caller never passes a client
// value — which is what stops a learner backfilling a perfect month.
func (r *Repository) CompleteDailyChallenge(
	ctx context.Context,
	ownerID string,
	date time.Time,
	itemID string,
) (bool, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return false, err
	}
	day := pgDate(utcDay(date))
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	// The completion FKs the challenge row, so make sure the day exists even when
	// the catalog gave us nothing to pick. It is claimed with a PLACEHOLDER, never
	// with `itemID`: that row is shared by every learner, so a caller-supplied
	// value here would let one client name everybody's daily. The client's own
	// pick is kept on the learner's completion row below, where it is private.
	if _, err := tx.Exec(ctx, `
insert into public.learning_daily_challenges (challenge_date, item_id)
values ($1, $2)
on conflict (challenge_date) do nothing`, day, dailyUnassignedItem); err != nil {
		return false, err
	}
	tag, err := tx.Exec(ctx, `
insert into public.learning_daily_completions (challenge_date, profile_id, item_id)
values ($1, $2, $3)
on conflict (challenge_date, profile_id) do nothing`, day, uid, itemID)
	if err != nil {
		return false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

// DailySolveEvidence reports whether the server's rows show the owner working
// `itemID` to a pass during the UTC day `date`.
//
// Only ATTESTED evidence counts: problem_progress.run_passed with
// run_passed_at >= day, set by the runner HMAC path in trust.go and stamped
// with the server's own clock. Learner-reported
// submissions and attempts are not proof of a solve.
//
// Progress rows may key either the catalog item id or the content problem_id,
// so the match expands like other dual-id queries (item id, items.problem_id
// for that id, and items.id where problem_id matches).
//
// This does NOT read problem_progress.updated_at or .mastered: updated_at is
// set to now() by every mirror sync, so a learner who mastered today's item
// months ago would complete today's daily by opening the app.
func (r *Repository) DailySolveEvidence(
	ctx context.Context,
	ownerID, itemID string,
	date time.Time,
) (bool, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return false, err
	}
	if itemID == "" {
		return false, nil
	}
	day := utcDay(date)
	var solved bool
	err = r.db.Pool().QueryRow(ctx, `
select exists (
  select 1 from public.problem_progress p
  where p.profile_id = $1
    and p.problem_id in (
      select $2::text
      union all
      select i.problem_id from public.items i
        where i.id = $2 and i.problem_id is not null and i.problem_id <> ''
      union all
      select i.id from public.items i
        where i.problem_id = $2 and i.archived_at is null
    )
    and p.run_passed and p.run_passed_at >= $3
)`,
		uid, itemID, day,
	).Scan(&solved)
	if err != nil {
		return false, err
	}
	return solved, nil
}

// ListDailyCompletions returns the owner's completions, newest day first.
func (r *Repository) ListDailyCompletions(
	ctx context.Context,
	ownerID string,
	limit int,
) ([]DailyCompletionDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	if limit <= 0 || limit > dailyStreakScan {
		limit = dailyStreakScan
	}
	rows, err := r.db.Pool().Query(ctx, `
select to_char(c.challenge_date, 'YYYY-MM-DD'), c.item_id, c.completed_at
from public.learning_daily_completions c
where c.profile_id = $1
order by c.challenge_date desc
limit $2`, uid, int32(limit))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]DailyCompletionDTO, 0, limit)
	for rows.Next() {
		var (
			item        DailyCompletionDTO
			completedAt pgtype.Timestamptz
		)
		if err := rows.Scan(&item.Date, &item.ItemID, &completedAt); err != nil {
			return nil, err
		}
		item.CompletedAt = utc(completedAt)
		out = append(out, item)
	}
	return out, rows.Err()
}

// dailyUnassignedItem keeps learning_daily_challenges.item_id inside its
// not-empty check on a day the catalog gave us nothing to pick. It is never a
// real catalog id, so it must not escape as one — see dailyItemOrEmpty.
const dailyUnassignedItem = "unassigned"

// dailyItemOrEmpty maps the placeholder back to "", which is the contract's
// "no server pick today". Handing the placeholder to the client would have it
// try to open a catalog item that does not exist.
func dailyItemOrEmpty(itemID string) string {
	if itemID == dailyUnassignedItem {
		return ""
	}
	return itemID
}

// pgDate renders a UTC day as a Postgres date value.
func pgDate(day time.Time) pgtype.Date {
	return pgtype.Date{Time: day, Valid: true}
}

var _ DailyChallengeStore = (*Repository)(nil)

// FreeSet is the curated-free-set membership oracle, satisfied by
// *freeaccess.Service. Optional: a nil FreeSet leaves the positional
// per-topic pool in force, so removing the wiring in internal/app is a
// complete rollback.
//
// Active is asked first and answers false whenever the curated set is switched
// off, unconfigured, or unreadable — the daily then draws from the positional
// pool exactly as it does today.
type FreeSet interface {
	Active(ctx context.Context) bool
	ItemIDs(ctx context.Context) []string
}

// SetFreeSet installs the curated free set as the daily-challenge pool source.
func (r *Repository) SetFreeSet(set FreeSet) { r.freeSet = set }

// dailyPoolPerTopic is the per-topic allotment the daily pool draws from. It
// MUST track the content package's free allotment or the daily dead-ends
// every learner on a locked problem.
func (r *Repository) dailyPoolPerTopic(_ context.Context) int {
	return freeDailyProblemsPerTopic
}
