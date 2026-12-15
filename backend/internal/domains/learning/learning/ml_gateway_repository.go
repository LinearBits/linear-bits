package learning

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
)

// SQL behind the ML gateway (ml_gateway.go). Tables and columns, by migration:
//   problem_attempts (018; kind widened in 065): profile_id, problem_id, kind, correct, created_at
//   problem_tags (004): problem_id, tag_id
//   learning_activity_days (281): profile_id, day, first_at
//   problem_submissions (133; ingested_at 137): profile_id, problem_id, verdict, created_at, ingested_at
//   product_feedback (103; is_internal 215): profile_id, created_at, is_internal
//   client_error_reports (132): received_at
//   billing_subscription_events (159; save_offer 283): profile_id, status, plan_id,
//     previous_plan, save_offer, created_at, id
//   billing_checkout_starts (283): profile_id, plan_id, "interval", created_at, id
//   profiles: created_at, display_name, is_anonymous (001); email, is_admin (008);
//     admin_role (029); is_test (212); registered_at (231)

// mlRecentAttemptsSQL mirrors linearml_pad/difficulty/dataset.py: one row per
// attempt with the alphabetically-first tag of the problem, 'untagged' when the
// catalog id has none. The models are trained on that exact join, so the live
// evidence uses it too rather than a richer item-id mapping they never saw.
const mlRecentAttemptsSQL = `
select a.problem_id,
       coalesce(min(pt.tag_id), 'untagged') as tag,
       a.correct,
       a.kind,
       a.created_at
from (
  select id, problem_id, kind, correct, created_at
  from public.problem_attempts
  where profile_id = $1::uuid
  order by created_at desc, id desc
  limit $2
) a
left join public.problem_tags pt on pt.problem_id = a.problem_id
group by a.id, a.problem_id, a.correct, a.kind, a.created_at
order by a.created_at asc, a.id asc`

func (r *Repository) MLRecentAttempts(ctx context.Context, ownerID string, limit int) ([]mlAttempt, error) {
	rows, err := r.db.Pool().Query(ctx, mlRecentAttemptsSQL, ownerID, boundedRepositoryLimit(limit, mlEvidenceAttempts))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]mlAttempt, 0, limit)
	for rows.Next() {
		var attempt mlAttempt
		var at time.Time
		if err := rows.Scan(&attempt.ProblemID, &attempt.Tag, &attempt.Correct, &attempt.Kind, &at); err != nil {
			return nil, err
		}
		attempt.CreatedAt = at.UTC().Format(time.RFC3339)
		out = append(out, attempt)
	}
	return out, rows.Err()
}

// mlRecentSubmissionsSQL is the submission half of solve_time/dataset.py's
// event union: a run is a solve when verdict = 'accepted', at its (client-
// stamped) created_at, the clock the trainer measures spans on. Same primary
// tag rule as the attempts above.
const mlRecentSubmissionsSQL = `
select s.problem_id,
       coalesce((select min(pt.tag_id) from public.problem_tags pt where pt.problem_id = s.problem_id),
                'untagged') as tag,
       s.verdict = 'accepted' as correct,
       s.created_at
from (
  select id, problem_id, verdict, created_at
  from public.problem_submissions
  where profile_id = $1::uuid
  order by created_at desc, id desc
  limit $2
) s
order by s.created_at asc, s.id asc`

// mlSubmissionAttemptKind marks a submission in the attempt log. solve_time
// only skips 'learning_event'; every other kind is a graded event.
const mlSubmissionAttemptKind = "submission"

func (r *Repository) MLRecentSubmissions(ctx context.Context, ownerID string, limit int) ([]mlAttempt, error) {
	rows, err := r.db.Pool().Query(ctx, mlRecentSubmissionsSQL, ownerID, boundedRepositoryLimit(limit, mlEvidenceSubmissions))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]mlAttempt, 0, limit)
	for rows.Next() {
		attempt := mlAttempt{Kind: mlSubmissionAttemptKind}
		var at time.Time
		if err := rows.Scan(&attempt.ProblemID, &attempt.Tag, &attempt.Correct, &at); err != nil {
			return nil, err
		}
		attempt.CreatedAt = at.UTC().Format(time.RFC3339)
		out = append(out, attempt)
	}
	return out, rows.Err()
}

