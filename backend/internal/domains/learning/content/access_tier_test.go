package content

import (
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

func ptr(s string) *string { return &s }

// Every problem item says which library it belongs to, whoever is looking:
// problem rows and Pro courses mark it "pro"; offer-only walls, legacy item
// rows and the curated free set do not.
func TestStampAccessTiers(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	courses := accessTierCourses()
	// The store serves the same tree, so the catalog snapshot maps each
	// placement to its course the way production builds it.
	h := NewHandler(&stubStore{courses: accessTierCourses()}, stubAuth{})
	h.SetEntitlementEngine(entitlement.NewMemoryEngine([]entitlement.Paywall{
		{RefType: "problem", RefID: "pro-problem", RequiredEntitlement: entitlementkit.FlagPremiumContent, Preview: true},
		{RefType: "item", RefID: "item-wall", RequiredEntitlement: entitlementkit.FlagPremiumContent},
		{RefType: "problem", RefID: "offer-problem", RequiredOfferID: "single-problem"},
		{RefType: "course", RefID: "pro-course", RequiredEntitlement: entitlementkit.FlagPremiumContent, Preview: true},
	}, nil, nil))
	h.SetFreeSet(&stubFreeSet{active: true, ids: []string{"free-set-item"}, tasteCount: 1})

	h.stampAccessTiers(t.Context(), courses)

	want := map[string]string{
		"a": "pro", "item-wall": "free", "b": "free", "c": "free", "lesson": "",
		"d": "pro", "free-set-item": "free",
	}
	for _, c := range courses {
		for _, topic := range c.Topics {
			for _, item := range topic.Items {
				if item.AccessTier != want[item.ID] {
					t.Errorf("%s accessTier = %q, want %q", item.ID, item.AccessTier, want[item.ID])
				}
			}
		}
	}
}

func accessTierCourses() []ContentCourse {
	return []ContentCourse{
		{ID: "open-course", Topics: []ContentTopic{{ID: "t1", Items: []ContentItem{
			{ID: "a", CourseID: "open-course", TopicID: "t1", Kind: problemItemKind, ProblemID: ptr("pro-problem")},
			{ID: "item-wall", CourseID: "open-course", TopicID: "t1", Kind: problemItemKind, ProblemID: ptr("p2")},
			{ID: "b", CourseID: "open-course", TopicID: "t1", Kind: problemItemKind, ProblemID: ptr("offer-problem")},
			{ID: "c", CourseID: "open-course", TopicID: "t1", Kind: problemItemKind, ProblemID: ptr("free-problem")},
			{ID: "lesson", CourseID: "open-course", TopicID: "t1", Kind: "reading"},
		}}}},
		{ID: "pro-course", Topics: []ContentTopic{{ID: "t2", Items: []ContentItem{
			{ID: "d", CourseID: "pro-course", TopicID: "t2", Kind: problemItemKind, ProblemID: ptr("in-pro-course")},
			{ID: "free-set-item", CourseID: "pro-course", TopicID: "t2", Kind: problemItemKind, ProblemID: ptr("practice")},
		}}}},
	}
}

// When the snapshot that maps placements to Pro courses cannot be read, the
// problem page fails closed; the card stamp must not call the same problem Free.
func TestStampAccessTiersUnreadableCourseWallReadsPro(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	courses := accessTierCourses()
	h := NewHandler(&failingCatalogStore{&stubStore{}}, stubAuth{})
	h.SetEntitlementEngine(entitlement.NewMemoryEngine([]entitlement.Paywall{
		{RefType: "course", RefID: "pro-course", RequiredEntitlement: entitlementkit.FlagPremiumContent},
	}, nil, nil))

	h.stampAccessTiers(t.Context(), courses)

	for _, c := range courses {
		for _, topic := range c.Topics {
			for _, item := range topic.Items {
				if item.Kind == problemItemKind && item.AccessTier != accessTierPro {
					t.Errorf("%s accessTier = %q, want pro while the course wall is unknown", item.ID, item.AccessTier)
				}
			}
		}
	}
}
