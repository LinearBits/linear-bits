package learning

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// entitlementEngine is the narrow contract learning needs from the commerce
// entitlement engine. Satisfied by *entitlement.Engine in internal/app.
type entitlementEngine interface {
	entitlementkit.Resolver
	ResolveProfile(ctx context.Context, p *identitykit.Profile) (*entitlementkit.Resolved, error)
	HasRegistry() bool
	Entitlement(ctx context.Context, key string) (entitlementkit.EntitlementDef, bool)
	PaywallFor(ctx context.Context, refType, refID string) (entitlementkit.Paywall, bool)
	TokenPrices(ctx context.Context) []entitlementkit.TokenPrice
	TokenPriceForE(ctx context.Context, actionKey string) (entitlementkit.TokenPrice, bool, error)
	TokenStateFor(ctx context.Context, opts entitlementkit.ResolveOptions) (entitlementkit.TokenState, error)
	TokenUsageFor(ctx context.Context, profileID, periodRef string) (entitlementkit.TokenUsage, error)
	ListTokenUnlocks(ctx context.Context, profileID string) ([]entitlementkit.TokenUnlock, error)
	SpendForUnlock(ctx context.Context, opts entitlementkit.ResolveOptions, actionKey, targetID string, expectedCost ...int) (entitlementkit.TokenSpendResult, error)
	SpendForAction(ctx context.Context, opts entitlementkit.ResolveOptions, actionKey, usageRef string) (entitlementkit.TokenSpendResult, error)
	AllowanceFor(ctx context.Context, opts entitlementkit.ResolveOptions, meterKey string, now time.Time) (entitlementkit.Allowance, bool, error)
	AllowanceOffered(ctx context.Context, opts entitlementkit.ResolveOptions, meterKey string) (bool, error)
	SpendAllowance(ctx context.Context, opts entitlementkit.ResolveOptions, meterKey string, amount int, reason, spendRef string, now time.Time) (entitlementkit.Allowance, bool, bool, error)
	MeterAllowancePeriod(ctx context.Context, key string) string
	MeterChargedAt(ctx context.Context, profileID, meterKey, reason, refID string) (time.Time, bool, error)
	MeteredWindow(ctx context.Context, key string, now time.Time) (period string, resetsAt time.Time)
	MeteredBalance(ctx context.Context, ownerID, key string, limit int, now time.Time) (int, error)
	MeteredSpend(ctx context.Context, ownerID, key string, limit int, reason, ref string, now time.Time) (entitlementkit.SpendResult, error)
	MeteredSpendWithReceipt(ctx context.Context, ownerID, key string, limit int, reason, ref string, now time.Time) (entitlementkit.SpendReceipt, error)
	Refund(ctx context.Context, profileID, meterKey string, amount int, reason, refID string) (int, error)
	FreeLearningPolicyState(ctx context.Context) (active, known bool)
	CodeExecutionPolicyState(ctx context.Context) (active, known bool)
	MinPlanFor(entitlementKey string) string
	UpgradePlanFor(meterKey string, current int) string
}

func freeLearningPolicy(ctx context.Context, e entitlementEngine) bool {
	if e == nil {
		return false
	}
	active, _ := e.FreeLearningPolicyState(ctx)
	return active
}

func codeExecutionPolicyState(ctx context.Context, e entitlementEngine) (active, known bool) {
	if e == nil {
		return false, false
	}
	return e.CodeExecutionPolicyState(ctx)
}

func minPlanFor(e entitlementEngine, key string) string {
	if e == nil {
		return "pro"
	}
	return e.MinPlanFor(key)
}
