package content

import (
	"context"
	"encoding/json"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestProProblemSplitPaywallBehavior(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()

	// Both Two Sum problems are Free since migration 319 (kept by 330); merge-sort is Pro.
	freeProbID := "prep-arrays-two-sum"
	proProbID := "merge-sort"

	freeItem := publishedContentItemForTest(&ContentItem{
		ID: "item-free-problem", Kind: problemItemKind, CourseID: "algorithms", TopicID: "two-pointers",
		ProblemID: &freeProbID, Title: "Two sum", Svg: "<svg>free</svg>",
		LessonBody: json.RawMessage(`{"body":"free lesson"}`),
	})
	proItem := publishedContentItemForTest(&ContentItem{
		ID: "item-pro-problem", Kind: problemItemKind, CourseID: "algorithms", TopicID: "two-pointers",
		ProblemID: &proProbID, Title: "Merge sort", Svg: "<svg>pro</svg>",
		LessonBody: json.RawMessage(`{"body":"pro lesson"}`),
	})

	store := &stubStore{
		courses: []ContentCourse{{
			ID: "algorithms",
			Topics: []ContentTopic{{
				ID:    "two-pointers",
				Items: []ContentItem{*freeItem, *proItem},
			}},
		}},
		item:    proItem,
		problem: fullyPopulatedProblem(),
		itemIDsByProb: map[string][]string{
			freeProbID: {freeItem.ID},
			proProbID:  {proItem.ID},
		},
	}

	freeViewer := &identitykit.Profile{ID: "learner-1", PlanID: "free"}
	starterViewer := &identitykit.Profile{ID: "starter-learner", PlanID: "starter", SubscriptionStatus: "active"}
	proViewer := &identitykit.Profile{ID: "pro-learner", PlanID: "pro", SubscriptionStatus: "active"}
	adminViewer := &identitykit.Profile{ID: "admin-learner", PlanID: "free", IsAdmin: true}

	// Engine with proProbID paywalled behind premium_content with preview=true
	engine := entitlement.NewMemoryEngine([]entitlement.Paywall{
		{
			RefType:             "problem",
			RefID:               proProbID,
			RequiredEntitlement: entitlementkit.FlagPremiumContent,
			Preview:             true,
		},
	}, []entitlement.GrantRule{
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPremiumContent},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "starter", EntitlementKey: entitlementkit.MeterLearnTokens},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPersonalization},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "free", EntitlementKey: entitlementkit.FlagPersonalization},
	}, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagPremiumContent:  {Key: entitlementkit.FlagPremiumContent, Kind: "flag", Active: true},
		entitlementkit.FlagPersonalization: {Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true},
		entitlementkit.MeterLearnTokens:    {Key: entitlementkit.MeterLearnTokens, Kind: "meter", Active: true},
	})

	ctx := context.Background()

	t.Run("Free learner on catalog", func(t *testing.T) {
		h := NewHandler(store, stubAuth{profile: freeViewer})
		h.SetEntitlementEngine(engine)

		catalog := fetchCatalog(t, h)
		items := catalogItemsByID(catalog)

		// Free problem is unlocked
		if items[freeItem.ID].Locked {
			t.Errorf("free problem item %s should not be locked in catalog", freeItem.ID)
		}
		// Pro problem is locked with preview / read access
		it := items[proItem.ID]
		if !it.Locked {
			t.Errorf("pro problem item %s must be locked in catalog", proItem.ID)
		}
		if it.Unlock.Access != entitlementkit.AccessRead {
			t.Errorf("expected access=read, got %q", it.Unlock.Access)
		}
		if it.Unlock.MinPlan != "pro" {
			t.Errorf("expected minPlan=pro, got %q", it.Unlock.MinPlan)
		}
		if it.ProblemID == nil || *it.ProblemID != proProbID {
			t.Errorf("expected problemID %s preserved for preview card, got %v", proProbID, it.ProblemID)
		}
	})

	t.Run("Free learner on problem read endpoints", func(t *testing.T) {
		store.problem = fullyPopulatedProblem()
		h := NewHandler(store, stubAuth{profile: freeViewer})
		h.SetEntitlementEngine(engine)

		// Pro problem fetch
		got := fetchProblem(t, h, "/api/content/problems/"+proProbID)
		if !got.Locked {
			t.Errorf("expected pro problem to be locked")
		}
		if got.Unlock.Access != entitlementkit.AccessRead {
			t.Errorf("expected access=read on pro problem unlock, got %q", got.Unlock.Access)
		}
		if got.Unlock.MinPlan != "pro" {
			t.Errorf("expected minPlan=pro, got %q", got.Unlock.MinPlan)
		}
		// Statement, narrative, visual illustration are preserved
		if got.Title == "" || got.Narrative == "" || got.Summary == "" {
			t.Errorf("expected read tier to preserve title, narrative, summary")
		}
		// Solutions, quizzes, extra code pieces are stripped
		if len(got.Solutions) != 0 {
			t.Errorf("expected solutions stripped on pro problem for free learner, got %d", len(got.Solutions))
		}
		if len(got.Quiz) != 0 {
			t.Errorf("expected quiz stripped on pro problem for free learner")
		}
		if len(got.Extra) != 0 {
			t.Errorf("expected extra stripped on pro problem for free learner")
		}

		// Practice / evidence checks
		if !h.ProblemLockedForProfile(ctx, freeViewer, proProbID) {
			t.Errorf("expected ProblemLockedForProfile=true for pro problem on free profile")
		}
		if h.ProblemLockedForProfile(ctx, freeViewer, freeProbID) {
			t.Errorf("expected ProblemLockedForProfile=false for free problem on free profile")
		}

		batch := h.ProblemsLockedForProfile(ctx, freeViewer, []string{freeProbID, proProbID})
		if batch[freeProbID] {
			t.Errorf("batch: free problem %s should be false", freeProbID)
		}
		if !batch[proProbID] {
			t.Errorf("batch: pro problem %s should be true", proProbID)
		}

		itemBatch := h.ItemsLockedForProfileIDs(ctx, freeViewer, []string{freeItem.ID, proItem.ID})
		if itemBatch[freeItem.ID] {
			t.Errorf("itemBatch: free item %s should be false", freeItem.ID)
		}
		if !itemBatch[proItem.ID] {
			t.Errorf("itemBatch: pro item %s should be true", proItem.ID)
		}
	})

	t.Run("Starter unlimited tokens do not unlock Pro problems", func(t *testing.T) {
		h := NewHandler(store, stubAuth{profile: starterViewer})
		h.SetEntitlementEngine(engine)
		if !h.ProblemLockedForProfile(ctx, starterViewer, proProbID) {
			t.Fatal("Starter's unlimited token meter bypassed the Pro problem paywall")
		}
		if h.ProblemLockedForProfile(ctx, starterViewer, freeProbID) {
			t.Fatal("Starter must retain the free problem")
		}
		if !catalogItemsByID(fetchCatalog(t, h))[proItem.ID].Locked {
			t.Fatal("Starter's catalog card bypassed the Pro problem paywall")
		}
		problem := fetchProblem(t, h, "/api/content/problems/"+proProbID)
		if !problem.Locked || len(problem.Solutions) != 0 || len(problem.Quiz) != 0 {
			t.Fatalf("Starter received Pro practice content: %+v", problem)
		}
	})

	t.Run("Pro learner opens everything", func(t *testing.T) {
		store.problem = fullyPopulatedProblem()
		views := &fakeSolutionViews{}
		h := NewHandler(&storeWithSolutionViews{stubStore: store, SolutionViewRecorder: views}, stubAuth{profile: proViewer})
		h.SetEntitlementEngine(engine)

		catalog := fetchCatalog(t, h)
		items := catalogItemsByID(catalog)
		if items[proItem.ID].Locked {
			t.Errorf("pro learner should have pro item unlocked in catalog")
		}

		got := fetchProblem(t, h, "/api/content/problems/"+proProbID)
		if got.Locked {
			t.Errorf("pro learner should have pro problem unlocked")
		}
		if len(got.Solutions) == 0 || len(got.SolutionMeta) == 0 {
			t.Errorf("entitled learner should receive solutions and solutionMeta on /problems/{id}: %+v", got)
		}
		sols := fetchProblemSolutions(t, h, "/api/content/problems/"+proProbID+"/solutions")
		if sols.Locked || len(sols.Solutions) == 0 || sols.Recorded {
			t.Errorf("entitled learner should receive unpenalized full solutions from /solutions: %+v", sols)
		}
		if h.ProblemLockedForProfile(ctx, proViewer, proProbID) {
			t.Errorf("pro learner should have ProblemLockedForProfile=false")
		}
	})

	t.Run("Admin can inspect Pro problems", func(t *testing.T) {
		h := NewHandler(store, stubAuth{profile: adminViewer})
		h.SetEntitlementEngine(engine)
		if h.ProblemLockedForProfile(ctx, adminViewer, proProbID) {
			t.Fatal("admin bypass did not open the Pro problem")
		}
		if catalogItemsByID(fetchCatalog(t, h))[proItem.ID].Locked {
			t.Fatal("admin catalog card stayed locked")
		}
	})
}
