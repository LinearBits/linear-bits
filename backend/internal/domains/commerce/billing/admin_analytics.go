package billing

import (
	"context"
	"time"
)

// FunnelBillingStats holds billing-side funnel counts for a set of signup profiles.
type FunnelBillingStats struct {
	CheckoutStarted int
	Purchased       int
	PayingAtStart   int
	Canceled        int
	CancelReasons   map[string]int
}

// QueryFunnelBillingStats computes funnel billing metrics without joining identity.users.
func QueryFunnelBillingStats(ctx context.Context, q AdminQueryer, signupIDs []string, signupTimes []time.Time, nonTestNonAnonIDs []string, since time.Time) (FunnelBillingStats, error) {
	out := FunnelBillingStats{CancelReasons: map[string]int{}}
	if len(signupIDs) > 0 {
		err := q.QueryRow(ctx, `
with signups as (
  select id, created_at from unnest($1::uuid[], $2::timestamptz[]) as s(id, created_at)
)
select
  (select count(*)::int from signups s where exists (
    select 1 from billing.checkout_starts c where c.profile_id = s.id and c.created_at >= s.created_at)),
  (select count(*)::int from signups s where exists (
    select 1 from billing.subscription_events e
    where e.profile_id = s.id and e.status in ('trialing', 'active', 'comp')
      and e.plan_id in ('pro', 'starter') and e.created_at >= s.created_at))`,
			signupIDs, signupTimes).Scan(&out.CheckoutStarted, &out.Purchased)
		if err != nil {
			return out, err
		}
	}
	if len(nonTestNonAnonIDs) > 0 {
		err := q.QueryRow(ctx, `
with latest_before_window as (
  select distinct on (e.profile_id) e.profile_id, e.status
  from billing.subscription_events e
  where e.profile_id = any($1::uuid[])
    and (e.plan_id in ('pro', 'starter') or e.previous_plan in ('pro', 'starter'))
    and e.status <> 'cancel_intent'
    and e.created_at < $2
  order by e.profile_id, e.created_at desc, e.id desc
),
canceled_in_window as (
  select distinct e.profile_id
  from billing.subscription_events e
  join latest_before_window base on base.profile_id = e.profile_id
    and base.status in ('active', 'trialing', 'comp', 'past_due', 'unpaid')
  where e.profile_id = any($1::uuid[])
    and (e.plan_id in ('pro', 'starter') or e.previous_plan in ('pro', 'starter'))
    and e.status in ('canceled', 'none')
    and e.previous_status in ('active', 'trialing', 'comp', 'past_due', 'unpaid')
    and e.created_at >= $2
)
select
  (select count(*)::int from latest_before_window where status in ('active', 'trialing', 'comp', 'past_due', 'unpaid')),
  (select count(*)::int from canceled_in_window)`,
			nonTestNonAnonIDs, since).Scan(&out.PayingAtStart, &out.Canceled)
		if err != nil {
			return out, err
		}
		rows, err := q.Query(ctx, `
select e.cancel_reason, count(*)::int
from billing.subscription_events e
where e.profile_id = any($1::uuid[])
  and e.status = 'cancel_intent'
  and e.created_at >= $2
group by e.cancel_reason
order by 2 desc, 1`, nonTestNonAnonIDs, since)
		if err != nil {
			return out, err
		}
		defer rows.Close()
		for rows.Next() {
			var reason string
			var n int
			if err := rows.Scan(&reason, &n); err != nil {
				return out, err
			}
			if reason == "" {
				reason = "unspecified"
			}
			out.CancelReasons[reason] = n
		}
		if err := rows.Err(); err != nil {
			return out, err
		}
	}
	return out, nil
}

// CountConvertedPaidSince counts profileIDs that entered a paid pro/starter status on/after since.
func CountConvertedPaidSince(ctx context.Context, q AdminQueryer, profileIDs []string, since time.Time) (int, error) {
	if len(profileIDs) == 0 {
		return 0, nil
	}
	var n int
	err := q.QueryRow(ctx, `
select count(*)::int
from unnest($1::uuid[]) as w(profile_id)
where exists (
  select 1 from billing.subscription_events e
  where e.profile_id = w.profile_id
    and e.plan_id in ('pro', 'starter')
    and e.status in ('trialing', 'active', 'comp')
    and e.created_at >= $2)`, profileIDs, since).Scan(&n)
	return n, err
}

