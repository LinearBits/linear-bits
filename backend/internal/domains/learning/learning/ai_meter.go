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
			return h.aiCreditAtZeroLimit(ctx, req)
		}
		meter := e.MeteredAllowance(ctx, entitlementkit.MeterAIRequests, time.Now())
		remaining, err := meter.Balance(ctx, req.OwnerID, limit)
		if err != nil {
			return 0, fmt.Errorf("%w: %w", ErrAIQuotaUnavailable, err)
		}
		return remaining, nil
	})
	h.aiGateway.SetMeterSpender(func(ctx context.Context, ownerID, meterRef string, limit int) (remaining int, ok bool, err error) {
		if limit == entitlementkit.Unlimited {
			return 999999, true, nil
		}
		limit = max(limit, 0)
		meter := e.MeteredAllowance(ctx, entitlementkit.MeterAIRequests, time.Now())
		res, err := meter.Spend(ctx, ownerID, limit, "learning_ai", meterRef)
		if err != nil {
			return 0, false, fmt.Errorf("%w: %w", ErrAIQuotaUnavailable, err)
		}
		return res.Balance, res.OK, nil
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
	resolved, err := h.engine.Resolve(ctx, aiResolveOptions(req))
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

// aiCreditAtZeroLimit is the purchased or admin-granted ai_requests credit an
// account holds on a plan whose own allowance is 0.
func (h *Handler) aiCreditAtZeroLimit(ctx context.Context, req LearningAIRequest) (int, error) {
	if h.engine == nil {
		return 0, nil
	}
	a, _, err := h.engine.AllowanceFor(ctx, aiResolveOptions(req), entitlementkit.MeterAIRequests, time.Now())
	if err != nil {
		return 0, fmt.Errorf("%w: %w", ErrAIQuotaUnavailable, err)
	}
	return a.Remaining, nil
}

func aiResolveOptions(req LearningAIRequest) entitlementkit.ResolveOptions {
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
	return opts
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
