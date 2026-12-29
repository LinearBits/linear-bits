package entitlementkit

import (
	"context"

	"github.com/LinearBits/linear-bits/shared/planaccess"
)

// ReasonUsageLimitReached is the machine reason on every 402 a period
// allowance answers, so one client handler can paint every limit's prompt.
const ReasonUsageLimitReached = "usage_limit_reached"

// UpgradePlanner names the cheapest sold plan whose allowance for meterKey
// beats current, or "" when none does. The commerce entitlement engine
// implements it.
type UpgradePlanner interface {
	UpgradePlanFor(ctx context.Context, meterKey string, current int) string
}

// LimitReachedBody is the 402 body for a spent allowance: which limit, how big
// it is, and when it refills, plus the plan that lifts it. A nil planner names
// Pro, the answer when the catalog cannot say.
func LimitReachedBody(ctx context.Context, e UpgradePlanner, a Allowance, feature string) map[string]any {
	body := map[string]any{
		"error":     "usage limit reached",
		"reason":    ReasonUsageLimitReached,
		"key":       a.Key,
		"limit":     a.Limit,
		"remaining": 0,
		"period":    a.Period,
	}
	plan := planaccess.PlanPro
	if e != nil {
		plan = e.UpgradePlanFor(ctx, a.Key, a.Limit)
	}
	if plan != "" {
		body["min_plan"] = plan
	}
	if feature != "" {
		body["feature"] = feature
	}
	if a.ResetsAt != nil {
		body["resets_at"] = *a.ResetsAt
	}
	return body
}
