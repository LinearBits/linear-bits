package content

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func positionalTestCourses() []ContentCourse {
	body := json.RawMessage(`{"secret":"lesson"}`)
	return []ContentCourse{{
		ID: "course-1", Title: "Course",
		Topics: []ContentTopic{
			{
				ID: "topic-1", Title: "Topic One",
				Items: []ContentItem{
					{ID: "r1", Kind: "reading", Title: "Intro", LessonBody: body},
					{ID: "p1", Kind: "problem", Title: "Problem 1"},
					{ID: "p2", Kind: "problem", Title: "Problem 2"},
					{ID: "r2", Kind: "reading", Title: "Recap", LessonBody: body},
					{ID: "p3", Kind: "problem", Title: "Problem 3"},
					{ID: "p4", Kind: "problem", Title: "Problem 4"},
					{ID: "p5", Kind: "problem", Title: "Problem 5"},
					{ID: "p6", Kind: "problem", Title: "Problem 6", LessonBody: body},
					{ID: "z1", Kind: "quiz", Title: "Checkpoint"},
				},
			},
			{
				ID: "topic-2", Title: "Topic Two",
				Items: []ContentItem{
					{ID: "q1", Kind: "problem", Title: "Problem 7"},
					{ID: "q2", Kind: "problem", Title: "Problem 8"},
					{ID: "q3", Kind: "problem", Title: "Problem 9"},
					{ID: "q4", Kind: "problem", Title: "Problem 10"},
					{ID: "q5", Kind: "problem", Title: "Problem 11"},
					{ID: "q6", Kind: "problem", Title: "Problem 12", LessonBody: body},
				},
			},
		},
	}}
}

// openCatalogEngine is a configured entitlement engine with no paywalls. Use it
// in catalog/item tests that are not about gating so a missing engine cannot
// silently strip lesson bodies.
func openCatalogEngine() *entitlement.Engine {
	return entitlement.NewMemoryEngine(nil, nil, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagLearn: {Key: entitlementkit.FlagLearn, Kind: "flag"},
	})
}

func withOpenCatalogEngine(h *Handler) *Handler {
	h.SetEntitlementEngine(openCatalogEngine())
	return h
}

func premiumMemoryEngine(paywalls []entitlement.Paywall, extraRules ...entitlement.GrantRule) *entitlement.Engine {
	rules := append([]entitlement.GrantRule{
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPremiumContent},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagProblemScenes},
	}, extraRules...)
	return entitlement.NewMemoryEngine(paywalls, rules, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagPremiumContent: {Key: entitlementkit.FlagPremiumContent, Kind: "flag"},
		entitlementkit.FlagProblemScenes:  {Key: entitlementkit.FlagProblemScenes, Kind: "flag"},
		entitlementkit.FlagLearn:          {Key: entitlementkit.FlagLearn, Kind: "flag"},
	})
}

func fetchCatalog(t *testing.T, h *Handler) []ContentCourse {
	t.Helper()
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/catalog", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var courses []ContentCourse
	if err := json.Unmarshal(rec.Body.Bytes(), &courses); err != nil {
		t.Fatal(err)
	}
	return courses
}

func catalogItemsByID(courses []ContentCourse) map[string]ContentItem {
	out := map[string]ContentItem{}
	for _, c := range courses {
		for _, tp := range c.Topics {
			for _, it := range tp.Items {
				out[it.ID] = it
			}
		}
	}
	return out
}

func useLegacyPositionalInDevelopment(t *testing.T) {
	t.Helper()
	t.Setenv("APP_ENV", "development")
	t.Setenv("GO_ENV", "")
	t.Setenv("ENVIRONMENT", "")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
}

