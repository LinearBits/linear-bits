package admin

import (
	"context"
	"fmt"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"time"
)

// The paid funnel and churn, from server-side facts only.
//
// Browser analytics can draw a funnel too, but consent hides most of it and
// nothing in it is money. This one is built from rows the API wrote: a signup
// (profiles), activation (acquisition_metrics.go, migration 281), the
// allowance wall (a sandbox_runs meter at zero after a spend), a checkout
// session the API created (billing_checkout_starts, migration 283), and the
// first paid subscription event. Churn is cancellations in the window over
// the paying population at its start, from the same events table.
type funnelMetrics struct {
	WindowDays int `json:"windowDays"`
	// Signups is non-anonymous, non-test accounts created in the window.
	Signups int `json:"signups"`
	// Activated is signups with any activity day within 24h of creation.
	Activated int `json:"activated"`
	// HitLimit is signups whose daily run allowance reached zero at least once.
	HitLimit int `json:"hitLimit"`
	// CheckoutStarted is signups for whom the API created a plan checkout.
	CheckoutStarted int `json:"checkoutStarted"`
	// Purchased is signups with a trialing/active/comp subscription event.
	Purchased int `json:"purchased"`
	// Churn: subscriptions that ended in the window over those paying at its start.
	PayingAtStart int     `json:"payingAtStart"`
	Canceled      int     `json:"canceled"`
	ChurnRate     float64 `json:"churnRate"`
	// CancelReasons is the count of recorded cancel intents by reason, window-wide.
	CancelReasons map[string]int `json:"cancelReasons"`
}

// One statement over the window (TestMetricsHandlerIssuesNoPerMetricQueries).
const funnelMetricsQuery = `
with signups as (
  select p.id as profile_id, p.created_at
  from public.profiles p
  where not p.is_anonymous and not p.is_test
    and p.created_at >= $1
),
activated as (
  select s.profile_id
  from signups s
  where exists (
    select 1 from public.learning_activity_days d
    where d.profile_id = s.profile_id
      and d.first_at >= s.created_at
      and d.first_at <= s.created_at + interval '24 hours'
  )
),
hit_limit as (
  select s.profile_id
  from signups s
  where exists (
    select 1 from billing.meter_ledger l
    where l.profile_id = s.profile_id and l.meter_key = $2 and l.reason = $3 and l.delta < 0
  )
  and exists (
    select 1 from billing.meter_balances b
    where b.profile_id = s.profile_id and b.meter_key = $2 and b.balance <= 0
  )
),
checkout_started as (
  select s.profile_id
  from signups s
  where exists (
    select 1 from billing.checkout_starts c
    where c.profile_id = s.profile_id and c.created_at >= s.created_at
  )
),
purchased as (
  select s.profile_id
  from signups s
  where exists (
    select 1 from billing.subscription_events e
    where e.profile_id = s.profile_id
      and e.status in ('trialing', 'active', 'comp')
      and e.plan_id in ('pro', 'starter')
      and e.created_at >= s.created_at
  )
),
latest_before_window as (
  select distinct on (e.profile_id) e.profile_id, e.status
  from billing.subscription_events e
  join public.profiles p on p.id = e.profile_id
  where not p.is_anonymous and not p.is_test
    -- A cancellation row names the plan it left in previous_plan ('free' is
    -- in plan_id), and it must count as the latest state.
    and (e.plan_id in ('pro', 'starter') or e.previous_plan in ('pro', 'starter'))
    and e.status <> 'cancel_intent'
    and e.created_at < $1
  order by e.profile_id, e.created_at desc, e.id desc
),
canceled_in_window as (
  -- Only the base the rate divides by: a trial that started and ended inside
  -- the window is not churn from that base, and counting it pushed the rate
  -- past 100%.
  select distinct e.profile_id
  from billing.subscription_events e
  join public.profiles p on p.id = e.profile_id
  join latest_before_window base on base.profile_id = e.profile_id
    and base.status in ('active', 'trialing', 'comp', 'past_due', 'unpaid')
  where not p.is_anonymous and not p.is_test
    and (e.plan_id in ('pro', 'starter') or e.previous_plan in ('pro', 'starter'))
    and e.status in ('canceled', 'none')
    and e.previous_status in ('active', 'trialing', 'comp', 'past_due', 'unpaid')
    and e.created_at >= $1
)
select
  (select count(*) from signups),
  (select count(*) from activated),
  (select count(*) from hit_limit),
  (select count(*) from checkout_started),
  (select count(*) from purchased),
  (select count(*) from latest_before_window where status in ('active', 'trialing', 'comp', 'past_due', 'unpaid')),
  (select count(*) from canceled_in_window)`

const funnelCancelReasonsQuery = `
select e.cancel_reason, count(*)::int
from billing.subscription_events e
join public.profiles p on p.id = e.profile_id
where not p.is_anonymous and not p.is_test
  and e.status = 'cancel_intent'
  and e.created_at >= $1
group by e.cancel_reason
order by 2 desc, 1`

const funnelWindowDays = 30

// funnelMetrics returns the paid funnel, cached per UTC day like the other
// analytics blocks. A failed read is unavailable, never a zero.
func (h *Handler) funnelMetrics(ctx context.Context) (*funnelMetrics, error) {
	day := time.Now().UTC().Format("2006-01-02")
	cached, err := funnelMetricsCache.get(day, analyticsMetricsTTL, func() (funnelMetrics, error) {
		loadCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 15*time.Second)
		defer cancel()
		fresh, err := h.queryFunnelMetrics(loadCtx)
		if err != nil {
			return funnelMetrics{}, err
		}
		return *fresh, nil
	})
	if err != nil {
		return nil, err
	}
	reasons := make(map[string]int, len(cached.CancelReasons))
	for k, v := range cached.CancelReasons {
		reasons[k] = v
	}
	cached.CancelReasons = reasons
	return &cached, nil
}

func (h *Handler) queryFunnelMetrics(ctx context.Context) (*funnelMetrics, error) {
	if h.db == nil {
		return nil, fmt.Errorf("database unavailable")
	}
	out := funnelMetrics{WindowDays: funnelWindowDays, CancelReasons: map[string]int{}}
	since := time.Now().UTC().AddDate(0, 0, -funnelWindowDays)
	if err := h.db.Pool().QueryRow(ctx, funnelMetricsQuery, since, entitlementkit.MeterSandboxRuns, runQuotaReason).Scan(
		&out.Signups, &out.Activated, &out.HitLimit, &out.CheckoutStarted, &out.Purchased,
		&out.PayingAtStart, &out.Canceled,
	); err != nil {
		return nil, err
	}
	out.ChurnRate = metricRate(out.Canceled, out.PayingAtStart)
	rows, err := h.db.Pool().Query(ctx, funnelCancelReasonsQuery, since)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var reason string
		var n int
		if err := rows.Scan(&reason, &n); err != nil {
			return nil, err
		}
		if reason == "" {
			reason = "unspecified"
		}
		out.CancelReasons[reason] = n
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return &out, nil
}
