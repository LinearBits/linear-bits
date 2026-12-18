package content

import (
	"context"
	"encoding/json"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestSignedInAccountsOpenEveryPublishedProblem(t *testing.T) {
	for _, viewer := range []identitykit.Profile{
		{ID: "free-account", PlanID: "free"},
		{ID: "starter-account", PlanID: "starter", SubscriptionStatus: "active"},
		{ID: "lapsed-account", PlanID: "pro", SubscriptionStatus: "canceled"},
	} {
		t.Run(viewer.ID, func(t *testing.T) {
			t.Cleanup(invalidateCatalogCache)
			invalidateCatalogCache()
			problemID := "two-sum"
			item := publishedContentItemForTest(&ContentItem{
				ID: "outside-curated-set", Kind: problemItemKind, CourseID: "paid-course", TopicID: "paid-topic",
				ProblemID: &problemID, LessonBody: json.RawMessage(`{"body":"core lesson"}`),
			})
			h := NewHandler(&storeWithSolutionViews{
				stubStore: &stubStore{
					courses: []ContentCourse{{ID: "paid-course", Topics: []ContentTopic{{ID: "paid-topic", Items: []ContentItem{
						*item, {ID: "advanced-lesson", Kind: "reading", CourseID: "paid-course", TopicID: "paid-topic"},
					}}}}},
					item: item, problem: fullyPopulatedProblem(),
					itemIDsByProb: map[string][]string{problemID: {item.ID}},
				},
				SolutionViewRecorder: &fakeSolutionViews{},
			}, stubAuth{profile: &viewer})
			// Legacy topic and item rows only ever walled guests. A Pro course
			// is different: it is how Content access marks a whole course Pro,
			// so it is pinned in TestProCourseServesReadPreviewLikeAProProblem.
			h.SetEntitlementEngine(premiumMemoryEngine([]entitlement.Paywall{
				{RefType: "topic", RefID: "paid-topic", RequiredEntitlement: entitlementkit.FlagPremiumContent},
				{RefType: "item", RefID: item.ID, RequiredEntitlement: entitlementkit.FlagPremiumContent},
				{RefType: "problem", RefID: problemID, RequiredEntitlement: entitlementkit.FlagPremiumContent, RequiredOfferID: "old-problem-pack"},
			}))
			h.SetFreeSet(curatedSet())

			catalog := fetchCatalog(t, h)
			if catalog[0].Locked || catalog[0].Topics[0].Locked {
				t.Fatal("containing course and topic must remain navigable")
			}
			items := catalogItemsByID(catalog)
			if items[item.ID].Locked || !items["advanced-lesson"].Locked {
				t.Fatal("problem practice must open while the advanced lesson keeps its gate")
			}
			gotItem := fetchContentItem(t, h, "/api/content/items/"+item.ID)
			if gotItem.Locked || gotItem.ProblemID == nil || len(gotItem.LessonBody) == 0 {
				t.Fatalf("problem item remains blocked: %+v", gotItem)
			}
			got := fetchProblem(t, h, "/api/content/problems/"+problemID)
			if got.Locked || got.Unlock.Locked || got.Narrative == "" || got.TimeComplexity == "" || len(got.Quiz) == 0 || len(got.Extra) == 0 {
				t.Fatalf("core problem fields remain blocked: %+v", got)
			}
			if len(got.Solutions) != 1 || got.Solutions[0].File != "Solution.java" || len(got.SolutionMeta) != 1 || got.SolutionMeta[0].File != "Solution.java" {
				t.Fatalf("primary solution and solutionMeta must open directly: %+v", got)
			}
			sols := fetchProblemSolutions(t, h, "/api/content/problems/"+problemID+"/solutions")
			if len(sols.Solutions) != 1 || sols.Solutions[0].File != "Solution.java" {
				t.Fatalf("primary solution must open and alternate methods remain Pro: %+v", sols.Solutions)
			}
			ctx := context.Background()
			if h.ProblemLockedForProfile(ctx, &viewer, problemID) || h.ItemLockedForProfile(ctx, &viewer, item) {
				t.Fatal("core practice and evidence writes must accept the problem")
			}
			batch := h.ProblemsLockedForProfile(ctx, &viewer, []string{problemID, "unpublished-problem"})
			if batch[problemID] || !batch["unpublished-problem"] {
				t.Fatalf("batch must admit published problems and retain publication checks: %+v", batch)
			}
			itemBatch := h.ItemsLockedForProfileIDs(ctx, &viewer, []string{item.ID, "advanced-lesson", "unknown-item"})
			if itemBatch[item.ID] || !itemBatch["advanced-lesson"] || !itemBatch["unknown-item"] {
				t.Fatalf("item batch gates diverged: %+v", itemBatch)
			}
		})
	}
}

func TestNilEngineLocksSignedInProblemBodies(t *testing.T) {
	h := NewHandler(&stubStore{
		problem: fullyPopulatedProblem(), itemIDsByProb: map[string][]string{"two-sum": {"p6"}},
	}, freeSetFree)
	got := fetchProblem(t, h, "/api/content/problems/two-sum")
	if !got.Locked {
		t.Fatalf("nil engine must lock problem bodies: %+v", got)
	}
	if !h.ProblemLockedForProfile(context.Background(), freeSetFree.profile, "two-sum") {
		t.Fatal("nil engine must lock progress writes")
	}
}

func TestAnonymousSessionDoesNotGainAccountProblemAccess(t *testing.T) {
	h := readTierHandler(t, freeSetGuest)
	guest := &identitykit.Profile{ID: "anonymous-session", IsAnonymous: true, PlanID: "free"}
	if !h.ProblemLockedForProfile(context.Background(), guest, "two-sum") {
		t.Fatal("an anonymous session ID must retain guest practice restrictions")
	}
	if !h.ProblemsLockedForProfile(context.Background(), guest, []string{"two-sum"})["two-sum"] {
		t.Fatal("the batch gate must retain anonymous-session restrictions")
	}
}
