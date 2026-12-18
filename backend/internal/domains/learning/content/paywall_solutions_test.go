package content

import (
	"context"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// Course paywalls exist but the catalog that maps placements to courses cannot
// be read: the problem page, the batch probe and the signed-in hold all fail
// closed for a viewer without Pro, and a Pro member still opens it.
func TestProCourseFailsClosedWhenTheCatalogIsUnreadable(t *testing.T) {
	invalidateCatalogCache()
	t.Cleanup(invalidateCatalogCache)
	engine := entitlement.NewMemoryEngine(
		[]entitlement.Paywall{{RefType: "course", RefID: "pro-course", RequiredEntitlement: entitlementkit.FlagPremiumContent, Preview: true}},
		[]entitlement.GrantRule{{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPremiumContent}},
		map[string]entitlement.EntitlementDef{
			entitlementkit.FlagPremiumContent:  {Key: entitlementkit.FlagPremiumContent, Kind: "flag", Active: true},
			entitlementkit.FlagPersonalization: {Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true},
		},
	)
	free := &identitykit.Profile{ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none"}
	pro := &identitykit.Profile{ID: "00000000-0000-0000-0000-000000000002", PlanID: "pro", SubscriptionStatus: "active"}
	for _, tc := range []struct {
		name     string
		viewer   *identitykit.Profile
		wantOpen bool
	}{
		{name: "guest", viewer: nil},
		{name: "free member", viewer: free},
		{name: "pro member", viewer: pro, wantOpen: true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := NewHandler(&failingCatalogStore{&stubStore{
				problem: &ContentProblem{ID: "two-sum", Narrative: "story", Solutions: []ContentSolution{
					{Language: "go", File: "solution.go", Code: "secret", IsPrimary: true},
				}},
				itemIDsByProb: map[string][]string{"two-sum": {"p2"}},
			}}, stubAuth{profile: tc.viewer})
			h.SetEntitlementEngine(engine)
			got := fetchProblem(t, h, "/api/content/problems/two-sum")
			if got.Locked == tc.wantOpen {
				t.Fatalf("locked=%v want %v (unlock=%+v)", got.Locked, !tc.wantOpen, got.Unlock)
			}
			if !tc.wantOpen && len(got.Solutions) != 0 {
				t.Fatalf("solutions leaked while the catalog was unreadable: %+v", got.Solutions)
			}
			if locked := h.ProblemsLockedForProfile(t.Context(), tc.viewer, []string{"two-sum"})["two-sum"]; locked == tc.wantOpen {
				t.Fatalf("batch probe locked=%v want %v", locked, !tc.wantOpen)
			}
		})
	}
}

func extraSolutionsEngine(freeLearning bool) *entitlement.Engine {
	features := map[string]entitlement.EntitlementDef{
		entitlementkit.FlagPremiumContent: {Key: entitlementkit.FlagPremiumContent, Kind: "flag"},
		entitlementkit.FlagExtraSolutions: {Key: entitlementkit.FlagExtraSolutions, Kind: "flag"},
	}
	if freeLearning {
		features[entitlementkit.FlagPersonalization] = entitlement.EntitlementDef{
			Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true,
		}
	}
	return entitlement.NewMemoryEngine(nil,
		[]entitlement.GrantRule{
			{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPremiumContent},
			{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagExtraSolutions},
		},
		features)
}

// A site configured for Java-only public solutions keeps the Go file as the
// primary row while exposing only Java. Entitled accounts can read the
// other language ports and alternate approaches.
func TestExtraSolutionsStripForUnentitledViewers(t *testing.T) {
	problem := func() *ContentProblem {
		return &ContentProblem{
			ID: "two-sum", Title: "Two Sum",
			Narrative: "narrative",
			Solutions: []ContentSolution{
				{Language: "go", File: "solution.go", Code: "primary-go", IsPrimary: true},
				{Language: "java", File: "Solution.java", Code: "port-java"},
				{Language: "python", File: "solution.py", Code: "port-python"},
				{Language: "go", File: "variants/two-pointer.go", Code: "alternate-two-pointer"},
				// An alternate in the free language is still an alternate.
				{Language: "java", File: "variants/two-pointer.java", Code: "alternate-two-pointer-java"},
				// Authoring drift: prefix match must be case/space-insensitive.
				{Language: "go", File: " Variants/hashmap.go", Code: "alternate-hashmap"},
			},
		}
	}
	cases := []struct {
		name          string
		auth          stubAuth
		wantSolutions int
	}{
		{
			name: "signed-in free keeps Java only",
			auth: stubAuth{profile: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none",
			}},
			wantSolutions: 1,
		},
		{
			name: "active starter keeps Java only",
			auth: stubAuth{profile: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000005", PlanID: "starter", SubscriptionStatus: "active",
			}},
			wantSolutions: 1,
		},
		{
			name: "active pro keeps all rows",
			auth: stubAuth{profile: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000002", PlanID: "pro", SubscriptionStatus: "active",
			}},
			wantSolutions: 6,
		},
		{
			name: "admin bypasses",
			auth: stubAuth{profile: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000003", IsAdmin: true,
			}},
			wantSolutions: 6,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Cleanup(invalidateCatalogCache)
			invalidateCatalogCache()
			// Placement p1 is free-rank, so every signed-in plan can open it;
			// alternate-method stripping is independent of item lock state.
			h := NewHandler(&storeWithSolutionViews{
				stubStore: &stubStore{
					courses:       positionalTestCourses(),
					problem:       problem(),
					itemIDsByProb: map[string][]string{"two-sum": {"p1"}},
				},
				SolutionViewRecorder: &fakeSolutionViews{},
			}, tc.auth)
			h.SetEntitlementEngine(extraSolutionsEngine(false))
			h.SetFreeSolutionLanguages(func(context.Context) []string { return []string{"java"} })
			h.SetFreeSet(&stubFreeSet{active: true, ids: []string{"p1"}, tasteCount: 1})

			got := fetchProblem(t, h, "/api/content/problems/two-sum")
			if got.Locked {
				t.Fatalf("problem must be open (unlock=%+v)", got.Unlock)
			}
			if len(got.Solutions) != tc.wantSolutions || len(got.SolutionMeta) != tc.wantSolutions {
				t.Fatalf("solutions=%d meta=%d want=%d (%+v)", len(got.Solutions), len(got.SolutionMeta), tc.wantSolutions, got.SolutionMeta)
			}
			sols := fetchProblemSolutions(t, h, "/api/content/problems/two-sum/solutions")
			if len(sols.Solutions) != tc.wantSolutions {
				t.Fatalf("/solutions=%d want %d (%+v)", len(sols.Solutions), tc.wantSolutions, sols.Solutions)
			}
			if tc.wantSolutions != 1 {
				if len(got.ProSolutionLanguages) != 0 || len(sols.ProSolutionLanguages) != 0 {
					t.Fatalf("entitled viewer should not receive upgrade hints: %+v / %+v", got.ProSolutionLanguages, sols.ProSolutionLanguages)
				}
				return
			}
			if sols.Solutions[0].Code != "port-java" {
				t.Fatalf("non-Java source leaked to unentitled viewer: %+v", sols.Solutions)
			}
			if len(got.ProSolutionLanguages) != 2 || got.ProSolutionLanguages[0] != "go" || got.ProSolutionLanguages[1] != "python" {
				t.Fatalf("expected language availability without source: %+v", got.ProSolutionLanguages)
			}
		})
	}
}

