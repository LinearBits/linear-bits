package entitlement

import (
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// A flag only an offer grants used to answer "free", so the locked hint told a
// Free member that their own plan opened it.
func TestMinPlanForOfferOnlyFlagNamesNoPlan(t *testing.T) {
	e := NewMemoryEngine(nil, []GrantRule{
		{SourceKind: RuleSourcePlan, SourceID: planPro, EntitlementKey: entitlementkit.FlagCodeExecution},
		{SourceKind: RuleSourceOffer, SourceID: "offer_pack", EntitlementKey: "offer_only"},
	}, map[string]EntitlementDef{
		entitlementkit.FlagCodeExecution: {Key: entitlementkit.FlagCodeExecution, Kind: "flag", Active: true},
		"offer_only":                     {Key: "offer_only", Kind: "flag", Active: true},
	})
	if got := MinPlanFor(t.Context(), e, "offer_only"); got != "" {
		t.Fatalf("MinPlanFor(offer_only) = %q, want no plan", got)
	}
	if got := MinPlanFor(t.Context(), e, entitlementkit.FlagCodeExecution); got != planPro {
		t.Fatalf("MinPlanFor(code_execution) = %q, want pro", got)
	}
}

// A Pro member at Pro's own cap was told to upgrade to Pro.
func TestLimitReachedBodyNamesAPlanOnlyWhenOneLiftsTheLimit(t *testing.T) {
	freeRuns, proRuns := 10, 500
	e := NewMemoryEngine(nil, []GrantRule{
		{SourceKind: RuleSourcePlan, SourceID: planFree, EntitlementKey: entitlementkit.MeterSandboxRuns, Amount: &freeRuns},
		{SourceKind: RuleSourcePlan, SourceID: planPro, EntitlementKey: entitlementkit.MeterSandboxRuns, Amount: &proRuns},
	}, map[string]EntitlementDef{
		entitlementkit.MeterSandboxRuns: {Key: entitlementkit.MeterSandboxRuns, Kind: "meter", Active: true},
	})
	free := entitlementkit.LimitReachedBody(t.Context(), e, entitlementkit.Allowance{Key: entitlementkit.MeterSandboxRuns, Limit: 10, Period: "day"}, "")
	if free["min_plan"] != planPro {
		t.Fatalf("free at 10/10: min_plan=%v, want pro", free["min_plan"])
	}
	pro := entitlementkit.LimitReachedBody(t.Context(), e, entitlementkit.Allowance{Key: entitlementkit.MeterSandboxRuns, Limit: proRuns, Period: "day"}, "")
	if plan, ok := pro["min_plan"]; ok {
		t.Fatalf("pro at 500/500: min_plan=%v, want none", plan)
	}
	if got := (*Engine)(nil).UpgradePlanFor(t.Context(), entitlementkit.MeterSandboxRuns, proRuns); got != planPro {
		t.Fatalf("no catalog: %q, want pro", got)
	}
}
