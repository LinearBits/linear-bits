package learning

import (
	"context"
	"errors"
	"fmt"
	"math"
	"slices"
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
    coalesce(sub.submissions_30, 0)::int as submissions_30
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
) sub on true`

type rawMLAccountRow struct {
	mlAccountFeatures
	subscriptionState string
}

// mlPopulationCap is a variable so a test can reach it.
var mlPopulationCap = 5000

// mlEligible keeps the accounts the models may score, in order: real people who
// had joined before asOf, not guests, test accounts or staff.
func (r *Repository) mlEligible(
	ctx context.Context, profileIDs []string, asOf time.Time,
) ([]string, map[string]MLProfileInfo, error) {
	profs, err := r.profiles.MLProfileRowsByIDs(ctx, profileIDs)
	if err != nil {
		return nil, nil, err
	}
	eligible := make([]string, 0, len(profileIDs))
	for _, id := range profileIDs {
		p, ok := profs[id]
		if !ok || !p.CreatedAt.Before(asOf) || p.IsAnonymous || p.IsTest || p.IsAdmin || p.AdminRole != "" {
			continue
		}
		eligible = append(eligible, id)
	}
	return eligible, profs, nil
}

func (r *Repository) loadMLAccountRows(ctx context.Context, profileIDs []string, asOf time.Time) ([]mlAccountFeatures, map[string]string, error) {
	if len(profileIDs) == 0 {
		return nil, map[string]string{}, nil
	}
	if r.profiles == nil || r.feedbackMetrics == nil || r.billing == nil {
		return nil, nil, errors.New("learning ML ownership ports not configured")
	}
	eligibleIDs, profs, err := r.mlEligible(ctx, profileIDs, asOf)
	if err != nil {
		return nil, nil, err
	}
	if len(eligibleIDs) == 0 {
		return nil, map[string]string{}, nil
	}
	fbCounts, err := r.feedbackMetrics.ProductFeedbackCountsByProfiles(ctx, eligibleIDs, asOf.Add(-2160*time.Hour), asOf)
	if err != nil {
		return nil, nil, err
	}
	billingSignals, err := r.billing.MLAccountBillingSignals(ctx, eligibleIDs, asOf)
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
		); err != nil {
			return nil, nil, err
		}
		sig, ok := billingSignals[row.ProfileID]
		if !ok {
			sig.SubscriptionState = "none"
		}
		row.IsYearly = sig.IsYearly
		row.CancelAtPeriodEnd = sig.CancelAtPeriodEnd
		row.subscriptionState = sig.SubscriptionState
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
	if r.profiles == nil || r.feedbackMetrics == nil || r.billing == nil {
		return nil, errors.New("learning ML ownership ports not configured")
	}
	asOf = asOf.UTC()
	limit = int(boundedRepositoryLimit(limit, mlAccountPool))
	var candIDs []string
	switch cohort {
	case mlCohortPaying:
		var err error
		candIDs, err = r.billing.MLPayingCohortCandidateIDs(ctx, asOf, mlPopulationCap)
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
		ids := make([]string, len(sorted))
		for i, kv := range sorted {
			ids[i] = kv.id
		}
		// Guests are most of the recent accounts, so they leave before the
		// population is capped.
		for page := range slices.Chunk(ids, mlPopulationCap) {
			eligible, _, err := r.mlEligible(ctx, page, asOf)
			if err != nil {
				return nil, err
			}
			candIDs = append(candIDs, eligible...)
			if len(candIDs) >= mlPopulationCap {
				candIDs = candIDs[:mlPopulationCap]
				break
			}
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
