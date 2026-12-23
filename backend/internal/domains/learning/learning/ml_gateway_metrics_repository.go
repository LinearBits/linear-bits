package learning

import (
	"context"
	"errors"
	"time"
)

const mlDailyMetricsSQL = `
with bounds as (
  select ($1::date)::timestamp at time zone 'UTC' as lo,
         ($2::date + 1)::timestamp at time zone 'UTC' as hi
),
days as (
  select g::date as day
  from generate_series($1::date::timestamp, $2::date::timestamp, interval '1 day') as g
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
)
select to_char(d.day, 'YYYY-MM-DD'),
       coalesce(atn.n, 0)::float8,
       coalesce(sb.n, 0)::float8,
       coalesce(ac.n, 0)::float8
from days d
left join attempts atn on atn.day = d.day
left join submissions sb on sb.day = d.day
left join active ac on ac.day = d.day
order by d.day`

func (r *Repository) MLDailyMetrics(ctx context.Context, from, to time.Time) ([]mlDailyMetrics, error) {
	if r.profiles == nil || r.clientErrorMetrics == nil || r.feedbackMetrics == nil {
		return nil, errors.New("learning ML metrics ownership ports not configured")
	}
	signups, err := r.profiles.MLDailySignupCounts(ctx, from, to)
	if err != nil {
		return nil, err
	}
	clientErrors, err := r.clientErrorMetrics.DailyCounts(ctx, from, to)
	if err != nil {
		return nil, err
	}
	feedback, err := r.feedbackMetrics.DailyProductFeedbackCounts(ctx, from, to)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Pool().Query(ctx, mlDailyMetricsSQL,
		from.UTC().Format(time.DateOnly), to.UTC().Format(time.DateOnly))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []mlDailyMetrics
	for rows.Next() {
		var day string
		var attempts, submissions, active float64
		if err := rows.Scan(&day, &attempts, &submissions, &active); err != nil {
			return nil, err
		}
		out = append(out, mlDailyMetrics{Day: day, Values: map[string]float64{
			"signups":         signups[day],
			"attempts":        attempts,
			"submissions":     submissions,
			"active_learners": active,
			"client_errors":   clientErrors[day],
			"feedback":        feedback[day],
		}})
	}
	return out, rows.Err()
}
