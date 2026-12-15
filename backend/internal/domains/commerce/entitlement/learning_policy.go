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

// FreeLearningPolicyState distinguishes a pre-migration catalog from an
// unavailable catalog so account-linked routes can fail closed on lookup loss.
func FreeLearningPolicyState(ctx context.Context, engine *Engine) (active, known bool) {
	if engine == nil || engine.Registry == nil {
		return false, false
	}
	snapshot, err := engine.Registry.Snapshot(ctx)
	if err != nil || snapshot == nil {
		return false, false
	}
	feature, ok := snapshot.Entitlements[entitlementkit.FlagPersonalization]
	return ok && feature.Active, true
}

// CodeExecutionPolicyState reports whether sandbox runs are a paid feature.
// The code_execution entitlement row is the switch: deactivating it reopens
// runs to every viewer without a deploy. known=false means the catalog could
// not be read, and callers must fail closed rather than mint free runs.
func CodeExecutionPolicyState(ctx context.Context, engine *Engine) (active, known bool) {
	if engine == nil || engine.Registry == nil {
		return false, false
	}
	snapshot, err := engine.Registry.Snapshot(ctx)
	if err != nil || snapshot == nil {
		return false, false
	}
	feature, ok := snapshot.Entitlements[entitlementkit.FlagCodeExecution]
	return ok && feature.Active, true
}
