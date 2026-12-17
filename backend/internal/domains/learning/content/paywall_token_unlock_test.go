package content

import (
	"context"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// Existing token-funded problem grants remain compatible with account-wide
// problem access, while unrelated problems no longer require a token grant.

func tokenUnlockEngine(problemID string) *entitlement.Engine {
	return premiumMemoryEngine(nil, entitlement.GrantRule{
		SourceKind:     entitlement.RuleSourcePlan,
		SourceID:       "free",
		ContentRefType: entitlementkit.TokenTargetProblem,
		ContentRefID:   problemID,
	})
}

func tokenUnlockCourses(problemID string) []ContentCourse {
	linked := problemID
	return []ContentCourse{{
		ID: "course-1", Title: "Course",
		Topics: []ContentTopic{
			{ID: "topic-1", Title: "One", Items: []ContentItem{
				{ID: "p1", Kind: problemItemKind, Title: "Free by rank"},
				{ID: "p2", Kind: problemItemKind, Title: "Unlocked with tokens", ProblemID: &linked},
				{ID: "p3", Kind: problemItemKind, Title: "Still premium"},
			}},
		},
	}}
}

func TestTokenUnlockClearsTheCatalogCardGate(t *testing.T) {
	useLegacyPositionalInDevelopment(t)
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()

	h := NewHandler(&stubStore{courses: tokenUnlockCourses("two-sum")}, freeSetFree)
	h.SetEntitlementEngine(tokenUnlockEngine("two-sum"))

	items := catalogItemsByID(fetchCatalog(t, h))
	if items["p2"].Locked {
		t.Fatalf("the unlocked problem's card must open: %+v", items["p2"].Unlock)
	}
	// Previously purchased unlocks do not restrict the new account-wide access.
	if items["p3"].Locked {
		t.Fatal("an unrelated problem must also open without a token unlock")
	}
}

func TestTokenUnlockClearsTheProblemEndpoint(t *testing.T) {
	useLegacyPositionalInDevelopment(t)
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()

	h := NewHandler(&storeWithSolutionViews{
		stubStore: &stubStore{
			courses:       tokenUnlockCourses("two-sum"),
			problem:       premiumProblemForTest(),
			itemIDsByProb: map[string][]string{"two-sum": {"p2"}},
		},
		SolutionViewRecorder: &fakeSolutionViews{},
	}, freeSetFree)
	h.SetEntitlementEngine(tokenUnlockEngine("two-sum"))

	got := fetchProblem(t, h, "/api/content/problems/two-sum")
	if got.Locked {
		t.Fatalf("a token-unlocked problem must not be locked: %+v", got.Unlock)
	}
	// Public problem reads keep non-secret metadata + quiz while redacting full solution code.
	if got.Narrative == "" || len(got.Solutions) != 0 || len(got.SolutionMeta) == 0 || len(got.Quiz) == 0 {
		t.Fatalf("unlocked problem metadata was served redacted or leaked code: %+v", got)
	}
	sols := fetchProblemSolutions(t, h, "/api/content/problems/two-sum/solutions")
	if sols.Locked || len(sols.Solutions) == 0 || !sols.Recorded {
		t.Fatalf("token-unlocked /solutions did not open: %+v", sols)
	}
}

// The write paths (submissions, run attestation, FSRS grades) gate on this
// batch check rather than on the response shape, so the unlock has to reach it
// too or a paid-for solve would be silently discarded.
func TestTokenUnlockClearsTheWritePathGate(t *testing.T) {
	useLegacyPositionalInDevelopment(t)
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()

	h := NewHandler(&stubStore{
		courses:       tokenUnlockCourses("two-sum"),
		itemIDsByProb: map[string][]string{"two-sum": {"p2"}, "three-sum": {"p3"}},
	}, freeSetFree)
	h.SetEntitlementEngine(tokenUnlockEngine("two-sum"))

	locked := h.ProblemsLockedForProfile(
		context.Background(), freeSetFree.profile, []string{"two-sum", "three-sum"})
	if locked["two-sum"] {
		t.Fatal("token-unlocked problem must accept progress writes")
	}
	if locked["three-sum"] {
		t.Fatal("an unrelated problem must also accept progress writes")
	}
}
