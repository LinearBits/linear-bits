package app

import (
	"context"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

type jobsEntitlementAdapter struct {
	engine *entitlement.Engine
}

func newJobsEntitlementAdapter(engine *entitlement.Engine) jobcontract.EntitlementEngine {
	if engine == nil {
		return nil
	}
	return jobsEntitlementAdapter{engine: engine}
}

func entOptsFromContract(opts jobcontract.ResolveOptions) entitlementkit.ResolveOptions {
	return entitlementkit.ResolveOptions{
		ProfileID:          opts.ProfileID,
		PlanID:             opts.PlanID,
		SubscriptionStatus: opts.SubscriptionStatus,
		CurrentPeriodEnd:   opts.CurrentPeriodEnd,
		IsAdmin:            opts.IsAdmin,
	}
}

func allowanceToContract(a entitlementkit.Allowance) jobcontract.Allowance {
	return jobcontract.Allowance{
		Key:       a.Key,
		Unlimited: a.Unlimited,
		Limit:     a.Limit,
		Remaining: a.Remaining,
		Period:    a.Period,
		ResetsAt:  a.ResetsAt,
		ChargedAt: a.ChargedAt,
		Replayed:  a.Replayed,
	}
}

func allowanceFromContract(a jobcontract.Allowance) entitlementkit.Allowance {
	return entitlementkit.Allowance{
		Key:       a.Key,
		Unlimited: a.Unlimited,
		Limit:     a.Limit,
		Remaining: a.Remaining,
		Period:    a.Period,
		ResetsAt:  a.ResetsAt,
		ChargedAt: a.ChargedAt,
		Replayed:  a.Replayed,
	}
}

func allowanceFromContractPtr(a *jobcontract.Allowance) *entitlementkit.Allowance {
	if a == nil {
		return nil
	}
	out := allowanceFromContract(*a)
	return &out
}

func (a jobsEntitlementAdapter) Require(ctx context.Context, opts jobcontract.ResolveOptions, flag string) (int, string) {
	return entitlement.Require(ctx, a.engine, entOptsFromContract(opts), flag)
}

func (a jobsEntitlementAdapter) MeterLimit(ctx context.Context, opts jobcontract.ResolveOptions, meterKey string) int {
	return a.engine.MeterLimit(ctx, entOptsFromContract(opts), meterKey)
}

func (a jobsEntitlementAdapter) MonthlyApplyCredits(ctx context.Context, opts jobcontract.ResolveOptions) int {
	return entitlement.MonthlyApplyCredits(ctx, a.engine, entOptsFromContract(opts))
}

func (a jobsEntitlementAdapter) GrantedByAnyPlan(ctx context.Context, flag string) bool {
	if a.engine == nil || a.engine.Registry == nil {
		return false
	}
	for _, planID := range []string{"free", "starter", "pro"} {
		for _, rule := range a.engine.Registry.RulesFor(ctx, entitlement.RuleSourcePlan, planID) {
			if rule.EntitlementKey == flag && rule.ContentRefType == "" && rule.ContentRefID == "" {
				return true
			}
		}
	}
	return false
}

func (a jobsEntitlementAdapter) AllowanceFor(ctx context.Context, opts jobcontract.ResolveOptions, meterKey string, now time.Time) (jobcontract.Allowance, bool, error) {
	al, known, err := a.engine.AllowanceFor(ctx, entOptsFromContract(opts), meterKey, now)
	if errors.Is(err, entitlement.ErrAllowanceUnavailable) {
		err = jobcontract.ErrAllowanceUnavailable
	}
	return allowanceToContract(al), known, err
}

func (a jobsEntitlementAdapter) SpendAllowance(ctx context.Context, opts jobcontract.ResolveOptions, meterKey string, amount int, reason, spendRef string, now time.Time) (jobcontract.Allowance, bool, bool, error) {
	al, allowed, known, err := a.engine.SpendAllowance(ctx, entOptsFromContract(opts), meterKey, amount, reason, spendRef, now)
	if errors.Is(err, entitlement.ErrAllowanceUnavailable) {
		err = jobcontract.ErrAllowanceUnavailable
	}
	return allowanceToContract(al), allowed, known, err
}

func (a jobsEntitlementAdapter) Refund(ctx context.Context, profileID, meterKey string, amount int, reason, refID string) (int, error) {
	return a.engine.Refund(ctx, profileID, meterKey, amount, reason, refID)
}

// LimitReachedBody satisfies jobcontract.EntitlementEngine, whose seam is
// shared with the jobs repository and carries no context. The internal API
// calls LimitReachedBodyContext instead, so the request's context reaches the
// catalog lookup.
func (a jobsEntitlementAdapter) LimitReachedBody(al jobcontract.Allowance, feature string) map[string]any {
	return a.LimitReachedBodyContext(context.Background(), al, feature)
}

// LimitReachedBodyContext is LimitReachedBody for a caller that has a context.
func (a jobsEntitlementAdapter) LimitReachedBodyContext(ctx context.Context, al jobcontract.Allowance, feature string) map[string]any {
	return entitlementkit.LimitReachedBody(ctx, a.engine, allowanceFromContract(al), feature)
}
