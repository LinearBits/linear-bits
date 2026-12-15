package content

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

func premiumProblemForTest() *ContentProblem {
	return &ContentProblem{
		ID: "two-sum", Title: "Two Sum",
		Narrative: "secret narrative",
		Solutions: []ContentSolution{{Language: "java", Code: "class Solution {}", IsPrimary: true}},
		Quiz:      []ContentQuestion{{ID: "q1", Prompt: "p", Choices: []ContentChoice{{Label: "a", IsCorrect: true}}}},
	}
}

func fetchProblem(t *testing.T, h *Handler, path string) ContentProblem {
	t.Helper()
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("%s status=%d body=%s", path, rec.Code, rec.Body.String())
	}
	var got ContentProblem
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	return got
}

func assertProblemLockedStripped(t *testing.T, got ContentProblem, label string) {
	t.Helper()
	if !got.Locked {
		t.Fatalf("%s: premium problem must be locked", label)
	}
	if got.Summary != "" || got.Pattern != "" || got.Visual != "" || got.TimeComplexity != "" ||
		got.SpaceComplexity != "" || got.SourceURL != "" || got.Narrative != "" ||
		got.RegionID != "" || got.RegionTitle != "" || got.Svg != "" || got.Icon != "" ||
		got.Gist != "" || got.PluginID != "" || got.Extra != nil || got.Tags != nil ||
		got.Solutions != nil || got.Quiz != nil || got.Animations != nil {
		t.Fatalf("%s: locked problem leaked gated fields: %+v", label, got)
	}
	if got.Unlock.RequiredEntitlement != entitlementkit.FlagPremiumContent {
		t.Fatalf("%s: unlock hint=%+v want required_entitlement=%q", label, got.Unlock, entitlementkit.FlagPremiumContent)
	}
	if got.Unlock.Access != "" {
		t.Fatalf("%s: a hard wall must not advertise a read tier: %+v", label, got.Unlock)
	}
}

// assertProblemReadTier is the READ-tier contract for a positionally gated
// problem: it is still locked (so every write path keeps refusing it) and it
// still reads, while everything Pro sells is gone. Hidden tests are withheld
// upstream by access.includeSecrets.
func assertProblemReadTier(t *testing.T, got ContentProblem, label string) {
	t.Helper()
	if !got.Locked {
		t.Fatalf("%s: a gated problem must keep reporting locked", label)
	}
	if got.Unlock.Access != entitlementkit.AccessRead {
		t.Fatalf("%s: unlock hint=%+v want access=%q", label, got.Unlock, entitlementkit.AccessRead)
	}
	if got.Solutions != nil || got.Quiz != nil || got.Extra != nil ||
		got.TimeComplexity != "" || got.SpaceComplexity != "" {
		t.Fatalf(
			"%s: read tier leaked a paid artifact: solutions=%v quiz=%v extra=%s time=%q space=%q",
			label, got.Solutions, got.Quiz, got.Extra, got.TimeComplexity, got.SpaceComplexity,
		)
	}
	if got.Narrative == "" {
		t.Fatalf("%s: the read tier exists to serve the narrative", label)
	}
}

func TestHardLockedProblemHintFailsClosed(t *testing.T) {
	h := &Handler{engine: premiumMemoryEngine(nil)}
	got := premiumProblemForTest()
	got.Summary = "secret summary"
	got.Pattern = "secret pattern"
	got.Gist = "secret gist"
	got.PluginID = "secret-plugin"
	got.Tags = []string{"secret-tag"}
	got.Animations = []ProblemAnimation{{AnimationID: "secret-animation"}}

	h.gateProblemAccess(context.Background(), problemAccess{
		locked:   true,
		hardLock: true,
		unlock: entitlementkit.UnlockHint{
			RequiredEntitlement: entitlementkit.FlagPremiumContent,
			MinPlan:             "pro",
		},
	}, got)

	assertProblemLockedStripped(t, *got, "hard-locked hint")
}

// Regression for the itemId paywall bypass: a client-supplied ?itemId= must
// never replace the problem's real placements. Real linkage for two-sum is p6
// (past the free allotment, positionally premium); every forged id — a
// free-rank item of the same topic, a reading, garbage, and a rank-0 item of
// a DIFFERENT problem — must leave a guest exactly where the
// honest request leaves them.
//
// Under the read tier "stripped" is no longer the assertion — the narrative is
// free now — so the test compares each forged response against the un-forged
// baseline instead. Forgery must buy nothing, whatever the tier happens to be.
func TestForgedItemIDCannotBypassPositionalGate(t *testing.T) {
	newHandler := func(t *testing.T) *Handler {
		t.Helper()
		t.Cleanup(invalidateCatalogCache)
		invalidateCatalogCache()
		h := NewHandler(&stubStore{
			courses:       positionalTestCourses(),
			problem:       premiumProblemForTest(),
			itemIDsByProb: map[string][]string{"two-sum": {"p6"}},
		}, freeSetGuest)
		h.SetEntitlementEngine(premiumMemoryEngine(nil))
		return h
	}

	baseline := fetchProblem(t, newHandler(t), "/api/content/problems/two-sum")
	assertProblemReadTier(t, baseline, "honest request")
	if baseline.Unlock.MinPlan != "free" || !baseline.Unlock.RequiresAuth {
		t.Fatalf("unlock hint=%+v want min_plan=free requires_auth=true", baseline.Unlock)
	}

	forged := []struct {
		name   string
		itemID string
	}{
		{name: "free-rank item id", itemID: "p1"},
		{name: "reading id", itemID: "r1"},
		{name: "garbage id", itemID: "bogus"},
		{name: "rank-0 id of a different problem", itemID: "q1"},
	}
	for _, tc := range forged {
		t.Run(tc.name, func(t *testing.T) {
			got := fetchProblem(t, newHandler(t), "/api/content/problems/two-sum?itemId="+tc.itemID)
			assertProblemReadTier(t, got, tc.name)
			if !reflect.DeepEqual(got, baseline) {
				t.Fatalf("%s: forged id changed the response\n got=%+v\nwant=%+v", tc.name, got, baseline)
			}
		})
	}
}

