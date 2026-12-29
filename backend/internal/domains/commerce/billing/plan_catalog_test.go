package billing

import (
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

func TestFallbackCatalogIncludesRegisteredProductFeatures(t *testing.T) {
	entitlementkit.RegisterPlanFeatures(PlanPro, []string{"product_feature"})
	if !defaultCatalogHas(PlanPro, "active", "product_feature") || defaultCatalogHas(PlanFree, "none", "product_feature") {
		t.Fatal("product features must be scoped to the registered plan")
	}
}
