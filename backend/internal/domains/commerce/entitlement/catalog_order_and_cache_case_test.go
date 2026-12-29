package entitlement

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

func TestCatalogListsOffersBySortOrderAndEntitlementsByKey(t *testing.T) {
	ents := map[string]EntitlementDef{}
	for _, k := range []string{"zeta", "alpha", "mu", "beta", "omega", "gamma", "delta", "kappa"} {
		ents[k] = EntitlementDef{Key: k, Kind: "flag", Active: true}
	}
	reg := testRegistry(nil, ents)
	reg.cache.Offers = map[string]Offer{}
	// IDs deliberately sort differently from sort_order.
	for i, id := range []string{"z-pack", "y-pack", "x-pack", "w-pack", "v-pack", "u-pack", "t-pack", "s-pack"} {
		reg.cache.Offers[id] = Offer{ID: id, SortOrder: i + 1, Active: true}
	}
	for run := 0; run < 20; run++ {
		cat, err := reg.Catalog(context.Background())
		if err != nil {
			t.Fatal(err)
		}
		for i := 1; i < len(cat.Offers); i++ {
			if cat.Offers[i-1].SortOrder > cat.Offers[i].SortOrder {
				t.Fatalf("run %d: offers out of sort_order: %s(%d) before %s(%d)", run,
					cat.Offers[i-1].ID, cat.Offers[i-1].SortOrder, cat.Offers[i].ID, cat.Offers[i].SortOrder)
			}
		}
		for i := 1; i < len(cat.Entitlements); i++ {
			if cat.Entitlements[i-1].Key > cat.Entitlements[i].Key {
				t.Fatalf("run %d: entitlements out of key order: %s before %s", run,
					cat.Entitlements[i-1].Key, cat.Entitlements[i].Key)
			}
		}
	}
}

func TestMonthlyApplyCreditsWithoutEngineHonoursThePeriodEnd(t *testing.T) {
	entitlementkit.RegisterMeterDefaults(planFree, map[string]int{entitlementkit.MeterJobApplies: 5})
	entitlementkit.RegisterMeterDefaults(planPro, map[string]int{entitlementkit.MeterJobApplies: 200})
	ctx := context.Background()
	future := time.Now().Add(24 * time.Hour)
	past := time.Now().Add(-24 * time.Hour)
	if got := MonthlyApplyCredits(ctx, nil, entitlementkit.ResolveOptions{PlanID: planPro, SubscriptionStatus: "past_due", CurrentPeriodEnd: &future}); got != 200 {
		t.Fatalf("past_due Pro inside its grace period = %d, want 200", got)
	}
	if got := MonthlyApplyCredits(ctx, nil, entitlementkit.ResolveOptions{PlanID: planPro, SubscriptionStatus: "comp", CurrentPeriodEnd: &past}); got != 5 {
		t.Fatalf("expired comp = %d, want 5", got)
	}
}

func TestInvalidateResolveCacheIgnoresProfileIDCase(t *testing.T) {
	e := NewMemoryEngine(nil, nil, nil)
	opts := entitlementkit.ResolveOptions{ProfileID: "0f1e2d3c-4b5a-4978-8a6b-5c4d3e2f1a0b", PlanID: planPro, SubscriptionStatus: "active"}
	if stored, _ := e.storeResolve(opts, &entitlementkit.Resolved{EffectivePlan: planPro}, e.resolveEpoch); !stored {
		t.Fatal("store refused")
	}
	if _, _, ok := e.cachedResolve(opts); !ok {
		t.Fatal("expected a cache hit before invalidation")
	}
	e.InvalidateResolveCache(strings.ToUpper(opts.ProfileID))
	if _, _, ok := e.cachedResolve(opts); ok {
		t.Fatal("an uppercase profile id must still invalidate the cached entry")
	}
}
