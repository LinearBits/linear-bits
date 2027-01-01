package entitlement

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// FreeLearningPolicy becomes active with the personalization migration. This
// lets a rolling deployment keep the old access contract until the database
// has the Pro save entitlement and the new plan grants together.
func FreeLearningPolicy(ctx context.Context, engine *Engine) bool {
	active, _ := FreeLearningPolicyState(ctx, engine)
	return active
}

func policyStateErr(ctx context.Context, engine *Engine, flag string) (active, known bool, err error) {
	if engine == nil || engine.Registry == nil {
		return false, false, nil
	}
	snapshot, err := engine.Registry.Snapshot(ctx)
	if err != nil {
		return false, false, err
	}
	if snapshot == nil {
		return false, false, nil
	}
	feature, ok := snapshot.Entitlements[flag]
	return ok && feature.Active, true, nil
}

// FreeLearningPolicyState distinguishes a pre-migration catalog from an
// unavailable catalog so account-linked routes can fail closed on lookup loss.
func FreeLearningPolicyState(ctx context.Context, engine *Engine) (active, known bool) {
	active, known, _ = FreeLearningPolicyStateErr(ctx, engine)
	return active, known
}

// FreeLearningPolicyStateErr is FreeLearningPolicyState with the catalog
// lookup error preserved so callers can distinguish cancellation/deadlines
// from a service outage.
func FreeLearningPolicyStateErr(ctx context.Context, engine *Engine) (active, known bool, err error) {
	return policyStateErr(ctx, engine, entitlementkit.FlagPersonalization)
}

// CodeExecutionPolicyState reports whether sandbox runs are a paid feature.
// The code_execution entitlement row is the switch: deactivating it reopens
// runs to every viewer without a deploy. known=false means the catalog could
// not be read, and callers must fail closed rather than mint free runs.
func CodeExecutionPolicyState(ctx context.Context, engine *Engine) (active, known bool) {
	active, known, _ = CodeExecutionPolicyStateErr(ctx, engine)
	return active, known
}

// CodeExecutionPolicyStateErr is CodeExecutionPolicyState with the catalog
// lookup error preserved so callers can distinguish cancellation/deadlines
// from a service outage.
func CodeExecutionPolicyStateErr(ctx context.Context, engine *Engine) (active, known bool, err error) {
	return policyStateErr(ctx, engine, entitlementkit.FlagCodeExecution)
}