// ProEventTimesByProfiles returns profile_id -> all pro trialing/active/comp event timestamps (for acquisition filtering).
func ProEventTimesByProfiles(ctx context.Context, q AdminQueryer, profileIDs []string) (map[string][]time.Time, error) {
	out := map[string][]time.Time{}
	if len(profileIDs) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select e.profile_id::text, e.created_at
from billing.subscription_events e
where e.profile_id = any($1::uuid[])
  and e.plan_id = 'pro' and e.status in ('trialing', 'active', 'comp')
order by e.profile_id, e.created_at`, profileIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var at time.Time
		if err := rows.Scan(&id, &at); err != nil {
			return nil, err
		}
		out[id] = append(out[id], at)
	}
	return out, rows.Err()
}

// OpsTrialStats holds settled trials and conversions, plus 30-day cancellations.
type OpsTrialStats struct {
	Canceled30d     int
	TrialsSettled   int
	TrialsConverted int
}

// QueryOpsTrialStats computes 30-day churn and settled-trial conversion for non-test profile IDs.
func QueryOpsTrialStats(ctx context.Context, q AdminQueryer, nonTestIDs []string) (OpsTrialStats, error) {
	var out OpsTrialStats
	if len(nonTestIDs) == 0 {
		return out, nil
	}
	err := q.QueryRow(ctx, `
with settled_trials as (
  select e.profile_id, min(e.created_at) as started_at
  from billing.subscription_events e
  where e.profile_id = any($1::uuid[])
    and e.status = 'trialing'
    and e.created_at between now() - interval '37 days' and now() - interval '7 days'
  group by e.profile_id
)
select
  (select count(distinct e.profile_id)::int from billing.subscription_events e
    where e.profile_id = any($1::uuid[])
      and e.status = 'canceled'
      and e.previous_status not in ('incomplete', 'incomplete_expired')
      and e.created_at > now() - interval '30 days'),
  (select count(*)::int from settled_trials),
  (select count(*)::int from settled_trials t where exists (
    select 1 from billing.subscription_events e
    where e.profile_id = t.profile_id and e.status = 'active' and e.created_at > t.started_at))`,
		nonTestIDs).Scan(&out.Canceled30d, &out.TrialsSettled, &out.TrialsConverted)
	return out, err
}

// DailyBillingActivity summarizes billing events and refunds in [start, end) excluding testProfileIDs.
type DailyBillingActivity struct {
	NewTrials         int
	TrialConversions  int
	Cancellations     int
	RefundCount       int
	RefundAmountCents int64
	NonUSDRefundCount int
}

// QueryDailyBillingActivity aggregates subscription events and refunds for [start, end).
func QueryDailyBillingActivity(ctx context.Context, q AdminQueryer, start, end time.Time, testProfileIDs []string) (DailyBillingActivity, error) {
	var out DailyBillingActivity
	err := q.QueryRow(ctx, `
select
  (select count(*)::int from billing.subscription_events e
    where not (e.profile_id::text = any($3::text[]))
      and e.created_at >= $1 and e.created_at < $2 and e.status = 'trialing'),
  (select count(*)::int from billing.subscription_events e
    where not (e.profile_id::text = any($3::text[]))
      and e.created_at >= $1 and e.created_at < $2 and e.status = 'active' and e.previous_status = 'trialing'),
  (select count(*)::int from billing.subscription_events e
    where not (e.profile_id::text = any($3::text[]))
      and e.created_at >= $1 and e.created_at < $2 and e.status = 'canceled'),
  (select count(*)::int from billing.refunds r
    where (r.profile_id is null or not (r.profile_id::text = any($3::text[])))
      and r.currency = 'usd' and r.created_at >= $1 and r.created_at < $2),
  coalesce((select sum(r.amount_cents) from billing.refunds r
    where (r.profile_id is null or not (r.profile_id::text = any($3::text[])))
      and r.currency = 'usd' and r.created_at >= $1 and r.created_at < $2), 0)::bigint,
  (select count(*)::int from billing.refunds r
    where (r.profile_id is null or not (r.profile_id::text = any($3::text[])))
      and r.currency <> 'usd' and r.created_at >= $1 and r.created_at < $2)`,
		start, end, testProfileIDs).Scan(
		&out.NewTrials, &out.TrialConversions, &out.Cancellations,
		&out.RefundCount, &out.RefundAmountCents, &out.NonUSDRefundCount,
	)
	return out, err
}
