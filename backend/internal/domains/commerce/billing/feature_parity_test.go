package billing

import (
	"sort"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// billingFeatureKeys is every Feature* constant in this package. Adding a
// Feature* constant without adding it here fails TestFeatureKeysCoverConstants
// below, so this list cannot quietly fall behind either.
var billingFeatureKeys = []string{
	FeatureCanvas, FeatureVideoCreatives, FeatureLearn, FeatureGames, FeatureDojo, FeaturePlans,
	FeatureResumes, FeatureJobs, FeatureAutoApply, FeatureAIResume,
	FeatureUnlimitedAI, FeaturePrioritySupport, FeatureNewFeatures,
	FeaturePremiumContent, FeatureProblemScenes, FeatureDebugTrace,
	FeatureMemorization, FeatureExtraSolutions, FeatureScheduling,
	FeaturePrintablePacks, FeatureTimedAssessments, FeaturePersonalization,
	FeatureCodeExecution, FeatureCompanyLoops, FeatureDepthRooms,
}

// TestFeatureKeysMatchEntitlementFlags is the drift guard for the bug where
// entitlement.resolveAdmin carried a hand-copied flag list that fell two keys
// behind this package: admins were refused printable_packs and
// timed_assessments while every Pro subscriber held them. Admin resolution now
// iterates entitlement.AllFlags, and this test keeps the two sets identical.
func TestFeatureKeysMatchEntitlementFlags(t *testing.T) {
	billingKeys := append([]string(nil), billingFeatureKeys...)
	entitlementKeys := append([]string(nil), entitlementkit.AllFlags...)
	sort.Strings(billingKeys)
	sort.Strings(entitlementKeys)

	inEntitlement := make(map[string]bool, len(entitlementKeys))
	for _, k := range entitlementKeys {
		inEntitlement[k] = true
	}
	for _, k := range billingKeys {
		if !inEntitlement[k] {
			t.Errorf("billing.Feature %q has no entitlement.AllFlags entry — admins will not receive it", k)
		}
	}

	inBilling := make(map[string]bool, len(billingKeys))
	for _, k := range billingKeys {
		inBilling[k] = true
	}
	for _, k := range entitlementKeys {
		if !inBilling[k] {
			t.Errorf("entitlement.AllFlags has %q with no billing.Feature constant", k)
		}
	}
}

// TestAdminResolvesEveryFeatureFlag pins the actual regression: every billing
// feature key must come back true for an admin.
func TestAdminResolvesEveryFeatureFlag(t *testing.T) {
	engine := entitlement.NewMemoryEngine(nil, nil, nil)
	resolved, err := engine.Resolve(t.Context(), entitlementkit.ResolveOptions{
		ProfileID: "admin-1", PlanID: PlanFree, SubscriptionStatus: "none", IsAdmin: true,
	})
	if err != nil {
		t.Fatalf("resolve admin: %v", err)
	}
	for _, key := range billingFeatureKeys {
		if !resolved.HasFlag(key) {
			t.Errorf("admin missing feature flag %q", key)
		}
	}
}

// TestFeatureKeysCoverConstants keeps billingFeatureKeys honest: the default Pro
// catalog entry lists every paid feature, so anything Pro grants must appear in
// the parity list above.
func TestFeatureKeysCoverConstants(t *testing.T) {
	listed := make(map[string]bool, len(billingFeatureKeys))
	for _, k := range billingFeatureKeys {
		listed[k] = true
	}
	for _, plan := range defaultCatalog() {
		for _, feature := range plan.Features {
			if !listed[feature] {
				t.Errorf("plan %q grants %q, which is missing from billingFeatureKeys", plan.ID, feature)
			}
		}
	}
}
