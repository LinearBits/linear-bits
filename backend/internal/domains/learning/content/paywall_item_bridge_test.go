package content

import (
	"context"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// The ID-only bridges (prep plans, memory rooms, AI grounding, grade keys)
// answer "is this catalog item locked for this viewer" without owning the
// content row. They must reach the same verdict as the catalog read path, which
// means every probe they build has to carry the course, topic and problem ids the
// gate reads. A probe that forgets the problem id is read by accountHoldsProblem
// as "no problem behind this item, nothing to charge" and opens it — for every
// signed-in account, on every problem, under an active token meter.

func bridgeProblemID(id string) *string { return &id }

func bridgeCourses() []ContentCourse {
	// Items carry their own course and topic ids, as rows from the repository do;
	// the catalog read path walls an item through those fields.
	item := func(id, kind, title, topicID string, problemID *string) ContentItem {
		return ContentItem{
			ID: id, Kind: kind, Title: title, CourseID: "course-1", TopicID: topicID, ProblemID: problemID,
		}
	}
	return []ContentCourse{{
		ID: "course-1", Title: "Course",
		Topics: []ContentTopic{
			{ID: "topic-1", Title: "Free topic", Items: []ContentItem{
				item("r1", "reading", "Intro", "topic-1", nil),
				item("p1", problemItemKind, "Curated", "topic-1", bridgeProblemID("prob-1")),
				item("p2", problemItemKind, "Paid", "topic-1", bridgeProblemID("prob-2")),
				item("p3", problemItemKind, "Token granted", "topic-1", bridgeProblemID("prob-3")),
			}},
			{ID: "topic-2", Title: "Premium topic", Items: []ContentItem{
				item("r2", "reading", "Premium reading", "topic-2", nil),
			}},
		},
	}}
}

// bridgeEngine is the shipped economy in miniature: problem_unlock is an active,
// priced action (so the meter is on), Pro holds premium_content, the free plan
// holds one token-funded grant, and topic-2 is walled by a topic-level row.
func bridgeEngine() *entitlement.Engine {
	return entitlement.NewMemoryEngineWithPaywallsAndTokenPrices(
		[]entitlement.Paywall{{
			RefType: "topic", RefID: "topic-2", RequiredEntitlement: entitlementkit.FlagPremiumContent,
		}},
		[]entitlement.GrantRule{
			{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPremiumContent},
			{
				SourceKind: entitlement.RuleSourcePlan, SourceID: "free",
				ContentRefType: entitlementkit.TokenTargetProblem, ContentRefID: "prob-3",
			},
		},
		map[string]entitlement.EntitlementDef{
			entitlementkit.FlagPremiumContent: {Key: entitlementkit.FlagPremiumContent, Kind: "flag", Active: true},
			entitlementkit.FlagLearn:          {Key: entitlementkit.FlagLearn, Kind: "flag", Active: true},
		},
		[]entitlement.TokenPrice{{
			ActionKey:  entitlementkit.TokenActionProblemUnlock,
			TargetKind: entitlementkit.TokenTargetProblem,
			Cost:       1, DisplayName: "Open a problem",
		}},
	)
}

func bridgeHandler(t *testing.T, auth stubAuth) *Handler {
	t.Helper()
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	h := NewHandler(&stubStore{courses: bridgeCourses()}, auth)
	h.SetEntitlementEngine(bridgeEngine())
	h.SetFreeSet(&stubFreeSet{active: true, ids: []string{"p1"}, tasteCount: 1})
	return h
}

func TestItemsLockedForProfileIDsChargesSignedInAccountsUnderTheMeter(t *testing.T) {
	ctx := context.Background()
	ids := []string{"r1", "p1", "p2", "p3", "r2", "not-in-the-catalog"}

	cases := []struct {
		name string
		auth stubAuth
		want map[string]bool
	}{
		{
			// p2 is the regression: uncurated, not granted, meter on. The probe used
			// to lose its problem id and read as free.
			name: "free account owes a token for an uncurated problem",
			auth: freeSetFree,
			want: map[string]bool{
				"r1": false, "p1": false, "p2": true, "p3": false, "r2": true, "not-in-the-catalog": true,
			},
		},
		{
			// p3 stays open: the test models its token grant as a free-plan rule,
			// and a guest resolves to the free plan.
			name: "guest is held to the curated taste window",
			auth: freeSetGuest,
			want: map[string]bool{
				"r1": false, "p1": false, "p2": true, "p3": false, "r2": true, "not-in-the-catalog": true,
			},
		},
		{
			name: "pro opens everything it can name",
			auth: freeSetPro,
			want: map[string]bool{
				"r1": false, "p1": false, "p2": false, "p3": false, "r2": false, "not-in-the-catalog": true,
			},
		},
		{
			name: "admin bypasses every gate it can name",
			auth: freeSetAdmin,
			want: map[string]bool{
				"r1": false, "p1": false, "p2": false, "p3": false, "r2": false, "not-in-the-catalog": true,
			},
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			h := bridgeHandler(t, tc.auth)
			got := h.ItemsLockedForProfileIDs(ctx, tc.auth.profile, ids)
			for _, id := range ids {
				if got[id] != tc.want[id] {
					t.Errorf("%s: locked=%v, want %v (full verdict %v)", id, got[id], tc.want[id], got)
				}
			}
		})
	}
}

