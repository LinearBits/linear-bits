package admin

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"golang.org/x/sync/singleflight"

	"github.com/LinearBits/linear-bits/internal/platform/opsalert"
)

type opsSnapshot struct {
	Revenue     opsRevenue     `json:"revenue"`
	Refunds     opsRefunds     `json:"refunds"`
	Support     opsSupport     `json:"support"`
	Reliability opsReliability `json:"reliability"`
}

type opsRevenue struct {
	MRRCents            int64    `json:"mrrCents"`
	MRRUnpriced         int      `json:"mrrUnpriced"`
	PayingActive        int      `json:"payingActive"`
	Trialing            int      `json:"trialing"`
	Comped              int      `json:"comped"`
	PastDue             int      `json:"pastDue"`
	Canceled30d         int      `json:"canceled30d"`
	TrialEndingIn3d     int      `json:"trialEndingIn3d"`
	TrialsSettled       int      `json:"trialsSettled"`
	TrialsConverted     int      `json:"trialsConverted"`
	TrialConversionRate *float64 `json:"trialConversionRate"`
}

type opsRefunds struct {
	Available      bool  `json:"available"`
	Count30d       int   `json:"count30d"`
	AmountCents30d int64 `json:"amountCents30d"`
	CountAll       int   `json:"countAll"`
	AmountCentsAll int64 `json:"amountCentsAll"`
	NonUSDCount30d int   `json:"nonUsdCount30d"`
	NonUSDCountAll int   `json:"nonUsdCountAll"`
}

type opsSupport struct {
	Open              int      `json:"open"`
	AwaitingUs        int      `json:"awaitingUs"`
	NeverAnswered     int      `json:"neverAnswered"`
	OldestWaitingDays *float64 `json:"oldestWaitingDays"`
	MedianFirstReplyH *float64 `json:"medianFirstReplyHours"`
	New24h            int      `json:"new24h"`
	PriorityWaiting   int      `json:"priorityWaiting"`
}

type opsReliability struct {
	ClientErrors24h     int      `json:"clientErrors24h"`
	ClientErrorUsers24h int      `json:"clientErrorUsers24h"`
	WebhookUnprocessed  int      `json:"webhookUnprocessed"`
	WebhookBacklog      int      `json:"webhookBacklog"`
	WebhookLagSeconds   *float64 `json:"webhookLagSeconds"`
}

const opsMetricsTTL = 20 * time.Second

type opsCache struct {
	mu       sync.Mutex
	snapshot opsSnapshot
	at       time.Time
	ok       bool
	loads    singleflight.Group
}

var opsMetricsCache opsCache

var webhookBacklogMinutesInt = int(opsalert.DefaultThresholds().WebhookBacklog.Minutes())

