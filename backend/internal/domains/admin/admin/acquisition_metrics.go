package admin

import (
	"context"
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

type activityDaysDistribution struct {
	One         int `json:"one"`
	Two         int `json:"two"`
	ThreeToFive int `json:"threeToFive"`
	SixToTen    int `json:"sixToTen"`
	ElevenPlus  int `json:"elevenPlus"`
}

type acquisitionMetrics struct {
	WindowDays   int                      `json:"windowDays"`
	Activated    int                      `json:"activated"`
	ActivityDays activityDaysDistribution `json:"activityDays"`
	D1           cohortMetric             `json:"d1"`
	D7           cohortMetric             `json:"d7"`
	D30          cohortMetric             `json:"d30"`
	FreeToPro    conversionMetric         `json:"freeToPro"`
	PaidD30      cohortMetric             `json:"paidD30"`
}

func metricRate(numerator, denominator int) float64 {
	if denominator <= 0 {
		return 0
	}
	return float64(numerator) / float64(denominator)
}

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
	if h.h1.Profiles == nil || h.h1.Auth == nil || h.h1.Billing == nil {
		return nil, errH1PortsUnavailable
	}
	out := acquisitionMetrics{WindowDays: 90}
	now := time.Now().UTC()
	profiles, err := h.h1.Profiles.ListProfilesForMetrics(ctx)
	if err != nil {
		return nil, err
	}
	earliestID, err := h.h1.Auth.EarliestIdentityCreatedAtMap(ctx)
	if err != nil {
		return nil, err
	}
	var memberIDs []string
	var memberCreated []time.Time
	for _, p := range profiles {
		if p.IsAnonymous || p.IsTest {
			continue
		}
		created := p.CreatedAt
		if p.RegisteredAt != nil {
			created = *p.RegisteredAt
		} else if idAt, ok := earliestID[p.ID]; ok {
			created = idAt
		}
		memberIDs = append(memberIDs, p.ID)
		memberCreated = append(memberCreated, created)
	}
	if len(memberIDs) == 0 {
		return &out, nil
	}
	proTimes, err := h.h1.Billing.ProEventTimesByProfiles(ctx, memberIDs)
	if err != nil {
		return nil, err
	}
	// Learning activation + retention query stays on admin/admin for Wave 4C-7h2.
	rows, err := h.db.Pool().Query(ctx, `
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
	for rows.Next() {
		var pid string
		var actAt time.Time
		var r1, r7, r30 bool
		if err := rows.Scan(&pid, &actAt, &r1, &r7, &r30); err != nil {
			rows.Close()
			return nil, err
		}
		out.Activated++
		if !actAt.After(now.AddDate(0, 0, -2)) {
			out.D1.Eligible++
			if r1 {
				out.D1.Retained++
			}
		}
		if !actAt.After(now.AddDate(0, 0, -8)) {
			out.D7.Eligible++
			if r7 {
				out.D7.Retained++
			}
		}
		if !actAt.After(now.AddDate(0, 0, -31)) {
			out.D30.Eligible++
			if r30 {
				out.D30.Retained++
			}
		}
		ts := proTimes[pid]
		hadBefore, hadAfter := false, false
		for _, t := range ts {
			if !t.After(actAt) {
				hadBefore = true
			}
			if !t.Before(actAt) {
				hadAfter = true
			}
		}
		if !hadBefore {
			out.FreeToPro.Eligible++
			if hadAfter {
				out.FreeToPro.Converted++
			}
		}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}

	var fpIDs []string
	var fpTimes []time.Time
	for _, id := range memberIDs {
		ts := proTimes[id]
		if len(ts) == 0 {
			continue
		}
		first := ts[0]
		if !first.Before(now.AddDate(0, 0, -90)) && !first.After(now.AddDate(0, 0, -31)) {
			fpIDs = append(fpIDs, id)
			fpTimes = append(fpTimes, first)
		}
	}
	if len(fpIDs) > 0 {
		if err := h.db.Pool().QueryRow(ctx, `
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
from fp`, fpIDs, fpTimes).Scan(&out.PaidD30.Eligible, &out.PaidD30.Retained); err != nil {
			return nil, err
		}
	}

	if err := h.db.Pool().QueryRow(ctx, `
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
		&out.ActivityDays.One, &out.ActivityDays.Two, &out.ActivityDays.ThreeToFive,
		&out.ActivityDays.SixToTen, &out.ActivityDays.ElevenPlus,
	); err != nil {
		return nil, err
	}
	out.D1.Rate = metricRate(out.D1.Retained, out.D1.Eligible)
	out.D7.Rate = metricRate(out.D7.Retained, out.D7.Eligible)
	out.D30.Rate = metricRate(out.D30.Retained, out.D30.Eligible)
	out.FreeToPro.Rate = metricRate(out.FreeToPro.Converted, out.FreeToPro.Eligible)
	out.PaidD30.Rate = metricRate(out.PaidD30.Retained, out.PaidD30.Eligible)
	return &out, nil
}
