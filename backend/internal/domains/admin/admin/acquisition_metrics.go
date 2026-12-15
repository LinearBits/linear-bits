package admin

import (
	"context"
	"fmt"
	"time"
)

type cohortMetric struct {
	Eligible int     `json:"eligible"`
	Retained int     `json:"retained"`
	Rate     float64 `json:"rate"`
}

type conversionMetric struct {
	Eligible  int     `json:"eligible"`
	Converted int     `json:"converted"`
	Rate      float64 `json:"rate"`
}

// activityDaysDistribution buckets activated-window members by how many
// distinct days they did anything in the last 90 days. One day is the
// bounce; the tail is the habit the product is trying to build.
type activityDaysDistribution struct {
	One         int `json:"one"`
	Two         int `json:"two"`
	ThreeToFive int `json:"threeToFive"`
	SixToTen    int `json:"sixToTen"`
	ElevenPlus  int `json:"elevenPlus"`
}

type acquisitionMetrics struct {
	WindowDays int `json:"windowDays"`
	Activated  int `json:"activated"`
	// ActivityDays is over every member active in the window, not only the
	// activated cohort: a member who never activated but came back twice is
	// still a reader of the funnel's next step.
	ActivityDays activityDaysDistribution `json:"activityDays"`
	D1           cohortMetric             `json:"d1"`
	D7           cohortMetric             `json:"d7"`
	D30          cohortMetric             `json:"d30"`
	FreeToPro    conversionMetric         `json:"freeToPro"`
	PaidD30      cohortMetric             `json:"paidD30"`
}

const acquisitionMetricsQuery = `
with account_created as (
  select p.id as profile_id,
    coalesce(p.registered_at, min(ai.created_at), p.created_at) as account_created_at
  from public.profiles p
  left join public.auth_identities ai on ai.profile_id=p.id
  where not p.is_anonymous and not p.is_test
  group by p.id, p.registered_at, p.created_at
),
first_run as (
  select distinct on (s.profile_id)
    s.profile_id, s.problem_id, s.ingested_at as first_run_at
  from public.problem_submissions s
  join account_created a on a.profile_id=s.profile_id
  where s.ingested_at >= a.account_created_at
  order by s.profile_id, s.ingested_at, s.id
),
recent_first_run as (
  select a.profile_id, a.account_created_at, r.problem_id, r.first_run_at
  from account_created a
  join first_run r on r.profile_id=a.profile_id
  where r.first_run_at >= now()-interval '90 days'
    and r.first_run_at <= a.account_created_at+interval '24 hours'
),
public_recall as (
  select pa.profile_id, pa.problem_id, min(pa.created_at) as recall_at
  from public.problem_attempts pa
  where pa.kind='recall' and pa.detail->>'source'='public_problem'
    and exists (
      select 1 from recent_first_run rr
      where rr.profile_id=pa.profile_id and rr.problem_id=pa.problem_id
    )
  group by pa.profile_id, pa.problem_id
),
activated_legacy as (
  select r.profile_id, r.first_run_at as activated_at
  from recent_first_run r
  join account_created a on a.profile_id=r.profile_id
  join public_recall pr on pr.profile_id=a.profile_id and pr.problem_id=r.problem_id
  where pr.recall_at <= a.account_created_at
    and r.first_run_at >= now()-interval '90 days'
    and r.first_run_at <= a.account_created_at+interval '24 hours'
),
activated_days as (
  select a.profile_id, min(d.first_at) as activated_at
  from account_created a
  join public.learning_activity_days d on d.profile_id=a.profile_id
  where d.first_at >= now()-interval '90 days'
    and d.first_at >= a.account_created_at
    and d.first_at <= a.account_created_at+interval '24 hours'
  group by a.profile_id
),
activated as (
  select profile_id, min(activated_at) as activated_at
  from (
    select profile_id, activated_at from activated_legacy
    union all
    select profile_id, activated_at from activated_days
  ) u
  group by profile_id
),
activated_free as (
  select a.*
  from activated a
  where not exists (
    select 1 from billing.subscription_events e
    where e.profile_id=a.profile_id and e.plan_id='pro'
      and e.status in ('trialing','active','comp') and e.created_at <= a.activated_at
  )
),
activity as (
  select profile_id, ingested_at as created_at from public.problem_submissions
  where ingested_at >= now()-interval '90 days'
  union all
  select profile_id, created_at from public.problem_attempts
  where created_at >= now()-interval '90 days'
  union all
  select profile_id, last_attempt_at from public.problem_progress
  where last_attempt_at >= now()-interval '90 days'
  union all
  select profile_id, first_at from public.learning_activity_days
  where first_at >= now()-interval '90 days'
),
activity_days_per_member as (
  select x.profile_id, count(distinct date_trunc('day', x.created_at)) as days
  from activity x
  join public.profiles p on p.id=x.profile_id
  where not p.is_anonymous and not p.is_test
  group by x.profile_id
),
first_paid as (
  select e.profile_id, min(e.created_at) as paid_at
  from billing.subscription_events e
  join public.profiles p on p.id=e.profile_id
  where not p.is_anonymous and not p.is_test
    and e.plan_id='pro' and e.status in ('trialing','active','comp')
  group by e.profile_id
)
-- A member is eligible for Dn only once the day it measures, [n, n+1) days
-- after activation, has fully elapsed; counting a half-observed day read as
-- churn and pulled every rate down.
select
  (select count(*) from activated),
  (select count(*) from activated where activated_at <= now()-interval '2 days'),
  (select count(*) from activated a where a.activated_at <= now()-interval '2 days'
    and exists (select 1 from activity x where x.profile_id=a.profile_id
      and x.created_at >= a.activated_at+interval '1 day'
      and x.created_at < a.activated_at+interval '2 days')),
  (select count(*) from activated where activated_at <= now()-interval '8 days'),
  (select count(*) from activated a where a.activated_at <= now()-interval '8 days'
    and exists (select 1 from activity x where x.profile_id=a.profile_id
      and x.created_at >= a.activated_at+interval '7 days'
      and x.created_at < a.activated_at+interval '8 days')),
  (select count(*) from activated where activated_at <= now()-interval '31 days'),
  (select count(*) from activated a where a.activated_at <= now()-interval '31 days'
    and exists (select 1 from activity x where x.profile_id=a.profile_id
      and x.created_at >= a.activated_at+interval '30 days'
      and x.created_at < a.activated_at+interval '31 days')),
  (select count(*) from activated_free),
  (select count(*) from activated_free a where exists (
    select 1 from billing.subscription_events e
    where e.profile_id=a.profile_id and e.plan_id='pro'
      and e.status in ('trialing','active','comp') and e.created_at >= a.activated_at)),
  (select count(*) from first_paid
    where paid_at >= now()-interval '90 days' and paid_at <= now()-interval '31 days'),
  (select count(*) from first_paid p
    where p.paid_at >= now()-interval '90 days' and p.paid_at <= now()-interval '31 days'
      and exists (select 1 from activity x where x.profile_id=p.profile_id
        and x.created_at >= p.paid_at+interval '30 days'
        and x.created_at < p.paid_at+interval '31 days')),
  (select count(*) from activity_days_per_member where days = 1),
  (select count(*) from activity_days_per_member where days = 2),
  (select count(*) from activity_days_per_member where days between 3 and 5),
  (select count(*) from activity_days_per_member where days between 6 and 10),
  (select count(*) from activity_days_per_member where days >= 11)`

