package entitlement

import (
	"encoding/json"
	"slices"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// Every flag this service knows must tell the Pro features matrix what it
// opens and who enforces it; a new flag without a row would render as an
// unexplained "other" label next to features that really gate something.
func TestFeatureSurfacesCoverEveryFlag(t *testing.T) {
	modules := map[string]bool{}
	for _, m := range FeatureModules {
		modules[m.ID] = true
	}
	for _, key := range entitlementkit.AllFlags {
		s, ok := featureSurfaces[key]
		if !ok {
			t.Errorf("flag %s has no feature surface", key)
			continue
		}
		if !modules[s.Module] {
			t.Errorf("flag %s names unknown module %q", key, s.Module)
		}
		if s.Surface == "" {
			t.Errorf("flag %s has no surface description", key)
		}
		if !slices.Contains([]string{"api", "app", "api+app", "none"}, s.Enforcement) {
			t.Errorf("flag %s has enforcement %q", key, s.Enforcement)
		}
		if s.OffMeans != "" && s.OffMeans != "open" && s.OffMeans != "closed" {
			t.Errorf("flag %s has off_means %q", key, s.OffMeans)
		}
		for _, meter := range s.Meters {
			if !slices.Contains(entitlementkit.AllMeters, meter) {
				t.Errorf("flag %s links unknown meter %s", key, meter)
			}
		}
	}
	for key := range featureSurfaces {
		if !slices.Contains(entitlementkit.AllFlags, key) && key != "problem_videos" {
			t.Errorf("feature surface %s is not a known flag", key)
		}
	}
}

// The policy rows must not be switchable from the matrix: personalization is
// the free-learning policy, learn is the product, and premium_content is the
// wall Content access marks problems Pro with.
func TestFeatureSurfacesLockPolicyRows(t *testing.T) {
	for _, key := range []string{entitlementkit.FlagPersonalization, entitlementkit.FlagLearn, entitlementkit.FlagPremiumContent} {
		if FeatureSurfaceFor(key, "").ActiveLocked == "" {
			t.Errorf("%s can be switched off from the matrix", key)
		}
	}
	if !FeatureSurfaceFor(entitlementkit.FlagLearn, "").Core {
		t.Error("learn is not core")
	}
	if got := FeatureSurfaceFor("operator_made_flag", "tools"); got.Module != "other" || got.Enforcement != "none" {
		t.Errorf("unknown flag surface = %+v", got)
	}
}

func TestCatalogPlansCarryMeterAllowances(t *testing.T) {
	five, zero := 5, 0
	e := NewMemoryEngineWithPlans([]Plan{{ID: "free", Name: "Free", Active: true}, {ID: "pro", Name: "Pro", Active: true}})
	e.Registry.mu.Lock()
	e.Registry.cache.Entitlements = map[string]EntitlementDef{
		entitlementkit.MeterSandboxRuns:      {Key: entitlementkit.MeterSandboxRuns, Kind: "meter", ResetPeriod: "day", Active: true},
		entitlementkit.MeterDebugTraces:      {Key: entitlementkit.MeterDebugTraces, Kind: "meter", ResetPeriod: "week", Active: true},
		entitlementkit.MeterBookingLinks:     {Key: entitlementkit.MeterBookingLinks, Kind: "meter", ResetPeriod: "never", Active: false},
		entitlementkit.FlagCodeExecution:     {Key: entitlementkit.FlagCodeExecution, Kind: "flag", Active: true},
		entitlementkit.MeterTimedAssessments: {Key: entitlementkit.MeterTimedAssessments, Kind: "meter", ResetPeriod: "week", Active: true},
	}
	e.Registry.cache.GrantRules = []GrantRule{
		{SourceKind: RuleSourcePlan, SourceID: "free", EntitlementKey: entitlementkit.MeterSandboxRuns, Amount: &five},
		{SourceKind: RuleSourcePlan, SourceID: "free", EntitlementKey: entitlementkit.MeterDebugTraces, Amount: &zero},
		{SourceKind: RuleSourcePlan, SourceID: "free", EntitlementKey: entitlementkit.MeterBookingLinks, Amount: &five},
		{SourceKind: RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.MeterSandboxRuns},
		{SourceKind: RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagCodeExecution},
		{SourceKind: RuleSourceOffer, SourceID: "topup", EntitlementKey: entitlementkit.MeterTimedAssessments, Amount: &five},
		{SourceKind: RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.MeterTimedAssessments, ContentRefType: "course", ContentRefID: "c1", Amount: &five},
	}
	e.Registry.mu.Unlock()

	cat, err := e.Registry.Catalog(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	byID := map[string]Plan{}
	for _, p := range cat.Plans {
		byID[p.ID] = p
	}
	free, pro := byID["free"].Allowances, byID["pro"].Allowances
	if got := free[entitlementkit.MeterSandboxRuns]; got != (PlanAllowance{Limit: 5, Period: "day"}) {
		t.Errorf("free sandbox_runs = %+v", got)
	}
	if got := free[entitlementkit.MeterDebugTraces]; got != (PlanAllowance{Limit: 0, Period: "week"}) {
		t.Errorf("free debug_traces = %+v (a 0 allowance must still be published)", got)
	}
	if _, ok := free[entitlementkit.MeterBookingLinks]; ok {
		t.Error("an inactive meter is published as an allowance")
	}
	if got := pro[entitlementkit.MeterSandboxRuns]; got != (PlanAllowance{Limit: entitlementkit.Unlimited, Period: "day"}) {
		t.Errorf("pro sandbox_runs = %+v, want unlimited", got)
	}
	if _, ok := pro[entitlementkit.FlagCodeExecution]; ok {
		t.Error("a flag is published as an allowance")
	}
	if _, ok := pro[entitlementkit.MeterTimedAssessments]; ok {
		t.Error("a content-scoped rule is published as a plan allowance")
	}
}

func TestCatalogPlanWithoutMeterRulesPublishesEmptyAllowances(t *testing.T) {
	e := NewMemoryEngineWithPlans([]Plan{{ID: "free", Name: "Free", Active: true}})
	cat, err := e.Registry.Catalog(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	raw, err := json.Marshal(cat.Plans[0])
	if err != nil {
		t.Fatal(err)
	}
	var row struct {
		Allowances map[string]PlanAllowance `json:"allowances"`
	}
	if err := json.Unmarshal(raw, &row); err != nil {
		t.Fatal(err)
	}
	if row.Allowances == nil || len(row.Allowances) != 0 {
		t.Errorf("plan without meter rules must publish allowances: {}, got %s", raw)
	}
}

// Starter is a legacy plan that is not sold: when Pro and Starter both carry a
// feature, upsells must name Pro.
func TestMinPlanForPrefersProOverLegacyStarter(t *testing.T) {
	e := NewMemoryEngine(nil, []GrantRule{
		{SourceKind: RuleSourcePlan, SourceID: "starter", EntitlementKey: entitlementkit.FlagCodeExecution},
		{SourceKind: RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagCodeExecution},
		{SourceKind: RuleSourcePlan, SourceID: "starter", EntitlementKey: "starter_only"},
	}, map[string]EntitlementDef{
		entitlementkit.FlagCodeExecution: {Key: entitlementkit.FlagCodeExecution, Kind: "flag", Active: true},
		"starter_only":                   {Key: "starter_only", Kind: "flag", Active: true},
	})
	if got := MinPlanFor(e, entitlementkit.FlagCodeExecution); got != "pro" {
		t.Errorf("MinPlanFor(code_execution) = %q, want pro", got)
	}
	if got := MinPlanFor(e, "starter_only"); got != "starter" {
		t.Errorf("MinPlanFor(starter_only) = %q, want starter", got)
	}
}
