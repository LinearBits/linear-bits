package admin

import (
	"context"
	"math"
	"slices"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

type walletSpendByAction struct {
	ActionKey string `json:"actionKey"`
	Count     int    `json:"count"`
	Tokens    int    `json:"tokens"`
	Profiles  int    `json:"profiles"`
}

type walletMetrics struct {
	PeriodRef         string                `json:"periodRef"`
	Allowance         int                   `json:"allowance"`
	Members           int                   `json:"members"`
	WalletsClaimed    int                   `json:"walletsClaimed"`
	Spenders          int                   `json:"spenders"`
	Low               int                   `json:"low"`
	Critical          int                   `json:"critical"`
	Empty             int                   `json:"empty"`
	SpentTokens       int                   `json:"spentTokens"`
	SpendP50          int                   `json:"spendP50"`
	SpendP90          int                   `json:"spendP90"`
	SpendMax          int                   `json:"spendMax"`
	ConvertedSpenders int                   `json:"convertedSpenders"`
	ByAction          []walletSpendByAction `json:"byAction"`
}

func walletLevelThreshold(allowance int, share float64) int {
	if allowance <= 0 {
		return 0
	}
	return int(math.Ceil(float64(allowance) * share))
}

func (h *Handler) walletMetrics(ctx context.Context) (*walletMetrics, error) {
	period := entitlementkit.TokenPeriodRef(time.Now().UTC())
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
	cached.ByAction = slices.Clone(cached.ByAction)
	return &cached, nil
}

func (h *Handler) queryWalletMetrics(ctx context.Context) (*walletMetrics, error) {
	if h.h1.Profiles == nil || h.h1.Billing == nil || h.h1.Entitlements == nil {
		return nil, errH1PortsUnavailable
	}
	now := time.Now().UTC()
	out := walletMetrics{
		PeriodRef: entitlementkit.TokenPeriodRef(now),
		ByAction:  []walletSpendByAction{},
	}
	periodStart := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)

	allowance, err := h.h1.Billing.FreePlanRuleAmount(ctx, entitlementkit.MeterLearnTokens)
	if err != nil {
		return nil, err
	}
	out.Allowance = allowance
	critical := walletLevelThreshold(allowance, 0.10)
	low := walletLevelThreshold(allowance, 0.25)

	profiles, err := h.h1.Profiles.ListProfilesForMetrics(ctx)
	if err != nil {
		return nil, err
	}
	memberIDs := make([]string, 0, len(profiles))
	for _, p := range profiles {
		if !p.IsAnonymous && !p.IsTest {
			memberIDs = append(memberIDs, p.ID)
		}
	}
	out.Members = len(memberIDs)
	if len(memberIDs) == 0 {
		return &out, nil
	}
	pricedActions, err := h.h1.Billing.ListTokenPriceActionKeys(ctx)
	if err != nil {
		return nil, err
	}
	stats, err := h.h1.Entitlements.QueryWalletPeriodStats(ctx, memberIDs, out.PeriodRef, entitlementkit.MeterLearnTokens, low, critical, pricedActions)
	if err != nil {
		return nil, err
	}
	out.WalletsClaimed = stats.Wallets
	out.Spenders = stats.Spenders
	out.Critical = stats.Critical
	out.Low = stats.Low
	out.Empty = stats.Empty
	out.SpentTokens = stats.SpendTotal
	out.SpendP50 = stats.SpendMedian
	out.SpendP90 = stats.SpendP90
	out.SpendMax = stats.SpendMax
	for _, b := range stats.ByAction {
		out.ByAction = append(out.ByAction, walletSpendByAction{
			ActionKey: b.ActionKey, Count: b.Calls, Tokens: b.Tokens, Profiles: b.Users,
		})
	}
	converted, err := h.h1.Billing.CountConvertedPaidSince(ctx, stats.SpenderIDs, periodStart)
	if err != nil {
		return nil, err
	}
	out.ConvertedSpenders = converted
	return &out, nil
}
