package learning

import (
	"context"
	"errors"
	"fmt"
	"math"
	"sort"
	"time"
)

const mlAccountFeaturesCoreSQL = `
with pop as (
  select unnest($2::uuid[]) as profile_id, $1::timestamptz as as_of
)
select
    pop.profile_id::text as profile_id,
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
    (coalesce(ck.billing_interval, '') = 'year')::int as is_yearly,
    (
        coalesce(st.plan_id in ('pro', 'starter') and st.status in ('active', 'trialing', 'comp', 'past_due', 'unpaid'), false)
        and ci.last_cancel_intent_at is not null
        and (act.last_activation_at is null
             or ci.last_cancel_intent_at > act.last_activation_at)
    )::int as cancel_at_period_end,
    case when st.plan_id in ('pro', 'starter') then st.status else 'none' end as subscription_state
from pop
left join lateral (
    select greatest(
        (select max(d.first_at) from public.learning_activity_days d
          where d.profile_id = pop.profile_id and d.first_at < pop.as_of),
        (select max(a.created_at) from public.problem_attempts a
          where a.profile_id = pop.profile_id and a.kind <> 'learning_event'
            and a.created_at < pop.as_of),
        (select max(s.created_at) from public.problem_submissions s
          where s.profile_id = pop.profile_id and s.created_at < pop.as_of)
    ) as last_active_at
) la on true
left join lateral (
    select
        count(distinct d.day) filter (where d.first_at >= pop.as_of - interval '168 hours') as active_days_7,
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
    select c."interval" as billing_interval
    from billing.checkout_starts c
    where c.profile_id = pop.profile_id
      and c.plan_id in ('pro', 'starter')
      and c.created_at < pop.as_of
    order by c.created_at desc, c.id desc
    limit 1
) ck on true
left join lateral (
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
    select max(e.created_at) as last_cancel_intent_at
    from billing.subscription_events e
    where e.profile_id = pop.profile_id
      and e.created_at < pop.as_of
      and e.status = 'cancel_intent'
      and e.save_offer = ''
) ci on true`

type rawMLAccountRow struct {
	mlAccountFeatures
	subscriptionState string
}

func (r *Repository) loadMLAccountRows(ctx context.Context, profileIDs []string, asOf time.Time) ([]mlAccountFeatures, map[string]string, error) {
	if len(profileIDs) == 0 {
		return nil, map[string]string{}, nil
	}
	if r.profiles == nil || r.feedbackMetrics == nil {
		return nil, nil, errors.New("learning ML ownership ports not configured")
	}
	profs, err := r.profiles.MLProfileRowsByIDs(ctx, profileIDs)
	if err != nil {
		return nil, nil, err
	}
	eligibleIDs := make([]string, 0, len(profileIDs))
	for _, id := range profileIDs {
		p, ok := profs[id]
		if !ok || !p.CreatedAt.Before(asOf) || p.IsAnonymous || p.IsTest || p.IsAdmin || p.AdminRole != "" {
			continue
		}
		eligibleIDs = append(eligibleIDs, id)
	}
	if len(eligibleIDs) == 0 {
		return nil, map[string]string{}, nil
	}
	fbCounts, err := r.feedbackMetrics.ProductFeedbackCountsByProfiles(ctx, eligibleIDs, asOf.Add(-2160*time.Hour), asOf)
	if err != nil {
		return nil, nil, err
	}
	rows, err := r.db.Pool().Query(ctx, mlAccountFeaturesCoreSQL, asOf.UTC(), eligibleIDs)
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()
	out := make([]mlAccountFeatures, 0, len(eligibleIDs))
	states := make(map[string]string, len(eligibleIDs))
	for rows.Next() {
		var row rawMLAccountRow
		if err := rows.Scan(
			&row.ProfileID,
			&row.DaysSinceLastActive,
			&row.ActiveDays7, &row.ActiveDays30,
			&row.Attempts7, &row.Attempts30, &row.CorrectRate30,
			&row.DistinctProblems30, &row.Submissions30,
			&row.IsYearly, &row.CancelAtPeriodEnd,
			&row.subscriptionState,
		); err != nil {
			return nil, nil, err
		}
		p := profs[row.ProfileID]
		row.DisplayName = p.DisplayName
		row.Email = p.Email
		tenure := int(math.Floor(asOf.Sub(p.CreatedAt).Seconds() / 86400))
		if tenure < 0 {
			tenure = 0
		}
		row.TenureDays = tenure
		row.Feedback90 = fbCounts[row.ProfileID]
		states[row.ProfileID] = row.subscriptionState
		out = append(out, row.mlAccountFeatures)
	}
	return out, states, rows.Err()
}

func mlCohortForState(state string, daysSinceLastActive, tenureDays int) mlAccountCohort {
	switch state {
	case "active", "trialing", "past_due", "unpaid":
		return mlCohortPaying
	case "comp":
		return ""
	default:
		if daysSinceLastActive < 30 || tenureDays < 30 {
			return mlCohortRecentFree
		}
		return ""
	}
}

