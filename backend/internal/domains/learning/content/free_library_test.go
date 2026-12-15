package content

import (
	"slices"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

func freeLibraryCourses() []ContentCourse {
	return []ContentCourse{
		{ID: "open-course", Topics: []ContentTopic{{ID: "t1", Items: []ContentItem{
			{ID: "free-a", CourseID: "open-course", TopicID: "t1", Kind: problemItemKind, ProblemID: ptr("pa")},
			{ID: "plan-walled", CourseID: "open-course", TopicID: "t1", Kind: problemItemKind, ProblemID: ptr("pp")},
			{ID: "offer-walled", CourseID: "open-course", TopicID: "t1", Kind: problemItemKind, ProblemID: ptr("po")},
			{ID: "item-walled", CourseID: "open-course", TopicID: "t1", Kind: problemItemKind, ProblemID: ptr("pi")},
			{ID: "lesson", CourseID: "open-course", TopicID: "t1", Kind: "reading"},
			{ID: "free-b", CourseID: "open-course", TopicID: "t1", Kind: problemItemKind, ProblemID: ptr("pb")},
		}}}},
		{ID: "pro-course", Topics: []ContentTopic{{ID: "t2", Items: []ContentItem{
			{ID: "in-pro-course", CourseID: "pro-course", TopicID: "t2", Kind: problemItemKind, ProblemID: ptr("pc")},
			{ID: "curated-in-pro-course", CourseID: "pro-course", TopicID: "t2", Kind: problemItemKind, ProblemID: ptr("pd")},
		}}}},
	}
}

func freeLibraryEngine() *entitlement.Engine {
	return entitlement.NewMemoryEngine([]entitlement.Paywall{
		{RefType: "problem", RefID: "pp", RequiredEntitlement: entitlementkit.FlagPremiumContent, Preview: true},
		{RefType: "problem", RefID: "po", RequiredOfferID: "single-problem"},
		{RefType: "item", RefID: "item-walled", RequiredEntitlement: entitlementkit.FlagPremiumContent},
		{RefType: "course", RefID: "pro-course", RequiredEntitlement: entitlementkit.FlagPremiumContent, Preview: true},
	}, nil, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagPersonalization: {Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true},
	})
}

// The public config's freeAccess.itemIds must never name a problem the
// paywall locks: every id it keeps opens for an anonymous visitor, and every
// kind of wall (plan, offer, legacy item row, Pro course) drops its id.
func TestFreeLibraryItemIDsListsOnlyProblemsOpenToGuests(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	h := NewHandler(&stubStore{courses: freeLibraryCourses()}, stubAuth{})
	h.SetEntitlementEngine(freeLibraryEngine())
	curated := []string{
		"free-a", "plan-walled", "offer-walled", "item-walled", "lesson", "unknown-id",
		"in-pro-course", "curated-in-pro-course", "free-b", "free-a",
	}
	// The free set lifts the Pro-course wall for its own members only, so the
	// placement it does not name stays Pro.
	h.SetFreeSet(&stubFreeSet{active: true, ids: []string{"free-a", "curated-in-pro-course", "free-b"}, tasteCount: 10})

	got, ok := h.FreeLibraryItemIDs(t.Context(), curated)
	if !ok {
		t.Fatal("FreeLibraryItemIDs reported the catalog unreadable")
	}
	want := []string{"free-a", "curated-in-pro-course", "free-b"}
	if !slices.Equal(got, want) {
		t.Fatalf("free library ids = %v, want %v (authored order, walls dropped, no duplicates)", got, want)
	}
	for id, locked := range h.ItemsLockedForProfileIDs(t.Context(), nil, got) {
		if locked {
			t.Fatalf("%s is published as free but an anonymous visitor finds it locked", id)
		}
	}
	// Non-vacuity: the gate does lock the ids that were dropped.
	for id, locked := range h.ItemsLockedForProfileIDs(t.Context(), nil, []string{"plan-walled", "offer-walled", "item-walled", "in-pro-course"}) {
		if !locked {
			t.Fatalf("%s was dropped from the free list but opens for a guest", id)
		}
	}
}

func TestFreeLibraryItemIDsReportsUnreadableSources(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	noEngine := NewHandler(&stubStore{courses: freeLibraryCourses()}, stubAuth{})
	if _, ok := noEngine.FreeLibraryItemIDs(t.Context(), []string{"free-a"}); ok {
		t.Fatal("no paywall registry must not read as an all-free list")
	}
	failing := NewHandler(&failingCatalogStore{&stubStore{}}, stubAuth{})
	failing.SetEntitlementEngine(freeLibraryEngine())
	if _, ok := failing.FreeLibraryItemIDs(t.Context(), []string{"free-a"}); ok {
		t.Fatal("an unreadable catalog must not read as an empty free list")
	}
}
