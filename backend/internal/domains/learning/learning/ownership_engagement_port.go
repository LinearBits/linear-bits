package learning

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// EngagementActivityDay represents one row of public.learning_activity_days.
type EngagementActivityDay struct {
	ProfileID string
	Day       string
	Kind      string
	FirstAt   time.Time
}

// EngagementVerifiedSolve represents one consumed judge challenge.
type EngagementVerifiedSolve struct {
	ProfileID  string
	ProblemID  string
	ConsumedAt time.Time
}

// EngagementSubmissionStats holds per-problem submission aggregates.
type EngagementSubmissionStats struct {
	Attempts       int
	ReportedPasses int
	Failed         int
}

// EngagementActivityDaysInRange returns activity rows with first_at in [from, to).
func EngagementActivityDaysInRange(
	ctx context.Context,
	q database.DBTX,
	from, to time.Time,
) ([]EngagementActivityDay, error) {
	rows, err := q.Query(ctx, `
select d.profile_id::text, d.day, d.kind, d.first_at
from public.learning_activity_days d
where d.first_at >= $1 and d.first_at < $2`, from, to)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	return scanEngagementActivityDays(rows)
}

// EngagementCohortActivityDays returns activity rows with day >= minDay and first_at < to.
func EngagementCohortActivityDays(
	ctx context.Context,
	q database.DBTX,
	minDay, to time.Time,
) ([]EngagementActivityDay, error) {
	rows, err := q.Query(ctx, `
select d.profile_id::text, d.day, d.kind, d.first_at
from public.learning_activity_days d
where d.day >= $1::date and d.first_at < $2`, minDay.UTC(), to)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	return scanEngagementActivityDays(rows)
}

func scanEngagementActivityDays(rows interface {
	Next() bool
	Scan(...any) error
	Err() error
}) ([]EngagementActivityDay, error) {
	out := []EngagementActivityDay{}
	for rows.Next() {
		var r EngagementActivityDay
		var day time.Time
		if err := rows.Scan(&r.ProfileID, &day, &r.Kind, &r.FirstAt); err != nil {
			return nil, err
		}
		r.Day = day.Format("2006-01-02")
		out = append(out, r)
	}
	return out, rows.Err()
}