// mlStudyTimestampsSQL reads the three event sources study_time/dataset.py
// trains on, over the same one-year window, newest `limit` returned oldest
// first. Each branch is index-ordered by (profile_id, time) and capped first.
const mlStudyTimestampsSQL = `
select ts
from (
  (select a.created_at as ts from public.problem_attempts a
    where a.profile_id = $1::uuid
      and a.created_at > now() - interval '365 days' and a.created_at <= now() + interval '1 day'
    order by a.created_at desc limit $2)
  union all
  (select s.created_at from public.problem_submissions s
    where s.profile_id = $1::uuid
      and s.created_at > now() - interval '365 days' and s.created_at <= now() + interval '1 day'
    order by s.created_at desc limit $2)
  union all
  (select d.first_at from public.learning_activity_days d
    where d.profile_id = $1::uuid
      and d.first_at > now() - interval '365 days' and d.first_at <= now() + interval '1 day'
    order by d.first_at desc limit $2)
) events
order by ts desc
limit $2`

func (r *Repository) MLStudyTimestamps(ctx context.Context, ownerID string, limit int) ([]string, error) {
	rows, err := r.db.Pool().Query(ctx, mlStudyTimestampsSQL, ownerID, boundedRepositoryLimit(limit, mlStudyTimestamps))
	if err != nil {
		return nil, err
	}
	stamps, err := pgx.CollectRows(rows, pgx.RowTo[time.Time])
	if err != nil {
		return nil, err
	}
	out := make([]string, len(stamps))
	for i, ts := range stamps {
		out[len(stamps)-1-i] = ts.UTC().Format(time.RFC3339)
	}
	return out, nil
}

// The same table and day semantics as the learner's own streak
// (activity_days.go), so streak_risk and the streak chip agree.
const mlActiveDaysSQL = `
select distinct to_char(day, 'YYYY-MM-DD')
from public.learning_activity_days
where profile_id = $1::uuid and day >= $2::date
order by 1`

func (r *Repository) MLActiveDays(ctx context.Context, ownerID string, since time.Time) ([]string, error) {
	rows, err := r.db.Pool().Query(ctx, mlActiveDaysSQL, ownerID, since.UTC().Format(time.DateOnly))
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}

