package entitlement

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

type UsageLimitSurface = entitlementkit.UsageLimitSurface

func UsageLimitSurfaceFor(meterKey string) UsageLimitSurface {
	return entitlementkit.UsageLimitSurfaceFor(meterKey)
}

// UpgradePlanFor is the cheapest sold plan whose allowance for meterKey beats
// current — the plan a "limit reached" prompt should name. Starter is not sold,
// so it is never offered; Pro is the answer when the catalog cannot say, and ""
// when it can and no sold plan lifts the limit (a Pro member at Pro's cap must
// not be told to upgrade to Pro; the client shows the refill time instead).
func (e *Engine) UpgradePlanFor(ctx context.Context, meterKey string, current int) string {
	if e == nil || e.Registry == nil {
		return planPro
	}
	snap, _ := e.Registry.Snapshot(ctx)
	if snap == nil {
		return planPro
	}
	for _, pid := range []string{planPro} {
		for _, rule := range snap.GrantRules {
			if rule.SourceKind != RuleSourcePlan || rule.SourceID != pid ||
				rule.EntitlementKey != meterKey || rule.ContentRefType != "" || rule.ContentRefID != "" {
				continue
			}
			if rule.Amount == nil || *rule.Amount == entitlementkit.Unlimited || *rule.Amount > current {
				return pid
			}
		}
	}
	return ""
}
