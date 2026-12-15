package content

import (
	"encoding/json"
	"testing"
)

// ruleTestCourses is a two-course catalog rated the way the real one is: a
// chapter of mixed difficulty, and a whole chapter an operator wants free.
func ruleTestCourses() []ContentCourse {
	easy, medium, hard := "Easy", "Medium", "Hard"
	return []ContentCourse{
		{
			ID: "arrays", Title: "Arrays",
			Topics: []ContentTopic{{
				ID: "arrays-all", Title: "Arrays",
				Items: []ContentItem{
					{ID: "a1", Kind: "problem", Title: "First", CourseID: "arrays", Difficulty: &medium},
					{ID: "a2", Kind: "problem", Title: "Easy one", CourseID: "arrays", Difficulty: &easy},
					{ID: "a3", Kind: "problem", Title: "Hard one", CourseID: "arrays", Difficulty: &hard},
					{ID: "a4", Kind: "problem", Title: "Unrated", CourseID: "arrays"},
				},
			}},
		},
		{
			ID: "design", Title: "System Design",
			Topics: []ContentTopic{{
				ID: "design-all", Title: "System Design",
				Items: []ContentItem{
					{ID: "d1", Kind: "problem", Title: "Design first", CourseID: "design", Difficulty: &medium},
					{ID: "d2", Kind: "problem", Title: "Design hard", CourseID: "design", Difficulty: &hard},
				},
			}},
		},
	}
}

func ruleHandler(t *testing.T, set FreeSet, auth stubAuth) *Handler {
	t.Helper()
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	h := NewHandler(&stubStore{courses: ruleTestCourses()}, auth)
	h.SetEntitlementEngine(premiumMemoryEngine(nil))
	h.SetFreeSet(set)
	return h
}

// Category rules may extend guest access when the operator opts in.
func categoryRules() *stubFreeSet {
	return &stubFreeSet{
		active: true,
		ruleFree: map[string]bool{
			"arrays/Easy": true, "design/Easy": true,
			"design/Medium": true, "design/Hard": true, "design/": true,
		},
	}
}

func TestCategoryRulesFreeProblemsWithoutCuration(t *testing.T) {
	set := categoryRules()
	set.guestRules = true
	h := ruleHandler(t, set, freeSetGuest)
	items := catalogItemsByID(fetchCatalog(t, h))

	for _, id := range []string{"a2", "d1", "d2"} {
		if items[id].Locked {
			t.Fatalf("item %s is locked; a category rule frees it", id)
		}
	}
	// a3 is Hard in a chapter with only an Easy rule. a4 has no rating at all
	// and must not ride the Easy rule.
	for _, id := range []string{"a3", "a4"} {
		if !items[id].Locked {
			t.Fatalf("item %s is open; no rule frees it", id)
		}
	}
}

// Rules describe what a free ACCOUNT gets. A guest still meets the sign-in
// wall, and the wall says sign-in rather than pitching Pro.
func TestCategoryRulesDoNotExtendToGuestsByDefault(t *testing.T) {
	h := ruleHandler(t, categoryRules(), freeSetGuest)
	got := catalogItemsByID(fetchCatalog(t, h))["a2"]
	if !got.Locked {
		t.Fatal("a guest practised a rule-freed problem without signing in")
	}
	if got.Unlock.MinPlan != "free" || !got.Unlock.RequiresAuth {
		t.Fatalf("guest denial must prompt sign-in: %+v", got.Unlock)
	}
}

func TestCategoryRulesExtendToGuestsWhenOptedIn(t *testing.T) {
	set := categoryRules()
	set.guestRules = true
	h := ruleHandler(t, set, freeSetGuest)
	if catalogItemsByID(fetchCatalog(t, h))["a2"].Locked {
		t.Fatal("guest preview is on; the Easy problem should be practiceable")
	}
}

// The canonical policy is complete. A stale keepStarterProblems value must not
// resurrect the legacy first-problem-per-chapter allowance.
func TestLegacyStarterAllowanceCannotExtendCategoryRules(t *testing.T) {
	set := categoryRules()
	set.keepStarter = true
	set.guestRules = true
	h := ruleHandler(t, set, freeSetGuest)
	items := catalogItemsByID(fetchCatalog(t, h))
	if !items["a1"].Locked {
		t.Fatal("stale keepStarterProblems reopened the first problem of a chapter")
	}
	if items["d2"].Locked {
		t.Fatal("a rule-freed problem was locked")
	}
	if !items["a3"].Locked {
		t.Fatal("an unruled problem was opened")
	}
}

func TestStarterAllowanceOffMakesRulesTheWholePolicy(t *testing.T) {
	h := ruleHandler(t, categoryRules(), freeSetGuest)
	if !catalogItemsByID(fetchCatalog(t, h))["a1"].Locked {
		t.Fatal("with the starter allowance off, only curated items and rules are free")
	}
}

// A category-rule policy needs the catalog snapshot to know an item's course
// and difficulty — a curated list does not, since membership lives in the
// free-set store itself. positionalPaywallFor's own doc comment states the
// consequence: a snapshot load failure "narrows the free tier to the curated
// list rather than widening it." This is the half of that claim
// TestCuratedSetSurvivesCatalogLoadFailure never exercises: a policy with NO
// curated ids at all, rules only.
func TestRuleOnlyPolicyFailsClosedOnCatalogLoadError(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	h := NewHandler(&failingCatalogStore{&stubStore{
		item: publishedContentItemForTest(&ContentItem{
			ID: "d1", Kind: "problem", Title: "Design problem",
			LessonBody: json.RawMessage(`{"secret":"lesson"}`),
		}),
	}}, freeSetGuest)
	h.SetEntitlementEngine(premiumMemoryEngine(nil))
	// Rule-only: no curated ids at all. If d1 resolved normally it would be
	// rule-freed via a whole-course rule on "design" — but RuleFree needs
	// course/difficulty from the (unavailable) snapshot to even be asked.
	set := categoryRules()
	set.ids = nil
	set.guestRules = true
	set.keepStarter = true
	h.SetFreeSet(set)

	got := fetchContentItem(t, h, "/api/content/items/d1")
	if !got.Locked {
		t.Fatalf("a rule-only policy must fail CLOSED through a catalog outage — got locked=%v unlock=%+v",
			got.Locked, got.Unlock)
	}
	if got.LessonBody != nil {
		t.Fatal("hard denial leaked the body during an outage")
	}
}
