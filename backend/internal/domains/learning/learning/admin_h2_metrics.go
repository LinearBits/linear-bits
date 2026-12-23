package learning

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// AdminAcquisitionRow captures activation and D1/D7/D30 retention flags per member.
type AdminAcquisitionRow struct {
	ProfileID   string
	ActivatedAt time.Time
	RetainedD1  bool
	RetainedD7  bool
	RetainedD30 bool
}

// AdminDailyReportActivity holds daily learning activity aggregates for platform reports.
type AdminDailyReportActivity struct {
	ActiveLearners                     int
	Submissions                        int
	LearnerReportedAcceptedSubmissions int
	PracticeAttempts                   int
	CorrectAttempts                    int
}

// QueryAcquisitionCohorts computes activated members and D1/D7/D30 retention flags.
func QueryAcquisitionCohorts(
	ctx context.Context,
	pool *pgxpool.Pool,
	memberIDs []string,
	memberCreated []time.Time,
) ([]AdminAcquisitionRow, error) {
	rows, err := pool.Query(ctx, `
with account_created as (
  select id as profile_id, created_at as account_created_at
  from unnest($1::uuid[], $2::timestamptz[]) as ac(id, created_at)
),
first_run as (
  select distinct on (s.profile_id) s.profile_id, s.problem_id, s.ingested_at as first_run_at
  from public.problem_submissions s
  join account_created a on a.profile_id=s.profile_id
  where s.ingested_at >= a.account_created_at
  order by s.profile_id, s.ingested_at, s.id
),
recent_first_run as (
  select a.profile_id, a.account_created_at, r.problem_id, r.first_run_at
  from account_created a join first_run r on r.profile_id=a.profile_id
  where r.first_run_at >= now()-interval '90 days'
    and r.first_run_at <= a.account_created_at+interval '24 hours'
),
public_recall as (
  select pa.profile_id, pa.problem_id, min(pa.created_at) as recall_at
  from public.problem_attempts pa
  where pa.kind='recall' and pa.detail->>'source'='public_problem'
    and exists (select 1 from recent_first_run rr where rr.profile_id=pa.profile_id and rr.problem_id=pa.problem_id)
  group by pa.profile_id, pa.problem_id
),
activated_legacy as (
  select r.profile_id, r.first_run_at as activated_at
  from recent_first_run r join account_created a on a.profile_id=r.profile_id
  join public_recall pr on pr.profile_id=a.profile_id and pr.problem_id=r.problem_id
  where pr.recall_at <= a.account_created_at
),
activated_days as (
  select a.profile_id, min(d.first_at) as activated_at
  from account_created a join public.learning_activity_days d on d.profile_id=a.profile_id
  where d.first_at >= now()-interval '90 days'
    and d.first_at >= a.account_created_at
    and d.first_at <= a.account_created_at+interval '24 hours'
  group by a.profile_id
),
activated as (
  select profile_id, min(activated_at) as activated_at
  from (select profile_id, activated_at from activated_legacy union all select profile_id, activated_at from activated_days) u
  group by profile_id
),
activity as (
  select profile_id, ingested_at as created_at from public.problem_submissions where ingested_at >= now()-interval '90 days'
  union all
  select profile_id, created_at from public.problem_attempts where created_at >= now()-interval '90 days'
  union all
  select profile_id, last_attempt_at from public.problem_progress where last_attempt_at >= now()-interval '90 days'
  union all
  select profile_id, first_at from public.learning_activity_days where first_at >= now()-interval '90 days'
)
select a.profile_id::text, a.activated_at,
  exists (select 1 from activity x where x.profile_id=a.profile_id and x.created_at >= a.activated_at+interval '1 day' and x.created_at < a.activated_at+interval '2 days'),
  exists (select 1 from activity x where x.profile_id=a.profile_id and x.created_at >= a.activated_at+interval '7 days' and x.created_at < a.activated_at+interval '8 days'),
  exists (select 1 from activity x where x.profile_id=a.profile_id and x.created_at >= a.activated_at+interval '30 days' and x.created_at < a.activated_at+interval '31 days')
from activated a`, memberIDs, memberCreated)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []AdminAcquisitionRow
	for rows.Next() {
		var r AdminAcquisitionRow
		if err := rows.Scan(&r.ProfileID, &r.ActivatedAt, &r.RetainedD1, &r.RetainedD7, &r.RetainedD30); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

// QueryAcquisitionPaidD30 returns eligible and retained paid D30 counts.
func QueryAcquisitionPaidD30(
	ctx context.Context,
	pool *pgxpool.Pool,
	fpIDs []string,
	fpTimes []time.Time,
) (eligible, retained int, err error) {
	if len(fpIDs) == 0 {
		return 0, 0, nil
	}
	err = pool.QueryRow(ctx, `
with activity as (
  select profile_id, ingested_at as created_at from public.problem_submissions where ingested_at >= now()-interval '90 days'
  union all
  select profile_id, created_at from public.problem_attempts where created_at >= now()-interval '90 days'
  union all
  select profile_id, last_attempt_at from public.problem_progress where last_attempt_at >= now()-interval '90 days'
  union all
  select profile_id, first_at from public.learning_activity_days where first_at >= now()-interval '90 days'
),
fp as (select id, paid_at from unnest($1::uuid[], $2::timestamptz[]) as f(id, paid_at))
select count(*)::int,
  (select count(*)::int from fp p where exists (
    select 1 from activity x where x.profile_id=p.id
      and x.created_at >= p.paid_at+interval '30 days'
      and x.created_at < p.paid_at+interval '31 days'))
from fp`, fpIDs, fpTimes).Scan(&eligible, &retained)
	return eligible, retained, err
}

// QueryAcquisitionActivityDays buckets members by distinct active days over 90d.
func QueryAcquisitionActivityDays(
	ctx context.Context,
	pool *pgxpool.Pool,
	memberIDs []string,
) (one, two, threeToFive, sixToTen, elevenPlus int, err error) {
	err = pool.QueryRow(ctx, `
with activity as (
  select profile_id, ingested_at as created_at from public.problem_submissions where ingested_at >= now()-interval '90 days'
  union all
  select profile_id, created_at from public.problem_attempts where created_at >= now()-interval '90 days'
  union all
  select profile_id, last_attempt_at from public.problem_progress where last_attempt_at >= now()-interval '90 days'
  union all
  select profile_id, first_at from public.learning_activity_days where first_at >= now()-interval '90 days'
),
activity_days_per_member as (
  select x.profile_id, count(distinct date_trunc('day', x.created_at)) as days
  from activity x
  where x.profile_id = any($1::uuid[])
  group by x.profile_id
)
select
  (select count(*)::int from activity_days_per_member where days = 1),
  (select count(*)::int from activity_days_per_member where days = 2),
  (select count(*)::int from activity_days_per_member where days between 3 and 5),
  (select count(*)::int from activity_days_per_member where days between 6 and 10),
  (select count(*)::int from activity_days_per_member where days >= 11)`, memberIDs).Scan(
		&one, &two, &threeToFive, &sixToTen, &elevenPlus,
	)
	return one, two, threeToFive, sixToTen, elevenPlus, err
}

// CountFunnelActivated counts signups with a learning activity day within 24h.
func CountFunnelActivated(
	ctx context.Context,
	pool *pgxpool.Pool,
	signupIDs []string,
	signupTimes []time.Time,
) (int, error) {
	if len(signupIDs) == 0 {
		return 0, nil
	}
	var n int
	err := pool.QueryRow(ctx, `
select count(*)::int
from unnest($1::uuid[], $2::timestamptz[]) as s(profile_id, created_at)
where exists (
  select 1 from public.learning_activity_days d
  where d.profile_id = s.profile_id
    and d.first_at >= s.created_at
    and d.first_at <= s.created_at + interval '24 hours'
)`, signupIDs, signupTimes).Scan(&n)
	return n, err
}

// CountDashboardAchievements returns the total number of defined achievements.
func CountDashboardAchievements(ctx context.Context, pool *pgxpool.Pool) (int, error) {
	var n int
	err := pool.QueryRow(ctx, `select count(*)::int from public.achievements`).Scan(&n)
	return n, err
}

// QueryDailyReportActivity counts active learners, submissions, and practice attempts in [start, end).
func QueryDailyReportActivity(
	ctx context.Context,
	pool *pgxpool.Pool,
	start, end time.Time,
	testIDs []string,
) (AdminDailyReportActivity, error) {
	var out AdminDailyReportActivity
	err := pool.QueryRow(ctx, `
with active_learners as (
  select profile_id from public.problem_submissions where ingested_at >= $1 and ingested_at < $2
  union
  select profile_id from public.problem_attempts where created_at >= $1 and created_at < $2
)
select
  (select count(*)::int from active_learners a where not (a.profile_id::text = any($3::text[]))),
  (select count(*)::int from public.problem_submissions s where not (s.profile_id::text = any($3::text[])) and s.ingested_at >= $1 and s.ingested_at < $2),
  (select count(*)::int from public.problem_submissions s where not (s.profile_id::text = any($3::text[])) and s.ingested_at >= $1 and s.ingested_at < $2 and s.verdict='accepted'),
  (select count(*)::int from public.problem_attempts a where not (a.profile_id::text = any($3::text[])) and a.created_at >= $1 and a.created_at < $2),
  (select count(*)::int from public.problem_attempts a where not (a.profile_id::text = any($3::text[])) and a.created_at >= $1 and a.created_at < $2 and a.correct)`,
		start, end, testIDs).Scan(
		&out.ActiveLearners, &out.Submissions, &out.LearnerReportedAcceptedSubmissions,
		&out.PracticeAttempts, &out.CorrectAttempts,
	)
	return out, err
}

// QueryProblemStatsRefreshState returns the problem_stats_refresh watermark if migrated.
func QueryProblemStatsRefreshState(
	ctx context.Context,
	pool *pgxpool.Pool,
) (available bool, watermark, refreshedAt *time.Time, err error) {
	if err = pool.QueryRow(ctx, `select to_regclass('public.problem_stats_refresh') is not null`).Scan(&available); err != nil {
		return false, nil, nil, err
	}
	if !available {
		return false, nil, nil, nil
	}
	err = pool.QueryRow(ctx, `select nullif(watermark, '-infinity'::timestamptz), refreshed_at
  from public.problem_stats_refresh limit 1`).Scan(&watermark, &refreshedAt)
	if err != nil && !database.IsNoRows(err) {
		return true, nil, nil, err
	}
	return true, watermark, refreshedAt, nil
}

// ActivatedProfileIDs returns the subset of profileIDs with at least one
// problem attempt or problem submission.
func ActivatedProfileIDs(ctx context.Context, pool *pgxpool.Pool, profileIDs []string) (map[string]bool, error) {
	out := map[string]bool{}
	if len(profileIDs) == 0 {
		return out, nil
	}
	rows, err := pool.Query(ctx, `
select distinct id::text from (
  select pa.profile_id as id from public.problem_attempts pa where pa.profile_id = any($1::uuid[])
  union
  select ps.profile_id as id from public.problem_submissions ps where ps.profile_id = any($1::uuid[])
) act`, profileIDs)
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