func TestPositionalFreeTierGatesProblemsPerTopic(t *testing.T) {
	useLegacyPositionalInDevelopment(t)
	cases := []struct {
		name       string
		auth       stubAuth
		wantLocked map[string]bool
	}{
		{
			name: "guest locks second-plus problems per topic",
			auth: stubAuth{},
			wantLocked: map[string]bool{
				"p2": true, "p3": true, "p4": true, "p5": true, "p6": true,
				"q2": true, "q3": true, "q4": true, "q5": true, "q6": true,
			},
		},
		{
			name: "anonymous session profile is still a guest",
			auth: stubAuth{profile: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000009", IsAnonymous: true,
			}},
			wantLocked: map[string]bool{
				"p2": true, "p3": true, "p4": true, "p5": true, "p6": true,
				"q2": true, "q3": true, "q4": true, "q5": true, "q6": true,
			},
		},
		{
			name: "signed-in free account opens every problem",
			auth: stubAuth{profile: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none",
			}},
			wantLocked: map[string]bool{},
		},
		{
			name: "lapsed pro keeps every problem free",
			auth: stubAuth{profile: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000001", PlanID: "pro", SubscriptionStatus: "canceled",
			}},
			wantLocked: map[string]bool{},
		},
		{
			name: "active pro unlocks everything",
			auth: stubAuth{profile: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000002", PlanID: "pro", SubscriptionStatus: "active",
			}},
			wantLocked: map[string]bool{},
		},
		{
			name: "admin unlocks everything",
			auth: stubAuth{profile: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000003", IsAdmin: true,
			}},
			wantLocked: map[string]bool{},
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Cleanup(invalidateCatalogCache)
			invalidateCatalogCache()
			h := NewHandler(&stubStore{courses: positionalTestCourses()}, tc.auth)
			h.SetEntitlementEngine(premiumMemoryEngine(nil))

			items := catalogItemsByID(fetchCatalog(t, h))
			for _, id := range []string{
				"r1", "p1", "p2", "r2", "p3", "p4", "p5", "p6", "z1",
				"q1", "q2", "q3", "q4", "q5", "q6",
			} {
				it, ok := items[id]
				if !ok {
					t.Fatalf("item %s missing from catalog", id)
				}
				if it.Locked != tc.wantLocked[id] {
					t.Fatalf("item %s locked=%v want %v", id, it.Locked, tc.wantLocked[id])
				}
				if !tc.wantLocked[id] {
					continue
				}
				if it.Unlock.RequiredEntitlement != entitlementkit.FlagPremiumContent {
					t.Fatalf("item %s unlock entitlement=%q want %q", id, it.Unlock.RequiredEntitlement, entitlementkit.FlagPremiumContent)
				}
				if it.Unlock.MinPlan != "free" {
					t.Fatalf("item %s unlock min_plan=%q want free", id, it.Unlock.MinPlan)
				}
				if !it.Unlock.RequiresAuth {
					t.Fatalf("item %s unlock requires_auth=false want true", id)
				}
				if it.Unlock.Preview {
					t.Fatalf("item %s should not be preview", id)
				}
				if it.LessonBody != nil {
					t.Fatalf("item %s locked but LessonBody kept: %s", id, it.LessonBody)
				}
			}
			// Readings keep their bodies for everyone: never position-locked.
			if items["r1"].LessonBody == nil || items["r2"].LessonBody == nil {
				t.Fatal("reading LessonBody must survive positional gating")
			}
		})
	}
}

func TestExplicitPaywallRowOverridesPositionalRule(t *testing.T) {
	useLegacyPositionalInDevelopment(t)
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()

	// p6 (past the free allotment) carries an explicit row satisfied by the
	// free plan's learn flag, so the positional premium gate must not apply
	// to it. q6 (also past the allotment, no explicit row) stays positionally
	// locked.
	h := NewHandler(&stubStore{courses: positionalTestCourses()}, stubAuth{})
	h.SetEntitlementEngine(premiumMemoryEngine(
		[]entitlement.Paywall{{
			RefType: "item", RefID: "p6", RequiredEntitlement: entitlementkit.FlagLearn, Preview: false,
		}},
		entitlement.GrantRule{SourceKind: entitlement.RuleSourcePlan, SourceID: "free", EntitlementKey: entitlementkit.FlagLearn},
	))

	items := catalogItemsByID(fetchCatalog(t, h))
	if items["p6"].Locked {
		t.Fatal("explicit paywall row must take precedence over the positional rule")
	}
	if !items["q6"].Locked {
		t.Fatal("q6 has no explicit row and must stay positionally locked")
	}
}

func TestItemDetailPositionalGate(t *testing.T) {
	useLegacyPositionalInDevelopment(t)
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()

	body := json.RawMessage(`{"secret":"lesson"}`)
	h := NewHandler(&stubStore{
		courses: positionalTestCourses(),
		item: publishedContentItemForTest(&ContentItem{
			ID: "p6", Kind: "problem", Title: "Problem 6", LessonBody: body,
		}),
	}, stubAuth{})
	h.SetEntitlementEngine(premiumMemoryEngine(nil))

	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/items/p6", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var got ContentItem
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if !got.Locked || got.LessonBody != nil {
		t.Fatalf("guest item detail: locked=%v body=%s want locked with stripped body", got.Locked, got.LessonBody)
	}
	if got.Unlock.RequiredEntitlement != entitlementkit.FlagPremiumContent ||
		got.Unlock.MinPlan != "free" || !got.Unlock.RequiresAuth {
		t.Fatalf("unexpected unlock hint: %+v", got.Unlock)
	}
}