func TestFreeLearningOpensAuthoredLanguagesAndAlternatesByDefault(t *testing.T) {
	for _, tc := range []struct {
		name string
		auth stubAuth
		want int
	}{
		{name: "guest", want: 5},
		{name: "free", auth: stubAuth{profile: &identitykit.Profile{
			ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none",
		}}, want: 5},
		{name: "pro", auth: stubAuth{profile: &identitykit.Profile{
			ID: "00000000-0000-0000-0000-000000000002", PlanID: "pro", SubscriptionStatus: "active",
		}}, want: 5},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Cleanup(invalidateCatalogCache)
			invalidateCatalogCache()
			h := NewHandler(&storeWithSolutionViews{
				stubStore: &stubStore{
					courses: positionalTestCourses(),
					problem: &ContentProblem{ID: "two-sum", Solutions: []ContentSolution{
						{Language: "go", File: "solution.go", Code: "go"},
						{Language: "java", File: "Solution.java", Code: "java"},
						{Language: "python", File: "solution.py", Code: "python"},
						{Language: "go", File: "variants/other.go", Code: "alternate-go"},
						{Language: "java", File: "variants/other.java", Code: "alternate-java"},
					}},
					itemIDsByProb: map[string][]string{"two-sum": {"p1"}},
				},
				SolutionViewRecorder: &fakeSolutionViews{},
			}, tc.auth)
			h.SetEntitlementEngine(extraSolutionsEngine(true))
			h.SetFreeSet(&stubFreeSet{active: true, ids: []string{"p1"}, tasteCount: 1})
			got := fetchProblem(t, h, "/api/content/problems/two-sum")
			if len(got.Solutions) != tc.want || len(got.SolutionMeta) != tc.want {
				t.Fatalf("solutions=%d meta=%d want=%d", len(got.Solutions), len(got.SolutionMeta), tc.want)
			}
			sols := fetchProblemSolutions(t, h, "/api/content/problems/two-sum/solutions")
			if len(sols.Solutions) != tc.want {
				t.Fatalf("/solutions=%d want %d: %+v", len(sols.Solutions), tc.want, sols.Solutions)
			}
			if len(got.ProSolutionLanguages) != 0 {
				t.Fatalf("public languages have an upgrade hint: %+v", got.ProSolutionLanguages)
			}
		})
	}
}

