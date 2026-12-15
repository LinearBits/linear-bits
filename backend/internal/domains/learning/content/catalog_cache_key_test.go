package content

import (
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// An expired comp keeps plan and status; the cached Pro catalog must not be
// served once its period has ended.
func TestCatalogResponseKeyTurnsOverWhenTheCompLapses(t *testing.T) {
	future := time.Now().Add(time.Hour)
	past := time.Now().Add(-time.Hour)
	live := &identitykit.Profile{ID: "p1", PlanID: "pro", SubscriptionStatus: "comp", CurrentPeriodEnd: &future}
	lapsed := &identitykit.Profile{ID: "p1", PlanID: "pro", SubscriptionStatus: "comp", CurrentPeriodEnd: &past}
	if catalogResponseKey(live) == catalogResponseKey(lapsed) {
		t.Fatal("a lapsed comp shares the live comp's catalog cache key")
	}
}

// A token unlock changes neither plan nor status. The catalog the client
// re-pulls right after the spend must show the problem open, not the locked
// paint cached a moment before.
func TestCatalogResponseTurnsOverWhenAContentGrantLands(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()

	const problemID = "merge-sort"
	linked := problemID
	h := NewHandler(&stubStore{courses: []ContentCourse{{
		ID: "algorithms",
		Topics: []ContentTopic{{ID: "sorting", Items: []ContentItem{
			{ID: "item-merge-sort", Kind: problemItemKind, CourseID: "algorithms", TopicID: "sorting", ProblemID: &linked},
		}}},
	}}}, stubAuth{profile: &identitykit.Profile{ID: "learner-1", PlanID: "free"}})
	engine := func(rules ...entitlement.GrantRule) *entitlement.Engine {
		return entitlement.NewMemoryEngine([]entitlement.Paywall{{
			RefType: "problem", RefID: problemID,
			RequiredEntitlement: entitlementkit.FlagPremiumContent, Preview: true,
		}}, append([]entitlement.GrantRule{
			{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPremiumContent},
		}, rules...), map[string]entitlement.EntitlementDef{
			entitlementkit.FlagPremiumContent: {Key: entitlementkit.FlagPremiumContent, Kind: "flag", Active: true},
		})
	}

	h.SetEntitlementEngine(engine())
	if !catalogItemsByID(fetchCatalog(t, h))["item-merge-sort"].Locked {
		t.Fatal("premise: the Pro problem is locked before the unlock")
	}

	h.SetEntitlementEngine(engine(entitlement.GrantRule{
		SourceKind: entitlement.RuleSourcePlan, SourceID: "free",
		ContentRefType: entitlementkit.TokenTargetProblem, ContentRefID: problemID,
	}))
	if item := catalogItemsByID(fetchCatalog(t, h))["item-merge-sort"]; item.Locked {
		t.Fatalf("catalog served the pre-unlock paint after the grant: %+v", item.Unlock)
	}
}