func TestItemDetailPositionalGateClearsWhenSignedIn(t *testing.T) {
	useLegacyPositionalInDevelopment(t)
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()

	body := json.RawMessage(`{"secret":"lesson"}`)
	h := NewHandler(&stubStore{
		courses: positionalTestCourses(),
		item: publishedContentItemForTest(&ContentItem{
			ID: "p6", Kind: "problem", Title: "Problem 6", LessonBody: body,
		}),
	}, stubAuth{profile: &identitykit.Profile{
		ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none",
	}})
	h.SetEntitlementEngine(premiumMemoryEngine(nil))

	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/items/p6", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var got ContentItem
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.Locked || got.LessonBody == nil {
		t.Fatalf("signed-in free item detail: locked=%v body=%s want open with body", got.Locked, got.LessonBody)
	}
	if got.Unlock != (entitlementkit.UnlockHint{}) {
		t.Fatalf("signed-in free item must not carry an upgrade hint: %+v", got.Unlock)
	}
}

func TestProblemDetailPositionalGate(t *testing.T) {
	useLegacyPositionalInDevelopment(t)
	problem := func() *ContentProblem {
		return &ContentProblem{
			ID: "two-sum", Title: "Two Sum", Difficulty: "Easy",
			Narrative: "secret narrative",
			Solutions: []ContentSolution{{Language: "go", Code: "func(){}", IsPrimary: true}},
			Quiz:      []ContentQuestion{{ID: "q1", Prompt: "p", Choices: []ContentChoice{{Label: "a", IsCorrect: true}}}},
		}
	}
	cases := []struct {
		name       string
		auth       stubAuth
		itemID     string
		wantLocked bool
	}{
		{name: "guest second problem requires sign-in", auth: stubAuth{}, itemID: "p2", wantLocked: true},
		{name: "free account second problem opens", auth: freeSetFree, itemID: "p2", wantLocked: false},
		{name: "free account, first problem item stays free", auth: freeSetFree, itemID: "p1", wantLocked: false},
		{name: "free account fifth problem opens", auth: freeSetFree, itemID: "p5", wantLocked: false},
		{
			name: "signed-in free account opens past-allotment problem",
			auth: stubAuth{profile: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none",
			}},
			itemID: "p6", wantLocked: false,
		},
		{
			name: "active pro unlocked",
			auth: stubAuth{profile: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000002", PlanID: "pro", SubscriptionStatus: "active",
			}},
			itemID: "p6", wantLocked: false,
		},
		{
			name: "admin unlocked",
			auth: stubAuth{profile: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000003", IsAdmin: true,
			}},
			itemID: "p6", wantLocked: false,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Cleanup(invalidateCatalogCache)
			invalidateCatalogCache()
			h := NewHandler(&stubStore{
				courses:       positionalTestCourses(),
				problem:       problem(),
				itemIDsByProb: map[string][]string{"two-sum": {tc.itemID}},
			}, tc.auth)
			h.SetEntitlementEngine(premiumMemoryEngine(nil))

			mux := http.NewServeMux()
			h.Register(mux)
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/problems/two-sum", nil))
			if rec.Code != http.StatusOK {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
			var got ContentProblem
			if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
				t.Fatal(err)
			}
			if got.Locked != tc.wantLocked {
				t.Fatalf("locked=%v want %v", got.Locked, tc.wantLocked)
			}
			if tc.wantLocked {
				assertProblemReadTier(t, got, tc.name)
				if got.Unlock.RequiredEntitlement != entitlementkit.FlagPremiumContent ||
					got.Unlock.MinPlan != "free" || !got.Unlock.RequiresAuth {
					t.Fatalf("unlock hint=%+v", got.Unlock)
				}
			} else if got.Narrative == "" {
				t.Fatal("unlocked problem must keep narrative")
			}
		})
	}
}

// failingCatalogStore simulates a transient catalog-query failure so the
// positional gate's fail-closed path can be exercised.
type failingCatalogStore struct{ *stubStore }

func (s *failingCatalogStore) ContentCatalog(context.Context) ([]ContentCourse, error) {
	return nil, errors.New("catalog query failed")
}