func TestFreeSolutionLanguagesFollowSiteConfig(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	h := NewHandler(&stubStore{
		courses: positionalTestCourses(),
		problem: &ContentProblem{ID: "two-sum", Solutions: []ContentSolution{
			{Language: "go", File: "solution.go", Code: "go"},
			{Language: "java", File: "Solution.java", Code: "java"},
			{Language: "python", File: "solution.py", Code: "python"},
		}},
		itemIDsByProb: map[string][]string{"two-sum": {"p1"}},
	}, stubAuth{})
	h.SetEntitlementEngine(extraSolutionsEngine(false))
	h.SetFreeSet(&stubFreeSet{active: true, ids: []string{"p1"}, tasteCount: 1})

	// Site config names Go and Python as free.
	h.SetFreeSolutionLanguages(func(context.Context) []string { return []string{"go", "python"} })

	got := fetchProblem(t, h, "/api/content/problems/two-sum")
	if len(got.Solutions) != 2 || len(got.SolutionMeta) != 2 {
		t.Fatalf("expected 2 free solutions and solutionMeta (go, python), got sols=%d meta=%d", len(got.Solutions), len(got.SolutionMeta))
	}
	sols := fetchProblemSolutions(t, h, "/api/content/problems/two-sum/solutions")
	if len(sols.Solutions) != 2 {
		t.Fatalf("expected 2 free solutions (go, python), got %d: %+v", len(sols.Solutions), sols.Solutions)
	}
	if len(got.ProSolutionLanguages) != 1 || got.ProSolutionLanguages[0] != "java" {
		t.Fatalf("expected java to remain locked pro language, got: %+v", got.ProSolutionLanguages)
	}
}