func metricRate(numerator, denominator int) float64 {
	if denominator <= 0 {
		return 0
	}
	return float64(numerator) / float64(denominator)
}

// acquisitionMetrics returns the acquisition card, cached for
// analyticsMetricsTTL. The query scans every recall attempt and submission, and
// the dashboard that calls this polls it. A failed read is unavailable, never an
// authoritative zero, and is not cached.
func (h *Handler) acquisitionMetrics(ctx context.Context) (*acquisitionMetrics, error) {
	cached, err := acquisitionMetricsCache.get("", analyticsMetricsTTL, func() (acquisitionMetrics, error) {
		loadCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 20*time.Second)
		defer cancel()
		fresh, err := h.queryAcquisitionMetrics(loadCtx)
		if err != nil {
			return acquisitionMetrics{}, err
		}
		return *fresh, nil
	})
	if err != nil {
		return nil, err
	}
	return &cached, nil
}

func (h *Handler) queryAcquisitionMetrics(ctx context.Context) (*acquisitionMetrics, error) {
	if h.db == nil {
		return nil, fmt.Errorf("database unavailable")
	}
	var out acquisitionMetrics
	out.WindowDays = 90
	err := h.db.Pool().QueryRow(ctx, acquisitionMetricsQuery).Scan(
		&out.Activated,
		&out.D1.Eligible, &out.D1.Retained,
		&out.D7.Eligible, &out.D7.Retained,
		&out.D30.Eligible, &out.D30.Retained,
		&out.FreeToPro.Eligible, &out.FreeToPro.Converted,
		&out.PaidD30.Eligible, &out.PaidD30.Retained,
		&out.ActivityDays.One, &out.ActivityDays.Two, &out.ActivityDays.ThreeToFive,
		&out.ActivityDays.SixToTen, &out.ActivityDays.ElevenPlus,
	)
	if err != nil {
		return nil, err
	}
	out.D1.Rate = metricRate(out.D1.Retained, out.D1.Eligible)
	out.D7.Rate = metricRate(out.D7.Retained, out.D7.Eligible)
	out.D30.Rate = metricRate(out.D30.Retained, out.D30.Eligible)
	out.FreeToPro.Rate = metricRate(out.FreeToPro.Converted, out.FreeToPro.Eligible)
	out.PaidD30.Rate = metricRate(out.PaidD30.Retained, out.PaidD30.Eligible)
	return &out, nil
}
