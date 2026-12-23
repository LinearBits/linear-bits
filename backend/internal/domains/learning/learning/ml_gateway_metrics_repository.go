package learning

import (
	"context"
	"time"
)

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
