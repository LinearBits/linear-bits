package admin

import (
	"context"
	"fmt"
	"math"
	"slices"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// The wallet funnel, fleet-wide.
//
// Every other metric here starts at the subscription (billing_subscription_events)
// or at a judged run. Between them sits the meter the whole free tier is priced
// against, and until now nothing reported it: how many members have claimed a
// wallet this period, how many have spent anything, how many are near the
// bottom, and whether running low turns into paying. Those numbers are what an
// operator needs before touching the allowance — a limit nobody reaches is
// not a paywall, and a limit everybody hits in a week is a cancellation.
//
// Population is members only (not anonymous, not test), on the CURRENT period,
// whatever their plan today: a spender who converted this month is the one row
// the funnel exists to count, and filtering to free-plan accounts would drop it.

// walletSpendByAction is what the fleet spent on one priced action this period.
type walletSpendByAction struct {
	ActionKey string `json:"actionKey"`
	Count     int    `json:"count"`
	Tokens    int    `json:"tokens"`
	Profiles  int    `json:"profiles"`
}

type walletMetrics struct {
	PeriodRef string `json:"periodRef"`
	// Allowance is the free plan's monthly grant as configured, 0 when the rule
	// is missing or unlimited.
	Allowance int `json:"allowance"`
	// Members is the non-anonymous, non-test population.
	Members int `json:"members"`
	// WalletsClaimed is how many of them read their wallet this period; a
	// member who never opened the learn app has no row at all.
	WalletsClaimed int `json:"walletsClaimed"`
	// Spenders is how many bought anything priced this period.
	Spenders int `json:"spenders"`
	// The wallet levels the app itself warns at, counted over claimed wallets.
	// Cumulative — every wallet below the line — so Low >= Critical >= Empty.
	Low      int `json:"low"`
	Critical int `json:"critical"`
	Empty    int `json:"empty"`
	// Spend distribution over spenders.
	SpentTokens int `json:"spentTokens"`
	SpendP50    int `json:"spendP50"`
	SpendP90    int `json:"spendP90"`
	SpendMax    int `json:"spendMax"`
	// ConvertedSpenders is spenders who started a paid plan this period —
	// the only conversion the wallet can claim any part of.
	ConvertedSpenders int                   `json:"convertedSpenders"`
	ByAction          []walletSpendByAction `json:"byAction"`
}

const walletMetricsQuery = `
with members as (
  select p.id
  from public.profiles p
  where not p.is_anonymous and not p.is_test
),
wallets as (
  select b.profile_id, b.balance
  from billing.meter_balances b
  join members m on m.id = b.profile_id
  where b.meter_key = $2 and b.period_ref = $1
),
debits as (
  select l.profile_id, l.reason, -l.delta as tokens
  from billing.meter_ledger l
  join members m on m.id = l.profile_id
  where l.meter_key = $2 and l.period_ref = $1 and l.delta < 0
    and exists (select 1 from billing.token_prices p where p.action_key = l.reason)
),
per_profile as (
  select profile_id, sum(tokens)::int as spent
  from debits
  group by profile_id
)
select
  coalesce((
    select r.amount from billing.grant_rules r
    where r.source_kind = 'plan' and r.source_id = 'free' and r.entitlement_key = $2
    limit 1), 0),
  (select count(*) from members),
  (select count(*) from wallets),
  (select count(*) from per_profile),
  (select count(*) from wallets where balance < $3),
  (select count(*) from wallets where balance < $4),
  (select count(*) from wallets where balance <= 0),
  (select coalesce(sum(spent), 0) from per_profile),
  (select coalesce(percentile_disc(0.5) within group (order by spent), 0) from per_profile),
  (select coalesce(percentile_disc(0.9) within group (order by spent), 0) from per_profile),
  (select coalesce(max(spent), 0) from per_profile),
  (select count(*) from per_profile pp where exists (
    select 1 from billing.subscription_events e
    where e.profile_id = pp.profile_id
      and e.plan_id in ('pro', 'starter')
      and e.status in ('trialing', 'active', 'comp')
      and e.created_at >= $5))`

const walletSpendByActionQuery = `
select l.reason, count(*)::int, coalesce(sum(-l.delta), 0)::int, count(distinct l.profile_id)::int
from billing.meter_ledger l
join public.profiles p on p.id = l.profile_id
where l.meter_key = $2 and l.period_ref = $1 and l.delta < 0
  and not p.is_anonymous and not p.is_test
  and exists (select 1 from billing.token_prices tp where tp.action_key = l.reason)
group by l.reason
order by 3 desc, 1`

// walletLevelThreshold mirrors the client's walletLevel.ts: the first balance
// that reads as low (a quarter of the allowance) or critical (a tenth).
func walletLevelThreshold(allowance int, share float64) int {
	if allowance <= 0 {
		return 0
	}
	return int(math.Ceil(float64(allowance) * share))
}

// walletMetrics returns the wallet funnel, cached for analyticsMetricsTTL and
// scoped to the token period so the first read of a new month is never answered
// with the last one's numbers. Both queries scan the meter ledger, and the
// dashboard that calls this polls it. A failed read is not cached.
func (h *Handler) walletMetrics(ctx context.Context) (*walletMetrics, error) {
	period := entitlement.TokenPeriodRef(time.Now().UTC())
	cached, err := walletMetricsCache.get(period, analyticsMetricsTTL, func() (walletMetrics, error) {
		loadCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 15*time.Second)
		defer cancel()
		fresh, err := h.queryWalletMetrics(loadCtx)
		if err != nil {
			return walletMetrics{}, err
		}
		return *fresh, nil
	})
	if err != nil {
		return nil, err
	}
	// The rows are shared with the cache, so hand out a copy.
	cached.ByAction = slices.Clone(cached.ByAction)
	return &cached, nil
}

func (h *Handler) queryWalletMetrics(ctx context.Context) (*walletMetrics, error) {
	if h.db == nil {
		return nil, fmt.Errorf("database unavailable")
	}
	now := time.Now().UTC()
	out := walletMetrics{
		PeriodRef: entitlement.TokenPeriodRef(now),
		ByAction:  []walletSpendByAction{},
	}
	periodStart := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)

	// The allowance decides the thresholds, and it comes from the same query
	// that counts against them, so read it first.
	var allowance int
	if err := h.db.Pool().QueryRow(ctx, `
select coalesce((
  select r.amount from billing.grant_rules r
  where r.source_kind = 'plan' and r.source_id = 'free' and r.entitlement_key = $1
  limit 1), 0)`, entitlementkit.MeterLearnTokens).Scan(&allowance); err != nil {
		return nil, err
	}
	critical := walletLevelThreshold(allowance, 0.10)
	low := walletLevelThreshold(allowance, 0.25)

	if err := h.db.Pool().QueryRow(ctx, walletMetricsQuery,
		out.PeriodRef, entitlementkit.MeterLearnTokens, critical, low, periodStart,
	).Scan(
		&out.Allowance,
		&out.Members, &out.WalletsClaimed, &out.Spenders,
		&out.Critical, &out.Low, &out.Empty,
		&out.SpentTokens, &out.SpendP50, &out.SpendP90, &out.SpendMax,
		&out.ConvertedSpenders,
	); err != nil {
		return nil, err
	}

	rows, err := h.db.Pool().Query(ctx, walletSpendByActionQuery,
		out.PeriodRef, entitlementkit.MeterLearnTokens)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var row walletSpendByAction
		if err := rows.Scan(&row.ActionKey, &row.Count, &row.Tokens, &row.Profiles); err != nil {
			return nil, err
		}
		out.ByAction = append(out.ByAction, row)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return &out, nil
}
