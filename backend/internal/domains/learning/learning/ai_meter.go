package learning

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// defaultAIDailyLimit is the free-tier allowance used when no entitlement engine
// is wired at all. It is deliberately not used as an error or missing-rule
// fallback: see aiLimitForRequest.
const defaultAIDailyLimit = 20

// ErrAIQuotaUnavailable means the entitlement engine could not tell us this
// learner's AI allowance. Handlers turn it into a 503 rather than guessing a
// limit, so an entitlement outage cannot hand out free-tier quota to everyone.
var ErrAIQuotaUnavailable = errors.New("ai quota unavailable")

// grantAIDailyAllowance tops the ai_requests meter up to limit for now's
// period — the meter's reset_period, which the admin Usage limits matrix edits
// (day unless an operator chose otherwise; day refs are byte-identical to the
// historical "day:2006-01-02:<limit>" claims). Only a raise tops up: a limit at or below one
// already claimed this period (a same-period downgrade after spending the
// larger allowance) would otherwise claim its own ref and mint the smaller
// allowance on top. A legacy prefix-only claim, at an unknown limit, holds for
// the rest of its period. Same rule as billing's grantBillingCycleMeter.
func grantAIDailyAllowance(ctx context.Context, e *entitlement.Engine, ownerID string, limit int, now time.Time) error {
	ref, _ := entitlement.AllowancePeriodRef(aiAllowancePeriod(ctx, e), now)
	return e.ClaimAllowance(ctx, ownerID, entitlementkit.MeterAIRequests, ref, limit)
}

// aiAllowancePeriod is the ai_requests meter's configured period; day when
// the catalog cannot say, as the meter always ran.
func aiAllowancePeriod(ctx context.Context, e *entitlement.Engine) string {
	if e == nil || e.Registry == nil {
		return "day"
	}
	def, ok := e.Registry.Entitlement(ctx, entitlementkit.MeterAIRequests)
	if !ok || def.ResetPeriod == "" {
		return "day"
	}
	return entitlement.NormalizeAllowancePeriod(def.ResetPeriod)
}

// SetEntitlementEngine wires AI daily quota to the ai_requests meter.
func (h *Handler) SetEntitlementEngine(e *entitlement.Engine) {
	h.engine = e
	// The daily sandbox-run allowance rides the same engine (run_quota.go).
	if e == nil {
		h.runQuota = nil
	} else {
		h.runQuota = engineRunQuotaMeter{e: e}
	}
	if h.aiGateway == nil {
		return
	}
	if e == nil {
		h.aiGateway.SetLimitResolver(nil)
		h.aiGateway.SetMeterSpender(nil)
		h.aiGateway.SetMeterRefunder(nil)
		h.aiGateway.SetMeterRemaining(nil)
		return
	}
	grantForToday := func(ctx context.Context, ownerID string, limit int) error {
		if err := grantAIDailyAllowance(ctx, e, ownerID, limit, time.Now()); err != nil {
			return fmt.Errorf("%w: %w", ErrAIQuotaUnavailable, err)
		}
		return nil
	}
	h.aiGateway.SetLimitResolver(func(ctx context.Context, req LearningAIRequest) (int, error) {
		return h.aiLimitForRequest(ctx, req)
	})
	h.aiGateway.SetMeterRemaining(func(ctx context.Context, req LearningAIRequest) (int, error) {
		limit, err := h.aiLimitForRequest(ctx, req)
		if err != nil {
			return 0, err
		}
		if limit == entitlementkit.Unlimited {
			return 999999, nil
		}
		if limit <= 0 {
			return 0, nil
		}
		if err := grantForToday(ctx, req.OwnerID, limit); err != nil {
			return 0, err
		}
		remaining, err := e.Balance(ctx, req.OwnerID, entitlementkit.MeterAIRequests, 0)
		if err != nil {
			return 0, fmt.Errorf("%w: %w", ErrAIQuotaUnavailable, err)
		}
		return remaining, nil
	})
	h.aiGateway.SetMeterSpender(func(ctx context.Context, ownerID, meterRef string, limit int) (remaining int, ok bool, err error) {
		if limit == entitlementkit.Unlimited {
			return 999999, true, nil
		}
		if limit <= 0 {
			return 0, false, nil
		}
		// A dropped error here reads as "no grant for today", which Spend then
		// reports as a spent-out meter: a database blip became a bogus "daily AI
		// quota exceeded" for every learner.
		if err := grantForToday(ctx, ownerID, limit); err != nil {
			return 0, false, err
		}
		res, err := e.Spend(ctx, ownerID, entitlementkit.MeterAIRequests, 1, "learning_ai", meterRef)
		if err != nil {
			return 0, false, fmt.Errorf("%w: %w", ErrAIQuotaUnavailable, err)
		}
		if !res.OK {
			return res.Balance, false, nil
		}
		return res.Balance, true, nil
	})
	h.aiGateway.SetMeterRefunder(func(ctx context.Context, ownerID, meterRef string) error {
		_, err := e.Refund(ctx, ownerID, entitlementkit.MeterAIRequests, 1, "learning_ai_refund", meterRef)
		if err != nil {
			return fmt.Errorf("%w: %w", ErrAIQuotaUnavailable, err)
		}
		return nil
	})
}

func (h *Handler) aiLimitForRequest(ctx context.Context, req LearningAIRequest) (int, error) {
	if req.DailyLimitSet {
		return req.DailyLimit, nil
	}
	if h.engine == nil {
		return defaultAIDailyLimit, nil
	}
	opts := entitlementkit.ResolveOptions{
		ProfileID:          req.OwnerID,
		PlanID:             req.PlanID,
		SubscriptionStatus: req.SubscriptionStatus,
		CurrentPeriodEnd:   req.CurrentPeriodEnd,
		IsAdmin:            req.IsAdmin,
	}
	if opts.PlanID == "" {
		opts.PlanID = "free"
	}
	if opts.SubscriptionStatus == "" {
		opts.SubscriptionStatus = "none"
	}
	resolved, err := h.engine.Resolve(ctx, opts)
	if err != nil {
		return 0, fmt.Errorf("%w: %w", ErrAIQuotaUnavailable, err)
	}
	if resolved == nil {
		return 0, ErrAIQuotaUnavailable
	}
	if lim, ok := resolved.Limits[entitlementkit.MeterAIRequests]; ok {
		return lim, nil
	}
	// No ai_requests rule is no allowance (docs/BILLING-ENGINE.md). Falling
	// back to defaultAIDailyLimit here gave every account on a plan whose rule
	// an operator removed 20 paid LLM calls a day.
	return 0, nil
}

// resolveAIDailyLimit resolves the learner's AI allowance once in the HTTP
// handler and stamps it onto the gateway request so reserve/remaining never
// fall back to a free-tier guess from a missing side cache. When no entitlement
// engine is wired, leave DailyLimitSet unset so the gateway keeps its configured
// dailyLimit (tests and AI-less deployments).
func (h *Handler) resolveAIDailyLimit(ctx context.Context, req *LearningAIRequest) error {
	if h.engine == nil {
		return nil
	}
	limit, err := h.aiLimitForRequest(ctx, *req)
	if err != nil {
		return err
	}
	req.DailyLimit = limit
	req.DailyLimitSet = true
	return nil
}
