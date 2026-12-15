package entitlement

import (
	"context"
	"errors"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

func TestSpendForUnlockConfirmedPriceUnlimitedAndDisabledActions(t *testing.T) {
	engine := NewMemoryEngineWithTokenPrices([]GrantRule{
		{SourceKind: RuleSourcePlan, SourceID: planPro, EntitlementKey: entitlementkit.MeterLearnTokens},
	}, map[string]EntitlementDef{entitlementkit.MeterLearnTokens: {Key: entitlementkit.MeterLearnTokens, Kind: "meter", Unit: "token"}}, []TokenPrice{
		{ActionKey: entitlementkit.TokenActionProblemUnlock, TargetKind: entitlementkit.TokenTargetProblem, Cost: 3},
	})
	opts := entitlementkit.ResolveOptions{ProfileID: "pro-learner", PlanID: planPro, SubscriptionStatus: "active"}
	for _, tc := range []struct {
		name    string
		action  string
		quote   []int
		wantErr error
	}{
		{name: "effective zero", action: entitlementkit.TokenActionProblemUnlock, quote: []int{0}},
		{name: "legacy absent", action: entitlementkit.TokenActionProblemUnlock},
		{name: "stale nonzero", action: entitlementkit.TokenActionProblemUnlock, quote: []int{3}, wantErr: ErrTokenPriceChanged},
		{name: "negative invalid", action: entitlementkit.TokenActionProblemUnlock, quote: []int{-1}, wantErr: ErrTokenExpectedCostInvalid},
		{name: "multiple invalid", action: entitlementkit.TokenActionProblemUnlock, quote: []int{0, 0}, wantErr: ErrTokenExpectedCostInvalid},
		{name: "disabled action", action: entitlementkit.TokenActionDojoSession, quote: []int{0}, wantErr: ErrTokenActionUnknown},
	} {
		t.Run(tc.name, func(t *testing.T) {
			result, err := engine.SpendForUnlock(context.Background(), opts, tc.action, "two-sum", tc.quote...)
			if !errors.Is(err, tc.wantErr) {
				t.Fatalf("error=%v want=%v", err, tc.wantErr)
			}
			if err == nil && (!result.Unlimited || result.Balance != entitlementkit.Unlimited || result.Cost != 3) {
				t.Fatalf("legacy result semantics changed: %+v", result)
			}
			if errors.Is(err, ErrTokenPriceChanged) && result.Cost != 0 {
				t.Fatalf("effective unlimited quote must be zero: %+v", result)
			}
		})
	}
}
