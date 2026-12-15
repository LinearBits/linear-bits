package admin

import (
	"context"
	"fmt"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"time"
)

// The daily run allowance, fleet-wide.
//
// Between a signup and a subscription sits the meter the free tier is priced
// against (migration 279): a small daily allowance of sandbox runs. These
// numbers are what an operator needs before touching that allowance — a limit
// nobody reaches is not a paywall, and a limit everybody hits before lunch is a
// cancellation. They replace the token-wallet funnel the dashboard drew until
// migration 270 retired every learning price.
//
// Population is members only (not anonymous, not test), whatever their plan
// today: a member who ran code this week and converted is exactly the row the
// funnel exists to count.
type runQuotaMetrics struct {
	// DayRef is the UTC day the "today" tiles describe, "2026-10-15".
	DayRef string `json:"dayRef"`
	// Limit is the free plan's configured daily allowance, 0 when the rule is
	// missing or unlimited.
	Limit int `json:"limit"`
	// Members is the non-anonymous, non-test population.
	Members int `json:"members"`
	// RanToday is how many members spent at least one run today.
	RanToday int `json:"ranToday"`
	// RunsToday is every run spent today, over all of them.
	RunsToday int `json:"runsToday"`
	// HitLimit is how many of today's runners have nothing left today.
	HitLimit int `json:"hitLimit"`
	// Ran7d is how many members spent a run in the last seven days.
	Ran7d int `json:"ran7d"`
	// Converted7d is how many of those started a paid plan in the same window —
	// the only conversion the allowance can claim any part of.
	Converted7d int `json:"converted7d"`
}

// One statement: a dashboard poll must not fan out into per-tile queries.
const runQuotaMetricsQuery = `
with members as (
  select p.id
  from public.profiles p
  where not p.is_anonymous and not p.is_test
),
debits as (
  select l.profile_id, l.created_at
  from billing.meter_ledger l
  join members m on m.id = l.profile_id
  where l.meter_key = $1 and l.reason = $2 and l.delta < 0
    and l.created_at >= $4
),
today as (
  select profile_id, count(*)::int as runs
  from debits
  where created_at >= $3
  group by profile_id
),
spent_out as (
  select b.profile_id
  from billing.meter_balances b
  join today t on t.profile_id = b.profile_id
  where b.meter_key = $1 and b.balance <= 0
),
week as (
  select distinct profile_id from debits
)
select
  coalesce((
    select r.amount from billing.grant_rules r
    where r.source_kind = 'plan' and r.source_id = 'free' and r.entitlement_key = $1
    limit 1), 0),
  (select count(*) from members),
  (select count(*) from today),
  (select coalesce(sum(runs), 0) from today),
  (select count(*) from spent_out),
  (select count(*) from week),
  (select count(*) from week w where exists (
    select 1 from billing.subscription_events e
    where e.profile_id = w.profile_id
      and e.plan_id in ('pro', 'starter')
      and e.status in ('trialing', 'active', 'comp')
      and e.created_at >= $4))`

// runQuotaReason mirrors reasonSandboxRun in internal/learning/run_quota.go,
// the ledger reason every allowance debit is written under.
const runQuotaReason = "sandbox_run"

// runQuotaMetrics returns the daily-run funnel, cached for analyticsMetricsTTL
// and scoped to the UTC day so the first read of a new day is never answered
// with yesterday's numbers. A failed read is not cached.
func (h *Handler) runQuotaMetrics(ctx context.Context) (*runQuotaMetrics, error) {
	day := time.Now().UTC().Format("2006-01-02")
	cached, err := runQuotaMetricsCache.get(day, analyticsMetricsTTL, func() (runQuotaMetrics, error) {
		loadCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 15*time.Second)
		defer cancel()
		fresh, err := h.queryRunQuotaMetrics(loadCtx)
		if err != nil {
			return runQuotaMetrics{}, err
		}
		return *fresh, nil
	})
	if err != nil {
		return nil, err
	}
	return &cached, nil
}

func (h *Handler) queryRunQuotaMetrics(ctx context.Context) (*runQuotaMetrics, error) {
	if h.db == nil {
		return nil, fmt.Errorf("database unavailable")
	}
	now := time.Now().UTC()
	dayStart := now.Truncate(24 * time.Hour)
	out := runQuotaMetrics{DayRef: now.Format("2006-01-02")}
	if err := h.db.Pool().QueryRow(ctx, runQuotaMetricsQuery,
		entitlementkit.MeterSandboxRuns, runQuotaReason, dayStart, dayStart.AddDate(0, 0, -6),
	).Scan(
		&out.Limit, &out.Members, &out.RanToday, &out.RunsToday,
		&out.HitLimit, &out.Ran7d, &out.Converted7d,
	); err != nil {
		return nil, err
	}
	if out.Limit < 0 {
		// A NULL amount reads as Unlimited (-1); the tile shows 0 for "no limit".
		out.Limit = 0
	}
	return &out, nil
}
