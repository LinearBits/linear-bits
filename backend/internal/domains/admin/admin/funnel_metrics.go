package admin

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

type funnelMetrics struct {
	WindowDays      int            `json:"windowDays"`
	Signups         int            `json:"signups"`
	Activated       int            `json:"activated"`
	HitLimit        int            `json:"hitLimit"`
	CheckoutStarted int            `json:"checkoutStarted"`
	Purchased       int            `json:"purchased"`
	PayingAtStart   int            `json:"payingAtStart"`
	Canceled        int            `json:"canceled"`
	ChurnRate       float64        `json:"churnRate"`
	CancelReasons   map[string]int `json:"cancelReasons"`
}

const funnelWindowDays = 30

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
	if h.h1.Profiles == nil || h.h1.Billing == nil || h.h1.Entitlements == nil {
		return nil, errH1PortsUnavailable
	}
	out := funnelMetrics{WindowDays: funnelWindowDays, CancelReasons: map[string]int{}}
	since := time.Now().UTC().AddDate(0, 0, -funnelWindowDays)
	profiles, err := h.h1.Profiles.ListProfilesForMetrics(ctx)
	if err != nil {
		return nil, err
	}
	var nonTestNonAnonIDs []string
	var signupIDs []string
	var signupTimes []time.Time
	for _, p := range profiles {
		if p.IsAnonymous || p.IsTest {
			continue
		}
		nonTestNonAnonIDs = append(nonTestNonAnonIDs, p.ID)
		if !p.CreatedAt.Before(since) {
			signupIDs = append(signupIDs, p.ID)
			signupTimes = append(signupTimes, p.CreatedAt)
		}
	}
	out.Signups = len(signupIDs)
	if len(signupIDs) > 0 {
		if err := h.db.Pool().QueryRow(ctx, `
select count(*)::int
from unnest($1::uuid[], $2::timestamptz[]) as s(profile_id, created_at)
where exists (
  select 1 from public.learning_activity_days d
  where d.profile_id = s.profile_id
    and d.first_at >= s.created_at
    and d.first_at <= s.created_at + interval '24 hours'
)`, signupIDs, signupTimes).Scan(&out.Activated); err != nil {
			return nil, err
		}
		hitIDs, err := h.h1.Entitlements.HitLimitProfileIDs(ctx, signupIDs, entitlementkit.MeterSandboxRuns, runQuotaReason)
		if err != nil {
			return nil, err
		}
		out.HitLimit = len(hitIDs)
	}
	bs, err := h.h1.Billing.QueryFunnelBillingStats(ctx, signupIDs, signupTimes, nonTestNonAnonIDs, since)
	if err != nil {
		return nil, err
	}
	out.CheckoutStarted = bs.CheckoutStarted
	out.Purchased = bs.Purchased
	out.PayingAtStart = bs.PayingAtStart
	out.Canceled = bs.Canceled
	out.ChurnRate = metricRate(out.Canceled, out.PayingAtStart)
	if bs.CancelReasons != nil {
		out.CancelReasons = bs.CancelReasons
	}
	return &out, nil
}