// EngagementActivityProfileIDsAfter returns the subset of profileIDs that have
// any learning_activity_days row with first_at in [afterTimes[i], to).
func EngagementActivityProfileIDsAfter(
	ctx context.Context,
	q database.DBTX,
	profileIDs []string,
	afterTimes []time.Time,
	to time.Time,
) (map[string]bool, error) {
	out := map[string]bool{}
	if len(profileIDs) == 0 || len(profileIDs) != len(afterTimes) {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select distinct u.profile_id::text
from unnest($1::uuid[], $2::timestamptz[]) as u(profile_id, after_at)
where exists (
  select 1 from public.learning_activity_days d
  where d.profile_id = u.profile_id
    and d.first_at >= u.after_at
    and d.first_at < $3
)`, profileIDs, afterTimes, to)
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

// EngagementVerifiedSolves returns consumed learning_run_challenges in [from, to)
// excluding testProfileIDs and optionally filtered to problemID.
func EngagementVerifiedSolves(
	ctx context.Context,
	q database.DBTX,
	testProfileIDs []string,
	from, to time.Time,
	problemID string,
) ([]EngagementVerifiedSolve, error) {
	if testProfileIDs == nil {
		testProfileIDs = []string{}
	}
	rows, err := q.Query(ctx, `
select c.profile_id::text, c.problem_id, c.consumed_at
from public.learning_run_challenges c
where not (c.profile_id = any($1::uuid[]))
  and c.consumed_at >= $2 and c.consumed_at < $3
  and ($4 = '' or c.problem_id = $4)`, testProfileIDs, from, to, problemID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []EngagementVerifiedSolve{}
	for rows.Next() {
		var r EngagementVerifiedSolve
		if err := rows.Scan(&r.ProfileID, &r.ProblemID, &r.ConsumedAt); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

// EngagementSubmissionStatsByProblem aggregates problem_submissions in [from, to)
// excluding testProfileIDs.
func EngagementSubmissionStatsByProblem(
	ctx context.Context,
	q database.DBTX,
	testProfileIDs []string,
	from, to time.Time,
	problemID string,
	allowedProblemIDs []string,
	filterByAllowed bool,
) (map[string]EngagementSubmissionStats, error) {
	out := map[string]EngagementSubmissionStats{}
	if filterByAllowed && len(allowedProblemIDs) == 0 {
		return out, nil
	}
	if testProfileIDs == nil {
		testProfileIDs = []string{}
	}
	if allowedProblemIDs == nil {
		allowedProblemIDs = []string{}
	}
	rows, err := q.Query(ctx, `
select s.problem_id,
       count(*)::int,
       count(*) filter (where s.verdict = 'accepted')::int,
       count(*) filter (where s.verdict <> 'accepted')::int
from public.problem_submissions s
where not (s.profile_id = any($1::uuid[]))
  and s.ingested_at >= $2 and s.ingested_at < $3
  and ($4 = '' or s.problem_id = $4)
  and (not $6 or s.problem_id = any($5::text[]))
group by s.problem_id`, testProfileIDs, from, to, problemID, allowedProblemIDs, filterByAllowed)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var pid string
		var st EngagementSubmissionStats
		if err := rows.Scan(&pid, &st.Attempts, &st.ReportedPasses, &st.Failed); err != nil {
			return nil, err
		}
		out[pid] = st
	}
	return out, rows.Err()
}

// EngagementSubmissionCountsBefore counts submissions with ingested_at in
// [from, solvedAts[i]] for each (profileIDs[i], problemIDs[i]) tuple.
func EngagementSubmissionCountsBefore(
	ctx context.Context,
	q database.DBTX,
	from time.Time,
	profileIDs, problemIDs []string,
	solvedAts []time.Time,
) ([]int, error) {
	out := make([]int, len(profileIDs))
	if len(profileIDs) == 0 || len(profileIDs) != len(problemIDs) || len(profileIDs) != len(solvedAts) {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select u.idx::int, (
  select count(*)::int from public.problem_submissions s
  where s.profile_id = u.profile_id
    and s.problem_id = u.problem_id
    and s.ingested_at >= $1
    and s.ingested_at <= u.solved_at
)
from unnest($2::uuid[], $3::text[], $4::timestamptz[]) with ordinality as u(profile_id, problem_id, solved_at, idx)`,
		from, profileIDs, problemIDs, solvedAts)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var idx, n int
		if err := rows.Scan(&idx, &n); err != nil {
			return nil, err
		}
		if idx >= 1 && idx <= len(out) {
			out[idx-1] = n
		}
	}
	return out, rows.Err()
}

// EngagementSubmissionFollowedOpeners reports for each opener tuple whether a
// submission arrived in [firstOpens[i], least(firstOpens[i] + 7 days, to)).
func EngagementSubmissionFollowedOpeners(
	ctx context.Context,
	q database.DBTX,
	to time.Time,
	profileIDs, problemIDs []string,
	firstOpens []time.Time,
) ([]bool, error) {
	out := make([]bool, len(profileIDs))
	if len(profileIDs) == 0 || len(profileIDs) != len(problemIDs) || len(profileIDs) != len(firstOpens) {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select u.idx::int, exists (
  select 1 from public.problem_submissions s
  where s.profile_id = u.profile_id
    and s.problem_id = u.problem_id
    and s.ingested_at >= u.first_open
    and s.ingested_at < least(u.first_open + interval '7 days', $1)
)
from unnest($2::uuid[], $3::text[], $4::timestamptz[]) with ordinality as u(profile_id, problem_id, first_open, idx)`,
		to, profileIDs, problemIDs, firstOpens)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var idx int
		var ok bool
		if err := rows.Scan(&idx, &ok); err != nil {
			return nil, err
		}
		if idx >= 1 && idx <= len(out) {
			out[idx-1] = ok
		}
	}
	return out, rows.Err()
}