// The catalog read path and the bridge must agree for every item and viewer, or
// a plan row can show "open" next to a card that says "locked".
func TestItemsLockedForProfileIDsAgreesWithTheCatalogCards(t *testing.T) {
	ctx := context.Background()
	for _, auth := range []stubAuth{freeSetGuest, freeSetFree, freeSetPro, freeSetAdmin} {
		h := bridgeHandler(t, auth)
		cards := catalogItemsByID(fetchCatalog(t, h))
		ids := make([]string, 0, len(cards))
		for id := range cards {
			ids = append(ids, id)
		}
		verdicts := h.ItemsLockedForProfileIDs(ctx, auth.profile, ids)
		for id, card := range cards {
			if verdicts[id] != card.Locked {
				t.Errorf("%s: bridge says locked=%v, catalog card says locked=%v", id, verdicts[id], card.Locked)
			}
		}
	}
}

func TestItemLockedForProfileKeepsTheCallersTopicAndProblem(t *testing.T) {
	ctx := context.Background()
	h := bridgeHandler(t, freeSetFree)
	items := catalogItemsByID(fetchCatalog(t, h))

	// The caller (AI grounding, grade keys) holds the full item. Handing it to
	// the gate must not shed the problem id or the topic that walls a reading.
	paid := items["p2"]
	if !h.ItemLockedForProfile(ctx, freeSetFree.profile, &ContentItem{
		ID: paid.ID, Kind: paid.Kind, CourseID: "course-1", TopicID: "topic-1", ProblemID: paid.ProblemID,
	}) {
		t.Fatal("a free account must owe a token for an uncurated problem")
	}
	granted := items["p3"]
	if h.ItemLockedForProfile(ctx, freeSetFree.profile, &ContentItem{
		ID: granted.ID, Kind: granted.Kind, CourseID: "course-1", TopicID: "topic-1", ProblemID: granted.ProblemID,
	}) {
		t.Fatal("the token that was spent on this problem must open it")
	}
	if !h.ItemLockedForProfile(ctx, freeSetFree.profile, &ContentItem{
		ID: "r2", Kind: "reading", CourseID: "course-1", TopicID: "topic-2",
	}) {
		t.Fatal("a topic-level paywall row must wall a reading inside that topic")
	}
	if h.ItemLockedForProfile(ctx, freeSetPro.profile, &ContentItem{
		ID: "r2", Kind: "reading", CourseID: "course-1", TopicID: "topic-2",
	}) {
		t.Fatal("pro must open the premium topic")
	}
}

func TestItemsLockedForProfileCompletesProbesFromTheCatalog(t *testing.T) {
	ctx := context.Background()
	h := bridgeHandler(t, freeSetFree)
	// Callers only know id -> kind (PublicItemKindsByIDs); the catalog supplies
	// the problem and the topic.
	got := h.ItemsLockedForProfile(ctx, freeSetFree.profile, map[string]string{
		"p1": problemItemKind, "p2": problemItemKind, "p3": problemItemKind, "r1": "reading", "r2": "reading",
	})
	want := map[string]bool{"p1": false, "p2": true, "p3": false, "r1": false, "r2": true}
	for id, locked := range want {
		if got[id] != locked {
			t.Errorf("%s: locked=%v, want %v (full verdict %v)", id, got[id], locked, got)
		}
	}
}

// With no catalog to name the problem behind a problem-kind item, the answer is
// "locked", not "nothing to charge".
func TestItemsLockedForProfileFailsClosedWhenTheProblemCannotBeNamed(t *testing.T) {
	ctx := context.Background()
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	h := &Handler{}
	h.SetEntitlementEngine(bridgeEngine())
	got := h.ItemsLockedForProfile(ctx, freeSetFree.profile, map[string]string{
		"p2": problemItemKind, "r1": "reading",
	})
	if !got["p2"] {
		t.Fatalf("an unresolvable problem must stay locked, got %v", got)
	}
	if got["r1"] {
		t.Fatalf("a reading with no paywall row stays open, got %v", got)
	}
}