// Catalog rank availability cannot limit signed-in core problem access.
func TestPositionalGateFailsClosedOnCatalogLoadError(t *testing.T) {
	useLegacyPositionalInDevelopment(t)
	proAuth := stubAuth{profile: &identitykit.Profile{
		ID: "00000000-0000-0000-0000-000000000002", PlanID: "pro", SubscriptionStatus: "active",
	}}
	adminAuth := stubAuth{profile: &identitykit.Profile{
		ID: "00000000-0000-0000-0000-000000000003", IsAdmin: true,
	}}

	freeAuth := stubAuth{profile: &identitykit.Profile{
		ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none",
	}}

	t.Run("item detail", func(t *testing.T) {
		cases := []struct {
			name       string
			auth       stubAuth
			wantLocked bool
		}{
			{name: "guest locked", auth: stubAuth{}, wantLocked: true},
			{name: "signed-in free open", auth: freeAuth, wantLocked: false},
			{name: "active pro unlocked", auth: proAuth, wantLocked: false},
			{name: "admin unlocked", auth: adminAuth, wantLocked: false},
		}
		for _, tc := range cases {
			t.Run(tc.name, func(t *testing.T) {
				t.Cleanup(invalidateCatalogCache)
				invalidateCatalogCache()
				body := json.RawMessage(`{"secret":"lesson"}`)
				h := NewHandler(&failingCatalogStore{&stubStore{
					item: publishedContentItemForTest(&ContentItem{
						ID: "p3", Kind: "problem", Title: "Problem 3", LessonBody: body,
					}),
				}}, tc.auth)
				h.SetEntitlementEngine(premiumMemoryEngine(nil))

				mux := http.NewServeMux()
				h.Register(mux)
				rec := httptest.NewRecorder()
				mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/items/p3", nil))
				if rec.Code != http.StatusOK {
					t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
				}
				var got ContentItem
				if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
					t.Fatal(err)
				}
				if got.Locked != tc.wantLocked {
					t.Fatalf("locked=%v want %v", got.Locked, tc.wantLocked)
				}
				if tc.wantLocked {
					if got.LessonBody != nil {
						t.Fatalf("locked item leaked LessonBody: %s", got.LessonBody)
					}
					if got.Unlock.RequiredEntitlement != entitlementkit.FlagPremiumContent {
						t.Fatalf("unlock hint=%+v", got.Unlock)
					}
				} else if got.LessonBody == nil {
					t.Fatal("unlocked item must keep LessonBody")
				}
			})
		}
	})

	t.Run("problem detail", func(t *testing.T) {
		cases := []struct {
			name       string
			auth       stubAuth
			wantLocked bool
		}{
			{name: "signed-in free open", auth: freeAuth, wantLocked: false},
			{name: "active pro unlocked", auth: proAuth, wantLocked: false},
			{name: "admin unlocked", auth: adminAuth, wantLocked: false},
		}
		for _, tc := range cases {
			t.Run(tc.name, func(t *testing.T) {
				t.Cleanup(invalidateCatalogCache)
				invalidateCatalogCache()
				h := NewHandler(&failingCatalogStore{&stubStore{
					problem: &ContentProblem{
						ID: "two-sum", Title: "Two Sum",
						Narrative: "secret narrative",
						Solutions: []ContentSolution{{Language: "go", Code: "func(){}", IsPrimary: true}},
					},
					itemIDsByProb: map[string][]string{"two-sum": {"p3"}},
				}}, tc.auth)
				h.SetEntitlementEngine(premiumMemoryEngine(nil))

				mux := http.NewServeMux()
				h.Register(mux)
				rec := httptest.NewRecorder()
				mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/problems/two-sum", nil))
				if rec.Code != http.StatusOK {
					t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
				}
				var got ContentProblem
				if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
					t.Fatal(err)
				}
				if got.Locked != tc.wantLocked {
					t.Fatalf("locked=%v want %v (unlock=%+v)", got.Locked, tc.wantLocked, got.Unlock)
				}
				if tc.wantLocked {
					// The outage degrades to the read tier, not to an open
					// problem: reading is free for everyone now, and the
					// solutions, quiz, complexity and hidden tests all stay
					// withheld. Explicit billing.paywalls rows come from the
					// entitlement registry rather than the catalog snapshot, so
					// purchased content is still fully walled here.
					assertProblemReadTier(t, got, tc.name)
				} else if got.Narrative == "" {
					t.Fatal("unlocked problem must keep narrative")
				}
			})
		}
	})
}

// failingPlacementsStore simulates a transient placement-discovery failure
// (PublicItemIDsByProblemID error) and records the includeSecrets flag the
// handler loads the problem with.
type failingPlacementsStore struct {
	*stubStore
	includeSecrets *bool
}

func (s *failingPlacementsStore) PublicItemIDsByProblemID(context.Context, string) ([]string, error) {
	return nil, errors.New("placements query failed")
}

func (s *failingPlacementsStore) PublicItemIDsByProblemIDs(context.Context, []string) (map[string][]string, error) {
	return nil, errors.New("placements query failed")
}