func (h *Handler) collectOpsSnapshotCore(ctx context.Context) (*opsSnapshot, error) {
	if h.h1.Profiles == nil || h.h1.Billing == nil || h.h1.Feedback == nil || h.h1.ClientErrors == nil {
		return nil, errH1PortsUnavailable
	}
	now := time.Now().UTC()
	profiles, err := h.h1.Profiles.ListProfilesForMetrics(ctx)
	if err != nil {
		return nil, err
	}
	prices, err := h.h1.Billing.ListActiveCycleMonthlyCents(ctx)
	if err != nil {
		return nil, err
	}
	var nonTestIDs, testIDs, realIDs []string
	var s opsSnapshot
	for _, p := range profiles {
		if p.IsTest {
			testIDs = append(testIDs, p.ID)
			continue
		}
		nonTestIDs = append(nonTestIDs, p.ID)
		if !p.IsAnonymous {
			realIDs = append(realIDs, p.ID)
		}
		if p.IsAnonymous || p.PlanID == "free" {
			continue
		}
		switch p.SubStatus {
		case "active":
			s.Revenue.PayingActive++
			key := H1CyclePriceKey{PlanID: p.PlanID, Interval: p.BillingInterval, PriceBook: p.BillingPriceBook}
			if cents, ok := prices[key]; ok {
				s.Revenue.MRRCents += int64(cents)
			} else {
				s.Revenue.MRRUnpriced++
			}
		case "trialing":
			s.Revenue.Trialing++
			if p.CurrentPeriodEnd != nil && !p.CurrentPeriodEnd.Before(now) && !p.CurrentPeriodEnd.After(now.AddDate(0, 0, 3)) {
				s.Revenue.TrialEndingIn3d++
			}
		case "comp":
			if p.CurrentPeriodEnd == nil || p.CurrentPeriodEnd.After(now) {
				s.Revenue.Comped++
			}
		case "past_due":
			s.Revenue.PastDue++
		}
	}
	trials, err := h.h1.Billing.QueryOpsTrialStats(ctx, nonTestIDs)
	if err != nil {
		return nil, err
	}
	s.Revenue.Canceled30d = trials.Canceled30d
	s.Revenue.TrialsSettled = trials.TrialsSettled
	s.Revenue.TrialsConverted = trials.TrialsConverted
	if s.Revenue.TrialsSettled > 0 {
		rate := float64(s.Revenue.TrialsConverted) / float64(s.Revenue.TrialsSettled)
		s.Revenue.TrialConversionRate = &rate
	}
	fb, err := h.h1.Feedback.ProductFeedbackStats(ctx, testIDs)
	if err != nil {
		return nil, err
	}
	s.Support = opsSupport{
		Open: fb.OpenCount, AwaitingUs: fb.WaitingOnUs, NeverAnswered: fb.Unanswered,
		OldestWaitingDays: fb.OldestUnansweredDays, MedianFirstReplyH: fb.MedianFirstRespHours,
		New24h: fb.New24h, PriorityWaiting: fb.UrgentWaiting,
	}
	errs24h, errUsers24h, err := h.h1.ClientErrors.RecentErrorCounts(ctx, now.Add(-24*time.Hour), time.Time{}, testIDs, realIDs)
	if err != nil {
		return nil, err
	}
	wm, err := h.h1.Billing.QueryStripeWebhookMetrics(ctx, webhookBacklogMinutesInt)
	if err != nil {
		return nil, err
	}
	s.Reliability = opsReliability{
		ClientErrors24h: errs24h, ClientErrorUsers24h: errUsers24h,
		WebhookUnprocessed: wm.Unprocessed, WebhookBacklog: wm.Backlog, WebhookLagSeconds: wm.LagSeconds,
	}
	return &s, nil
}

func (h *Handler) opsMetrics(ctx context.Context) (*opsSnapshot, error) {
	opsMetricsCache.mu.Lock()
	if opsMetricsCache.ok && time.Since(opsMetricsCache.at) < opsMetricsTTL {
		cached := opsMetricsCache.snapshot
		opsMetricsCache.mu.Unlock()
		return &cached, nil
	}
	opsMetricsCache.mu.Unlock()

	flight := opsMetricsCache.loads.DoChan("ops", func() (snap any, err error) {
		defer func() {
			if p := recover(); p != nil {
				snap, err = nil, fmt.Errorf("ops metrics load panicked: %v", p)
			}
		}()
		loadCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 15*time.Second)
		defer cancel()
		return h.loadOpsMetrics(loadCtx)
	})
	select {
	case <-ctx.Done():
		return nil, ctx.Err()
	case result := <-flight:
		if result.Err != nil {
			if errors.Is(result.Err, context.Canceled) || errors.Is(result.Err, context.DeadlineExceeded) {
				return h.loadOpsMetrics(ctx)
			}
			return nil, result.Err
		}
		s := *result.Val.(*opsSnapshot)
		return &s, nil
	}
}

func (h *Handler) loadOpsMetrics(ctx context.Context) (*opsSnapshot, error) {
	s, err := h.collectOpsSnapshotCore(ctx)
	if err != nil {
		slog.WarnContext(ctx, "admin: ops metrics query failed", "error", err)
		return nil, err
	}

	refundsRead := false
	if h.billing != nil {
		if totals, err := h.billing.RefundSummary(ctx); err != nil {
			slog.WarnContext(ctx, "admin: refund summary failed", "error", err)
		} else {
			refundsRead = true
			s.Refunds = opsRefunds{
				Available: true, Count30d: totals.Count30d, AmountCents30d: totals.AmountCents30d,
				CountAll: totals.CountAll, AmountCentsAll: totals.AmountCentsAll,
				NonUSDCount30d: totals.NonUSDCount30d, NonUSDCountAll: totals.NonUSDCountAll,
			}
		}
	}
	if refundsRead || h.billing == nil {
		opsMetricsCache.mu.Lock()
		opsMetricsCache.snapshot, opsMetricsCache.at, opsMetricsCache.ok = *s, time.Now(), true
		opsMetricsCache.mu.Unlock()
	}
	return s, nil
}

func resetOpsMetricsCache() {
	opsMetricsCache.mu.Lock()
	defer opsMetricsCache.mu.Unlock()
	opsMetricsCache.ok = false
}