// mlAccountFeaturesCoreSQL is ACCOUNT_FEATURES exactly as the churn and upgrade
// trainers compute it: account_features_sql("population") in
// ml/services/pad/src/linearml_pad/churn/features.py with its constants
// substituted (LAST_ACTIVE_CAP_DAYS=365, PAID_PLANS, SUBSCRIBED_STATUSES,
// ACTIVATION_STATUSES, STATE_COLUMN). Every feature reads rows strictly before
// pop.as_of; is_yearly and cancel_at_period_end come from the billing event
// logs (migrations 283/159), not the current-state profile columns.
// TestMLAccountFeaturesSQLContract verifies the core SQL contract.
const mlAccountFeaturesCoreSQL = `
select
    pop.profile_id::text as profile_id,
    pop.as_of,
    greatest(0, floor(extract(epoch from (pop.as_of - pr.created_at)) / 86400))::int
        as tenure_days,
    case
        when la.last_active_at is null then 365
        else least(
            365,
            greatest(0, floor(extract(epoch from (pop.as_of - la.last_active_at)) / 86400))
        )::int
    end as days_since_last_active,
    coalesce(ad.active_days_7, 0)::int as active_days_7,
    coalesce(ad.active_days_30, 0)::int as active_days_30,
    coalesce(att.attempts_7, 0)::int as attempts_7,
    coalesce(att.attempts_30, 0)::int as attempts_30,
    coalesce(att.correct_rate_30, 0)::float8 as correct_rate_30,
    coalesce(att.distinct_problems_30, 0)::int as distinct_problems_30,
    coalesce(sub.submissions_30, 0)::int as submissions_30,
    coalesce(fb.feedback_90, 0)::int as feedback_90,
    (coalesce(ck.billing_interval, '') = 'year')::int as is_yearly,
    (
        coalesce(st.plan_id in ('pro', 'starter') and st.status in ('active', 'trialing', 'comp', 'past_due', 'unpaid'), false)
        and ci.last_cancel_intent_at is not null
        and (act.last_activation_at is null
             or ci.last_cancel_intent_at > act.last_activation_at)
    )::int as cancel_at_period_end,
    case when st.plan_id in ('pro', 'starter') then st.status else 'none' end as subscription_state
from population pop
-- profiles: id/created_at (001), is_anonymous (001), is_test (212)
join public.profiles pr on pr.id = pop.profile_id
left join lateral (
    select greatest(
        -- learning_activity_days (281): profile_id, day, first_at
        (select max(d.first_at) from public.learning_activity_days d
          where d.profile_id = pop.profile_id and d.first_at < pop.as_of),
        -- problem_attempts (018; 'learning_event' kind from 065)
        (select max(a.created_at) from public.problem_attempts a
          where a.profile_id = pop.profile_id and a.kind <> 'learning_event'
            and a.created_at < pop.as_of),
        -- problem_submissions (133)
        (select max(s.created_at) from public.problem_submissions s
          where s.profile_id = pop.profile_id and s.created_at < pop.as_of)
    ) as last_active_at
) la on true
left join lateral (
    select
        count(distinct d.day) filter (where d.first_at >= pop.as_of - interval '168 hours')
            as active_days_7,
        count(distinct d.day) as active_days_30
    from public.learning_activity_days d
    where d.profile_id = pop.profile_id
      and d.first_at >= pop.as_of - interval '720 hours'
      and d.first_at < pop.as_of
) ad on true
left join lateral (
    select
        count(*) filter (where a.created_at >= pop.as_of - interval '168 hours') as attempts_7,
        count(*) as attempts_30,
        avg(case when a.correct then 1.0 else 0.0 end) as correct_rate_30,
        count(distinct a.problem_id) as distinct_problems_30
    from public.problem_attempts a
    where a.profile_id = pop.profile_id
      and a.kind <> 'learning_event'
      and a.created_at >= pop.as_of - interval '720 hours'
      and a.created_at < pop.as_of
) att on true
left join lateral (
    select count(*) as submissions_30
    from public.problem_submissions s
    where s.profile_id = pop.profile_id
      and s.created_at >= pop.as_of - interval '720 hours'
      and s.created_at < pop.as_of
) sub on true
left join lateral (
    -- unified crm_ops.tickets (product_feedback origin)
    select count(*) as feedback_90
    from crm_ops.tickets f
    where f.ticket_origin = 'product_feedback'
      and f.reporter_profile_id = pop.profile_id
      and not f.is_internal
      and f.created_at >= pop.as_of - interval '2160 hours'
      and f.created_at < pop.as_of
) fb on true
left join lateral (
    -- billing_checkout_starts (283): plan_id, "interval", created_at
    select c."interval" as billing_interval
    from billing.checkout_starts c
    where c.profile_id = pop.profile_id
      and c.plan_id in ('pro', 'starter')
      and c.created_at < pop.as_of
    order by c.created_at desc, c.id desc
    limit 1
) ck on true
left join lateral (
    -- billing_subscription_events (159): newest non-intent transition touching a paid plan
    select e.status, e.plan_id
    from billing.subscription_events e
    where e.profile_id = pop.profile_id
      and e.created_at < pop.as_of
      and e.status <> 'cancel_intent'
      and (e.plan_id in ('pro', 'starter') or e.previous_plan in ('pro', 'starter'))
    order by e.created_at desc, e.id desc
    limit 1
) st on true
left join lateral (
    select max(e.created_at) as last_activation_at
    from billing.subscription_events e
    where e.profile_id = pop.profile_id
      and e.created_at < pop.as_of
      and e.status in ('active', 'trialing', 'comp')
      and e.plan_id in ('pro', 'starter')
) act on true
left join lateral (
    -- cancel_intent rows + save_offer column (283)
    select max(e.created_at) as last_cancel_intent_at
    from billing.subscription_events e
    where e.profile_id = pop.profile_id
      and e.created_at < pop.as_of
      and e.status = 'cancel_intent'
      and e.save_offer = ''
) ci on true
`