func problemRef(id string) *string { return &id }

// multiPlacementCourses places problem "multi" at rank 0 in topic A (free
// slot) and past the allotment in topic B (reference bank). One legitimately
// free placement must keep the problem free — in the problem GET and on the
// painted catalog card alike. Every other item links its own single-placement
// problem; a5 (past the allotment) is the single-placement positionally-premium
// control.
func multiPlacementCourses() []ContentCourse {
	return []ContentCourse{{
		ID: "course-m", Title: "Course M",
		Topics: []ContentTopic{
			{
				ID: "topic-a", Title: "Topic A",
				Items: []ContentItem{
					{ID: "a0", Kind: "problem", Title: "A0", ProblemID: problemRef("multi")},
					{ID: "a1", Kind: "problem", Title: "A1", ProblemID: problemRef("prob-a1")},
					{ID: "a2", Kind: "problem", Title: "A2", ProblemID: problemRef("prob-a2")},
					{ID: "a3", Kind: "problem", Title: "A3", ProblemID: problemRef("prob-a3")},
					{ID: "a4", Kind: "problem", Title: "A4", ProblemID: problemRef("prob-a4")},
					{ID: "a5", Kind: "problem", Title: "A5", ProblemID: problemRef("prob-a5")},
				},
			},
			{
				ID: "topic-b", Title: "Topic B",
				Items: []ContentItem{
					{ID: "b0", Kind: "problem", Title: "B0", ProblemID: problemRef("prob-b0")},
					{ID: "b1", Kind: "problem", Title: "B1", ProblemID: problemRef("prob-b1")},
					{ID: "b2", Kind: "problem", Title: "B2", ProblemID: problemRef("prob-b2")},
					{ID: "b3", Kind: "problem", Title: "B3", ProblemID: problemRef("prob-b3")},
					{ID: "b4", Kind: "problem", Title: "B4", ProblemID: problemRef("prob-b4")},
					{ID: "b5", Kind: "problem", Title: "B5", ProblemID: problemRef("multi")},
				},
			},
		},
	}}
}

func TestMultiPlacementFreeSlotKeepsProblemFree(t *testing.T) {
	useLegacyPositionalInDevelopment(t)
	for _, query := range []string{"", "?itemId=a0", "?itemId=b5"} {
		t.Run("query="+query, func(t *testing.T) {
			t.Cleanup(invalidateCatalogCache)
			invalidateCatalogCache()
			problem := premiumProblemForTest()
			problem.ID = "multi"
			h := NewHandler(&stubStore{
				courses:       multiPlacementCourses(),
				problem:       problem,
				itemIDsByProb: map[string][]string{"multi": {"a0", "b5"}},
			}, freeSetFree)
			h.SetEntitlementEngine(premiumMemoryEngine(nil))

			got := fetchProblem(t, h, "/api/content/problems/multi"+query)
			if got.Locked {
				t.Fatalf("problem with a free-rank placement must stay free (unlock=%+v)", got.Unlock)
			}
			if got.Narrative == "" || got.Solutions == nil {
				t.Fatal("free problem must keep narrative and solutions")
			}
		})
	}
}

// The painted catalog must agree with the problem GET: the reference-bank
// CARD of a multi-placement problem (b5, past the allotment, but problem
// "multi" also sits at free rank 0 as a0) is unlocked for an anonymous user,
// while single-placement cards past the allotment stay positionally locked.
func TestMultiPlacementCatalogCardMatchesProblemGet(t *testing.T) {
	useLegacyPositionalInDevelopment(t)
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	h := NewHandler(&stubStore{courses: multiPlacementCourses()}, stubAuth{})
	h.SetEntitlementEngine(premiumMemoryEngine(nil))

	items := catalogItemsByID(fetchCatalog(t, h))
	wantLocked := map[string]bool{
		"a0": false,
		"a1": true, "a2": true, "a3": true, "a4": true,
		"a5": true, // single-placement past allotment: positionally premium
		"b0": false,
		"b1": true, "b2": true, "b3": true, "b4": true,
		"b5": false, // reference-bank card of a problem with a free-rank placement
	}
	for id, want := range wantLocked {
		it, ok := items[id]
		if !ok {
			t.Fatalf("item %s missing from catalog", id)
		}
		if it.Locked != want {
			t.Fatalf("item %s locked=%v want %v (unlock=%+v)", id, it.Locked, want, it.Unlock)
		}
	}
}

// An explicit billing.paywalls row on any placement carries authored intent:
// its lock wins even when another placement sits in a free positional slot.
func TestExplicitRowLockWinsOverFreeRankPlacement(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	h := NewHandler(&stubStore{
		courses:       positionalTestCourses(),
		problem:       premiumProblemForTest(),
		itemIDsByProb: map[string][]string{"two-sum": {"p1", "p3"}},
	}, freeSetGuest)
	h.SetEntitlementEngine(premiumMemoryEngine([]entitlement.Paywall{{
		RefType: "item", RefID: "p3",
		RequiredEntitlement: entitlementkit.FlagPremiumContent, Preview: false,
	}}))

	got := fetchProblem(t, h, "/api/content/problems/two-sum")
	assertProblemLockedStripped(t, got, "explicit row lock")
	// Signing in now clears explicit problem rows too.
	if !got.Unlock.RequiresAuth {
		t.Fatalf("explicit problem denial must prompt sign-in: %+v", got.Unlock)
	}
}