func (s *failingPlacementsStore) ContentProblemByIDWithSecrets(
	_ context.Context,
	_ string,
	includeSecrets bool,
) (*ContentProblem, error) {
	s.includeSecrets = &includeSecrets
	if includeSecrets {
		return s.problem, nil
	}
	clone := *s.problem
	clone.Narrative = ""
	clone.Solutions = nil
	clone.Quiz = nil
	return &clone, nil
}

// A failed publication lookup is an unavailable-content boundary, never an upsell.
func TestPlacementDiscoveryFailureFailsClosed(t *testing.T) {
	useLegacyPositionalInDevelopment(t)
	cases := []struct {
		name        string
		auth        stubAuth
		query       string
		wantLocked  bool
		wantSecrets bool
	}{
		{
			name: "signed-in free denied with client item hint",
			auth: stubAuth{profile: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none",
			}},
			query:      "?itemId=p6",
			wantLocked: true,
		},
		{
			name: "signed-in free denied without client item hint",
			auth: stubAuth{profile: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none",
			}},
			wantLocked: true,
		},
		{
			name: "active pro denied by missing publication lookup",
			auth: stubAuth{profile: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000002", PlanID: "pro", SubscriptionStatus: "active",
			}},
			query:      "?itemId=p6",
			wantLocked: true,
		},
		{
			name: "admin bypasses with secrets",
			auth: stubAuth{profile: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000003", IsAdmin: true,
			}},
			wantSecrets: true,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := &failingPlacementsStore{stubStore: &stubStore{problem: premiumProblemForTest()}}
			h := NewHandler(store, tc.auth)
			h.SetEntitlementEngine(premiumMemoryEngine([]entitlement.Paywall{{
				RefType: "item", RefID: "p6",
				RequiredEntitlement: entitlementkit.FlagPremiumContent, Preview: false,
			}}))

			got := fetchProblem(t, h, "/api/content/problems/two-sum"+tc.query)
			if got.Locked != tc.wantLocked {
				t.Fatalf("locked=%v want %v (unlock=%+v)", got.Locked, tc.wantLocked, got.Unlock)
			}
			if store.includeSecrets == nil {
				t.Fatal("problem was not loaded through the secrets-aware loader")
			}
			if *store.includeSecrets != tc.wantSecrets {
				t.Fatalf("includeSecrets=%v want %v", *store.includeSecrets, tc.wantSecrets)
			}
			if tc.wantLocked {
				if got.Narrative != "" || got.Solutions != nil || got.Quiz != nil {
					t.Fatalf("locked problem leaked bodies: narrative=%q solutions=%v quiz=%v",
						got.Narrative, got.Solutions, got.Quiz)
				}
				if got.Unlock != (entitlementkit.UnlockHint{}) {
					t.Fatalf("unavailable problem must not carry an upgrade hint: %+v", got.Unlock)
				}
			}
			if tc.wantSecrets && got.Narrative == "" {
				t.Fatal("bypass viewer must keep the narrative")
			}
		})
	}
}

// Parity guard: freeProblemsPerTopic must stay in lockstep with its TS mirror
// FREE_PROBLEMS_PER_TOPIC in linear-bits/web/src/content/catalogLock.ts:16.
// The frontend applies that constant when running on a bundled/static catalog,
// so silent drift changes which problems guests can open.
func TestFreeProblemsPerTopicMatchesTSMirror(t *testing.T) {
	if freeProblemsPerTopic != 1 {
		t.Fatalf("freeProblemsPerTopic=%d want 1 — update linear-bits/web/src/content/catalogLock.ts:16 (FREE_PROBLEMS_PER_TOPIC) in the same change", freeProblemsPerTopic)
	}
}

// An item missing from a successfully loaded rank map is a topic-less
// placement (topic_id-null case) and must stay ungated — only a LOAD FAILURE
// fails closed.
func TestLoadedRankMapAbsentItemStaysFree(t *testing.T) {
	useLegacyPositionalInDevelopment(t)
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	body := json.RawMessage(`{"secret":"lesson"}`)
	h := NewHandler(&stubStore{
		courses: positionalTestCourses(),
		item: publishedContentItemForTest(&ContentItem{
			ID: "orphan", Kind: "problem", Title: "Standalone", LessonBody: body,
		}),
	}, stubAuth{})
	h.SetEntitlementEngine(premiumMemoryEngine(nil))

	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/items/orphan", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var got ContentItem
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.Locked || got.LessonBody == nil {
		t.Fatalf("topic-less item must stay free: locked=%v body=%s", got.Locked, got.LessonBody)
	}
}