// mlPayingPopulationSQL mirrors churn/dataset.py's population at T = $1:
// non-anonymous, non-test accounts created before T with paid-plan history in
// billing_subscription_events. The state filter below keeps PAYING_STATUSES.
const mlPayingPopulationSQL = `
paid_history as (
  -- Latest non-intent paid-plan event per account before T: the same event
  -- the features' subscription_state reads. Filtering to paying accounts
  -- here, before the pool cap, keeps a long-standing (e.g. yearly) payer
  -- whose last billing event is old from falling out of a capped pool.
  select distinct on (e.profile_id)
    e.profile_id, e.created_at as last_event_at, e.status, e.plan_id
  from billing.subscription_events e
  where e.profile_id is not null
    and e.created_at < $1::timestamptz
    and e.status <> 'cancel_intent'
    and (e.plan_id in ('pro', 'starter') or e.previous_plan in ('pro', 'starter'))
  order by e.profile_id, e.created_at desc, e.id desc
),
population as (
  select p.id as profile_id, $1::timestamptz as as_of
  from paid_history h
  join public.profiles p on p.id = h.profile_id
  where p.created_at < $1::timestamptz and not p.is_anonymous and not p.is_test
    and not p.is_admin and coalesce(btrim(p.admin_role), '') = ''
    and h.plan_id in ('pro', 'starter') and h.status in ('active', 'trialing', 'past_due', 'unpaid')
  order by h.last_event_at desc, p.id
  limit 5000
)`

// mlRecentPopulationSQL mirrors upgrade/dataset.py's prefilter at T = $1:
// created in, or any activity in, the 720 hours (30 elapsed days, as the
// recency rule counts them; not DST-dependent calendar days) before T. Built
// from the activity tables (indexed by time) rather than an exists() per profile.
const mlRecentPopulationSQL = `
recent as (
  select p.id as profile_id, max(p.created_at) as last_at
  from public.profiles p
  where p.created_at >= $1::timestamptz - interval '720 hours' and p.created_at < $1::timestamptz
  group by p.id
  union all
  select d.profile_id, max(d.first_at)
  from public.learning_activity_days d
  where d.first_at >= $1::timestamptz - interval '720 hours' and d.first_at < $1::timestamptz
  group by d.profile_id
  union all
  select a.profile_id, max(a.created_at)
  from public.problem_attempts a
  where a.kind <> 'learning_event'
    and a.created_at >= $1::timestamptz - interval '720 hours' and a.created_at < $1::timestamptz
  group by a.profile_id
  union all
  select s.profile_id, max(s.created_at)
  from public.problem_submissions s
  where s.created_at >= $1::timestamptz - interval '720 hours' and s.created_at < $1::timestamptz
  group by s.profile_id
),
population as (
  select p.id as profile_id, $1::timestamptz as as_of
  from (select profile_id, max(last_at) as last_at from recent group by profile_id) r
  join public.profiles p on p.id = r.profile_id
  where p.created_at < $1::timestamptz and not p.is_anonymous and not p.is_test
    and not p.is_admin and coalesce(btrim(p.admin_role), '') = ''
  order by r.last_at desc, p.id
  limit 5000
)`

// Live-only filter on top of the trainers' populations: staff accounts are
// Pro by role, not by a purchase decision, so they are never ranked.
const mlNotStaffSQL = `not pr2.is_admin and coalesce(btrim(pr2.admin_role), '') = ''`

// The cohort state rules over a features row, shared by the ranked cohorts and
// the named-account route so the two can never disagree about who is scored.
const (
	// churn/dataset.py PAYING_STATUSES.
	mlPayingStateSQL = `f.subscription_state in ('active', 'trialing', 'past_due', 'unpaid')`
	// upgrade/dataset.py: not subscribed at T and recently active.
	mlRecentFreeStateSQL = `f.subscription_state not in ('active', 'trialing', 'comp', 'past_due', 'unpaid')
  and (f.days_since_last_active < 30 or f.tenure_days < 30)`
)

// mlNamedPopulationSQL is the trainers' account exclusions (non-anonymous,
// non-test, created before T = $1) over an explicit id list ($2) instead of a
// cohort scan; the cohort column of mlNamedAccountFeaturesSQL then decides
// which model, if either, reads each row.
const mlNamedPopulationSQL = `
population as (
  select p.id as profile_id, $1::timestamptz as as_of
  from public.profiles p
  where p.id = any($2::uuid[])
    and p.created_at < $1::timestamptz
    and not p.is_anonymous
    and not p.is_test
)`