func (r *Repository) MLNamedAccountFeatures(
	ctx context.Context, profileIDs []string, asOf time.Time,
) ([]mlAccountFeatures, error) {
	if len(profileIDs) == 0 {
		return nil, nil
	}
	rows, states, err := r.loadMLAccountRows(ctx, profileIDs, asOf.UTC())
	if err != nil {
		return nil, err
	}
	for i := range rows {
		rows[i].Cohort = mlCohortForState(states[rows[i].ProfileID], rows[i].DaysSinceLastActive, rows[i].TenureDays)
	}
	sort.Slice(rows, func(i, j int) bool { return rows[i].ProfileID < rows[j].ProfileID })
	return rows, nil
}

func (r *Repository) MLAccountFeatures(
	ctx context.Context, cohort mlAccountCohort, asOf time.Time, limit int,
) ([]mlAccountFeatures, error) {
	if r.profiles == nil || r.feedbackMetrics == nil {
		return nil, errors.New("learning ML ownership ports not configured")
	}
	asOf = asOf.UTC()
	limit = int(boundedRepositoryLimit(limit, mlAccountPool))
	var candIDs []string
	switch cohort {
	case mlCohortPaying:
		rows, err := r.db.Pool().Query(ctx, `
select profile_id::text from (
  select distinct on (e.profile_id)
    e.profile_id, e.created_at as last_event_at, e.status, e.plan_id
  from billing.subscription_events e
  where e.profile_id is not null
    and e.created_at < $1::timestamptz
    and e.status <> 'cancel_intent'
    and (e.plan_id in ('pro', 'starter') or e.previous_plan in ('pro', 'starter'))
  order by e.profile_id, e.created_at desc, e.id desc
) h
where h.plan_id in ('pro', 'starter') and h.status in ('active', 'trialing', 'past_due', 'unpaid')
order by h.last_event_at desc, h.profile_id
limit 5000`, asOf)
		if err != nil {
			return nil, err
		}
		for rows.Next() {
			var id string
			if err := rows.Scan(&id); err != nil {
				rows.Close()
				return nil, err
			}
			candIDs = append(candIDs, id)
		}
		err = rows.Err()
		rows.Close()
		if err != nil {
			return nil, err
		}
	case mlCohortRecentFree:
		since := asOf.Add(-720 * time.Hour)
		created, err := r.profiles.MLRecentCreatedProfiles(ctx, since, asOf)
		if err != nil {
			return nil, err
		}
		latest := make(map[string]time.Time, len(created))
		for id, at := range created {
			latest[id] = at
		}
		rows, err := r.db.Pool().Query(ctx, `
select profile_id::text, max(last_at) from (
  select d.profile_id, max(d.first_at) as last_at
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
) u group by profile_id`, asOf)
		if err != nil {
			return nil, err
		}
		for rows.Next() {
			var id string
			var at time.Time
			if err := rows.Scan(&id, &at); err != nil {
				rows.Close()
				return nil, err
			}
			if prev, ok := latest[id]; !ok || at.After(prev) {
				latest[id] = at
			}
		}
		err = rows.Err()
		rows.Close()
		if err != nil {
			return nil, err
		}
		type kv struct {
			id string
			at time.Time
		}
		sorted := make([]kv, 0, len(latest))
		for id, at := range latest {
			sorted = append(sorted, kv{id: id, at: at})
		}
		sort.Slice(sorted, func(i, j int) bool {
			if !sorted[i].at.Equal(sorted[j].at) {
				return sorted[i].at.After(sorted[j].at)
			}
			return sorted[i].id < sorted[j].id
		})
		if len(sorted) > 5000 {
			sorted = sorted[:5000]
		}
		candIDs = make([]string, len(sorted))
		for i, kv := range sorted {
			candIDs[i] = kv.id
		}
	default:
		return nil, fmt.Errorf("learning ml: unknown account cohort %q", cohort)
	}
	rows, states, err := r.loadMLAccountRows(ctx, candIDs, asOf)
	if err != nil {
		return nil, err
	}
	out := make([]mlAccountFeatures, 0, len(rows))
	for _, row := range rows {
		if mlCohortForState(states[row.ProfileID], row.DaysSinceLastActive, row.TenureDays) != cohort {
			continue
		}
		out = append(out, row)
	}
	if cohort == mlCohortPaying {
		sort.Slice(out, func(i, j int) bool {
			if out[i].DaysSinceLastActive != out[j].DaysSinceLastActive {
				return out[i].DaysSinceLastActive > out[j].DaysSinceLastActive
			}
			return out[i].ProfileID < out[j].ProfileID
		})
	} else {
		sort.Slice(out, func(i, j int) bool {
			if out[i].DaysSinceLastActive != out[j].DaysSinceLastActive {
				return out[i].DaysSinceLastActive < out[j].DaysSinceLastActive
			}
			return out[i].ProfileID < out[j].ProfileID
		})
	}
	if len(out) > limit {
		out = out[:limit]
	}
	return out, nil
}