// A whole course marked Pro (Billing Catalog → Content access) must read like
// a problem marked Pro: Free keeps the read preview, Pro opens it, and the
// curated free set stays practiceable inside the Pro course.
func TestProCourseServesReadPreviewLikeAProProblem(t *testing.T) {
	engine := func() *entitlement.Engine {
		return entitlement.NewMemoryEngine([]entitlement.Paywall{{
			RefType: "course", RefID: "course-1",
			RequiredEntitlement: entitlementkit.FlagPremiumContent, Preview: true,
		}}, []entitlement.GrantRule{
			{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPremiumContent},
		}, map[string]entitlement.EntitlementDef{
			entitlementkit.FlagPremiumContent:  {Key: entitlementkit.FlagPremiumContent, Kind: "flag", Active: true},
			entitlementkit.FlagPersonalization: {Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true},
		})
	}
	for _, tc := range []struct {
		name       string
		auth       stubAuth
		placement  string
		wantLocked bool
	}{
		{name: "free member reads the preview", placement: "p2", wantLocked: true, auth: stubAuth{profile: &identitykit.Profile{
			ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none",
		}}},
		{name: "pro member opens it", placement: "p2", auth: stubAuth{profile: &identitykit.Profile{
			ID: "00000000-0000-0000-0000-000000000002", PlanID: "pro", SubscriptionStatus: "active",
		}}},
		{name: "free set stays open in a pro course", placement: "p1", auth: stubAuth{profile: &identitykit.Profile{
			ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none",
		}}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Cleanup(invalidateCatalogCache)
			invalidateCatalogCache()
			courses := positionalTestCourses()
			for i := range courses[0].Topics[0].Items {
				if item := &courses[0].Topics[0].Items[i]; item.ID == tc.placement {
					item.ProblemID = ptr("two-sum")
				}
			}
			h := NewHandler(&stubStore{
				courses: courses,
				problem: &ContentProblem{ID: "two-sum", Narrative: "story", Solutions: []ContentSolution{
					{Language: "go", File: "solution.go", Code: "go", IsPrimary: true},
				}},
				itemIDsByProb: map[string][]string{"two-sum": {tc.placement}},
			}, tc.auth)
			h.SetEntitlementEngine(engine())
			h.SetFreeSet(&stubFreeSet{active: true, ids: []string{"p1"}, tasteCount: 1})
			got := fetchProblem(t, h, "/api/content/problems/two-sum")
			if got.Locked != tc.wantLocked {
				t.Fatalf("locked=%v want %v (unlock=%+v)", got.Locked, tc.wantLocked, got.Unlock)
			}
			if !tc.wantLocked {
				return
			}
			if got.Unlock.Access != entitlementkit.AccessRead {
				t.Fatalf("a preview course wall served no read tier: %+v", got.Unlock)
			}
			if got.Unlock.MinPlan != "pro" {
				t.Fatalf("a Pro course must name the plan that opens it, got %q", got.Unlock.MinPlan)
			}
			if got.Narrative == "" {
				t.Fatal("read tier dropped the narrative")
			}
			if len(got.Solutions) != 0 {
				t.Fatalf("read tier leaked solutions: %+v", got.Solutions)
			}
		})
	}
}