// mlNamedAccountFeaturesSQL: ACCOUNT_FEATURES for the named accounts plus
// their cohort, empty for an account neither model scores (comp, lapsed, idle).
var mlNamedAccountFeaturesSQL = "with " + mlNamedPopulationSQL + ",\nfeatures as (" + mlAccountFeaturesCoreSQL + `)
select f.profile_id,
       case when ` + mlPayingStateSQL + ` then '` + string(mlCohortPaying) + `'
            when ` + mlRecentFreeStateSQL + ` then '` + string(mlCohortRecentFree) + `'
            else '' end as cohort,
       f.tenure_days, f.days_since_last_active,
       f.active_days_7, f.active_days_30,
       f.attempts_7, f.attempts_30, f.correct_rate_30,
       f.distinct_problems_30, f.submissions_30, f.feedback_90,
       f.is_yearly, f.cancel_at_period_end
from features f
join public.profiles pr2 on pr2.id = f.profile_id::uuid
where ` + mlNotStaffSQL + `
order by f.profile_id`

func (r *Repository) MLNamedAccountFeatures(
	ctx context.Context, profileIDs []string, asOf time.Time,
) ([]mlAccountFeatures, error) {
	if len(profileIDs) == 0 {
		return nil, nil
	}
	rows, err := r.db.Pool().Query(ctx, mlNamedAccountFeaturesSQL, asOf.UTC(), profileIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []mlAccountFeatures
	for rows.Next() {
		var f mlAccountFeatures
		var cohort string
		if err := rows.Scan(
			&f.ProfileID, &cohort,
			&f.TenureDays, &f.DaysSinceLastActive,
			&f.ActiveDays7, &f.ActiveDays30,
			&f.Attempts7, &f.Attempts30, &f.CorrectRate30,
			&f.DistinctProblems30, &f.Submissions30, &f.Feedback90,
			&f.IsYearly, &f.CancelAtPeriodEnd,
		); err != nil {
			return nil, err
		}
		f.Cohort = mlAccountCohort(cohort)
		out = append(out, f)
	}
	return out, rows.Err()
}

// mlAccountRowsSQL selects the scored rows in mlAccountFeatures scan order.
const mlAccountRowsSQL = `
select f.profile_id,
       coalesce(pr2.display_name, '') as display_name,
       coalesce(pr2.email, '') as email,
       f.tenure_days, f.days_since_last_active,
       f.active_days_7, f.active_days_30,
       f.attempts_7, f.attempts_30, f.correct_rate_30,
       f.distinct_problems_30, f.submissions_30, f.feedback_90,
       f.is_yearly, f.cancel_at_period_end
from features f
join public.profiles pr2 on pr2.id = f.profile_id::uuid
where ` + mlNotStaffSQL

func mlAccountFeaturesSQL(cohort mlAccountCohort) (string, error) {
	features := "features as (" + mlAccountFeaturesCoreSQL + ")"
	switch cohort {
	case mlCohortPaying:
		// The least recently active are the likeliest churners, so a pool cap
		// keeps them.
		return "with " + mlPayingPopulationSQL + ",\n" + features + mlAccountRowsSQL + `
  and ` + mlPayingStateSQL + `
order by f.days_since_last_active desc, f.profile_id
limit $2`, nil
	case mlCohortRecentFree:
		return "with " + mlRecentPopulationSQL + ",\n" + features + mlAccountRowsSQL + `
  and ` + mlRecentFreeStateSQL + `
order by f.days_since_last_active asc, f.profile_id
limit $2`, nil
	}
	return "", fmt.Errorf("learning ml: unknown account cohort %q", cohort)
}

func (r *Repository) MLAccountFeatures(
	ctx context.Context, cohort mlAccountCohort, asOf time.Time, limit int,
) ([]mlAccountFeatures, error) {
	query, err := mlAccountFeaturesSQL(cohort)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Pool().Query(ctx, query, asOf.UTC(), boundedRepositoryLimit(limit, mlAccountPool))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []mlAccountFeatures
	for rows.Next() {
		var f mlAccountFeatures
		if err := rows.Scan(
			&f.ProfileID, &f.DisplayName, &f.Email,
			&f.TenureDays, &f.DaysSinceLastActive,
			&f.ActiveDays7, &f.ActiveDays30,
			&f.Attempts7, &f.Attempts30, &f.CorrectRate30,
			&f.DistinctProblems30, &f.Submissions30, &f.Feedback90,
			&f.IsYearly, &f.CancelAtPeriodEnd,
		); err != nil {
			return nil, err
		}
		out = append(out, f)
	}
	return out, rows.Err()
}

// mlDailyMetricsSQL: one row per UTC day in [$1, $2], every series filled.
// Each series is defined exactly as anomaly/dataset.py builds it, because the
// detector's per-metric sensitivity is tuned on that series
// (TestMLDailyMetricsSQLContract):
//
//	signups         profiles.registered_at (231), non-anonymous, non-test: an
//	                adopted guest counts on the day it became a member;
//	attempts        problem_attempts.created_at, 'learning_event' rows (065) excluded;
//	submissions     problem_submissions.ingested_at (137; created_at is client-supplied);
//	active_learners distinct profiles per learning_activity_days.day (281);
//	client_errors   client_error_reports.received_at;
//	feedback        product_feedback.created_at.
const mlDailyMetricsSQL = `
with bounds as (
  select ($1::date)::timestamp at time zone 'UTC' as lo,
         ($2::date + 1)::timestamp at time zone 'UTC' as hi
),
days as (
  select g::date as day
  from generate_series($1::date::timestamp, $2::date::timestamp, interval '1 day') as g
),
signups as (
  select (p.registered_at at time zone 'UTC')::date as day, count(*) as n
  from public.profiles p, bounds b
  where not p.is_anonymous and not p.is_test
    and p.registered_at >= b.lo and p.registered_at < b.hi
  group by 1
),
attempts as (
  select (pa.created_at at time zone 'UTC')::date as day, count(*) as n
  from public.problem_attempts pa, bounds b
  where pa.kind <> 'learning_event'
    and pa.created_at >= b.lo and pa.created_at < b.hi
  group by 1
),
submissions as (
  select (s.ingested_at at time zone 'UTC')::date as day, count(*) as n
  from public.problem_submissions s, bounds b
  where s.ingested_at >= b.lo and s.ingested_at < b.hi
  group by 1
),
active as (
  select d.day, count(distinct d.profile_id) as n
  from public.learning_activity_days d
  where d.day between $1::date and $2::date
  group by d.day
),
client_errors as (
  select (e.received_at at time zone 'UTC')::date as day, count(*) as n
  from public.client_error_reports e, bounds b
  where e.received_at >= b.lo and e.received_at < b.hi
  group by 1
),
feedback as (
  select (f.created_at at time zone 'UTC')::date as day, count(*) as n
  from crm_ops.tickets f, bounds b
  where f.ticket_origin = 'product_feedback'
    and f.created_at >= b.lo and f.created_at < b.hi
  group by 1
)
select to_char(d.day, 'YYYY-MM-DD'),
       coalesce(su.n, 0)::float8,
       coalesce(atn.n, 0)::float8,
       coalesce(sb.n, 0)::float8,
       coalesce(ac.n, 0)::float8,
       coalesce(ce.n, 0)::float8,
       coalesce(fb.n, 0)::float8
from days d
left join signups su on su.day = d.day
left join attempts atn on atn.day = d.day
left join submissions sb on sb.day = d.day
left join active ac on ac.day = d.day
left join client_errors ce on ce.day = d.day
left join feedback fb on fb.day = d.day
order by d.day`

func (r *Repository) MLDailyMetrics(ctx context.Context, from, to time.Time) ([]mlDailyMetrics, error) {
	rows, err := r.db.Pool().Query(ctx, mlDailyMetricsSQL,
		from.UTC().Format(time.DateOnly), to.UTC().Format(time.DateOnly))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []mlDailyMetrics
	for rows.Next() {
		var day string
		var signups, attempts, submissions, active, clientErrors, feedback float64
		if err := rows.Scan(&day, &signups, &attempts, &submissions, &active, &clientErrors, &feedback); err != nil {
			return nil, err
		}
		out = append(out, mlDailyMetrics{Day: day, Values: map[string]float64{
			"signups":         signups,
			"attempts":        attempts,
			"submissions":     submissions,
			"active_learners": active,
			"client_errors":   clientErrors,
			"feedback":        feedback,
		}})
	}
	return out, rows.Err()
}
