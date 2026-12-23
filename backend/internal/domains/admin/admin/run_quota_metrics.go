package admin

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// runQuotaMetrics reports daily sandbox-run allowance usage and 7-day conversion.
type runQuotaMetrics struct {
	DayRef      string `json:"dayRef"`
	Limit       int    `json:"limit"`
	Members     int    `json:"members"`
	RanToday    int    `json:"ranToday"`
	RunsToday   int    `json:"runsToday"`
	HitLimit    int    `json:"hitLimit"`
	Ran7d       int    `json:"ran7d"`
	Converted7d int    `json:"converted7d"`
}

const runQuotaReason = "sandbox_run"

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
	if h.h1.Profiles == nil || h.h1.Billing == nil || h.h1.Entitlements == nil {
		return nil, errH1PortsUnavailable
	}
	now := time.Now().UTC()
	dayStart := now.Truncate(24 * time.Hour)
	weekStart := dayStart.AddDate(0, 0, -6)
	out := runQuotaMetrics{DayRef: now.Format("2006-01-02")}

	limit, err := h.h1.Billing.FreePlanRuleAmount(ctx, entitlementkit.MeterSandboxRuns)
	if err != nil {
		return nil, err
	}
	if limit > 0 {
		out.Limit = limit
	}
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
	stats, err := h.h1.Entitlements.QueryRunQuotaStats(ctx, memberIDs, entitlementkit.MeterSandboxRuns, runQuotaReason, dayStart, weekStart)
	if err != nil {
		return nil, err
	}
	out.RanToday = stats.RanToday
	out.RunsToday = stats.RunsToday
	out.HitLimit = stats.HitLimit
	out.Ran7d = len(stats.WeekIDs)
	converted, err := h.h1.Billing.CountConvertedPaidSince(ctx, stats.WeekIDs, weekStart)
	if err != nil {
		return nil, err
	}
	out.Converted7d = converted
	return &out, nil
}