// A problem placed in a Pro course AND a free course is Pro everywhere: the
// free-course card, its access tier, the item batch probe (memory rooms, plans)
// and the problem page all agree for a Free member.
func TestProCourseDecidesPerProblemAcrossPlacements(t *testing.T) {
	invalidateCatalogCache()
	t.Cleanup(invalidateCatalogCache)
	courses := []ContentCourse{
		{ID: "open-course", Topics: []ContentTopic{{ID: "t1", Items: []ContentItem{
			{ID: "in-open", CourseID: "open-course", TopicID: "t1", Kind: problemItemKind, ProblemID: ptr("two-sum"), Title: "Two Sum"},
		}}}},
		{ID: "pro-course", Topics: []ContentTopic{{ID: "t2", Items: []ContentItem{
			{ID: "in-pro", CourseID: "pro-course", TopicID: "t2", Kind: problemItemKind, ProblemID: ptr("two-sum"), Title: "Two Sum"},
		}}}},
	}
	free := &identitykit.Profile{ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none"}
	h := NewHandler(&stubStore{
		courses:       courses,
		problem:       &ContentProblem{ID: "two-sum", Narrative: "story"},
		itemIDsByProb: map[string][]string{"two-sum": {"in-open", "in-pro"}},
	}, stubAuth{profile: free})
	h.SetEntitlementEngine(entitlement.NewMemoryEngine(
		[]entitlement.Paywall{{RefType: "course", RefID: "pro-course", RequiredEntitlement: entitlementkit.FlagPremiumContent, Preview: true}},
		[]entitlement.GrantRule{{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPremiumContent}},
		map[string]entitlement.EntitlementDef{
			entitlementkit.FlagPremiumContent:  {Key: entitlementkit.FlagPremiumContent, Kind: "flag", Active: true},
			entitlementkit.FlagPersonalization: {Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true},
		},
	))
	h.SetFreeSet(&stubFreeSet{active: true, ids: []string{"unrelated"}, tasteCount: 1})

	items := catalogItemsByID(fetchCatalog(t, h))
	for _, id := range []string{"in-open", "in-pro"} {
		if !items[id].Locked || items[id].AccessTier != "pro" {
			t.Fatalf("%s: locked=%v tier=%q, want a locked Pro card", id, items[id].Locked, items[id].AccessTier)
		}
	}
	if probe := h.ItemsLockedForProfileIDs(t.Context(), free, []string{"in-open"}); !probe["in-open"] {
		t.Fatal("item batch probe opened a placement of a Pro-course problem")
	}
	if got := fetchProblem(t, h, "/api/content/problems/two-sum"); !got.Locked {
		t.Fatal("problem page opened a Pro-course problem")
	}
}

// A problem-scoped grant (a token unlock, a purchase) opens a Pro-course
// problem on the page; the batch probe the write paths use must agree, or
// progress on a problem the member paid for is refused.
func TestProCourseProblemGrantOpensTheBatchProbe(t *testing.T) {
	invalidateCatalogCache()
	t.Cleanup(invalidateCatalogCache)
	courses := []ContentCourse{
		{ID: "pro-course", Topics: []ContentTopic{{ID: "t1", Items: []ContentItem{
			{ID: "in-pro", CourseID: "pro-course", TopicID: "t1", Kind: problemItemKind, ProblemID: ptr("two-sum"), Title: "Two Sum"},
			{ID: "other", CourseID: "pro-course", TopicID: "t1", Kind: problemItemKind, ProblemID: ptr("three-sum"), Title: "3Sum"},
		}}}},
	}
	free := &identitykit.Profile{ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none"}
	h := NewHandler(&stubStore{
		courses:       courses,
		problem:       &ContentProblem{ID: "two-sum", Narrative: "story"},
		itemIDsByProb: map[string][]string{"two-sum": {"in-pro"}, "three-sum": {"other"}},
	}, stubAuth{profile: free})
	h.SetEntitlementEngine(entitlement.NewMemoryEngine(
		[]entitlement.Paywall{{RefType: "course", RefID: "pro-course", RequiredEntitlement: entitlementkit.FlagPremiumContent, Preview: true}},
		[]entitlement.GrantRule{
			{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPremiumContent},
			{SourceKind: entitlement.RuleSourcePlan, SourceID: "free", ContentRefType: entitlementkit.TokenTargetProblem, ContentRefID: "two-sum"},
		},
		map[string]entitlement.EntitlementDef{
			entitlementkit.FlagPremiumContent:  {Key: entitlementkit.FlagPremiumContent, Kind: "flag", Active: true},
			entitlementkit.FlagPersonalization: {Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true},
		},
	))

	if got := fetchProblem(t, h, "/api/content/problems/two-sum"); got.Locked {
		t.Fatalf("the granted problem's page is locked: %+v", got.Unlock)
	}
	locked := h.ProblemsLockedForProfile(t.Context(), free, []string{"two-sum", "three-sum"})
	if locked["two-sum"] {
		t.Fatal("batch probe locked a problem the member holds a grant for")
	}
	if !locked["three-sum"] {
		t.Fatal("batch probe opened an ungranted Pro-course problem")
	}
}
