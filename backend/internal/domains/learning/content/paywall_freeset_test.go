package content

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// stubFreeSet is the curated free-practice list in test form. It mirrors what
// *freeaccess.Service answers, including the rule that Rank/GuestPracticeable
// report membership while Active reports policy.
type stubFreeSet struct {
	active     bool
	ids        []string
	tasteCount int
	// ruleFree is the category-rule matcher, keyed "<courseID>/<difficulty>".
	ruleFree    map[string]bool
	guestRules  bool
	keepStarter bool
}

func (s *stubFreeSet) Active(context.Context) bool {
	return s.active && (len(s.ids) > 0 || len(s.ruleFree) > 0)
}

func (s *stubFreeSet) RuleFree(_ context.Context, courseID, difficulty string) bool {
	return s.ruleFree[courseID+"/"+difficulty]
}

func (s *stubFreeSet) RulesExtendToGuests(context.Context) bool { return s.guestRules }

func (s *stubFreeSet) KeepStarterProblems(context.Context) bool { return s.keepStarter }

func (s *stubFreeSet) Rank(_ context.Context, itemID string) int {
	for i, id := range s.ids {
		if id == itemID {
			return i
		}
	}
	return -1
}

func (s *stubFreeSet) GuestPracticeable(ctx context.Context, itemID string) bool {
	if !s.Active(ctx) || s.tasteCount <= 0 {
		return false
	}
	rank := s.Rank(ctx, itemID)
	return rank >= 0 && rank < s.tasteCount
}

// curatedSet is the shape the product ships: an authored list whose first entry
// is the guest taste problem. p1/p4/q3 deliberately span topics and deliberately
// are NOT the positionally-first items, so any test that still passes under the
// old rank rule would be a false green.
func curatedSet() *stubFreeSet {
	return &stubFreeSet{active: true, ids: []string{"p4", "p1", "q3"}, tasteCount: 1}
}

func fetchContentItem(t *testing.T, h *Handler, path string) ContentItem {
	t.Helper()
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("%s status=%d body=%s", path, rec.Code, rec.Body.String())
	}
	var got ContentItem
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	return got
}

func freeSetHandler(t *testing.T, set FreeSet, auth stubAuth) *Handler {
	t.Helper()
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	h := NewHandler(&stubStore{courses: positionalTestCourses()}, auth)
	h.SetEntitlementEngine(premiumMemoryEngine(nil))
	h.SetFreeSet(set)
	return h
}

var (
	freeSetGuest = stubAuth{}
	freeSetFree  = stubAuth{profile: &identitykit.Profile{
		ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none",
	}}
	freeSetPro = stubAuth{profile: &identitykit.Profile{
		ID: "00000000-0000-0000-0000-000000000002", PlanID: "pro", SubscriptionStatus: "active",
	}}
	freeSetAdmin = stubAuth{profile: &identitykit.Profile{
		ID: "00000000-0000-0000-0000-000000000003", IsAdmin: true,
	}}
)

func freeLearningContentEngine() *entitlement.Engine {
	return entitlement.NewMemoryEngine(nil, nil, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagPersonalization: {
			Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true,
		},
	})
}

func TestPublishedCatalogIsPublicAfterPersonalizationMigration(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	h := NewHandler(&stubStore{courses: positionalTestCourses()}, freeSetGuest)
	h.SetEntitlementEngine(freeLearningContentEngine())
	items := catalogItemsByID(fetchCatalog(t, h))
	for _, id := range []string{"p1", "p4", "q3", "q6"} {
		if items[id].Locked {
			t.Fatalf("published item %s remains locked: %+v", id, items[id].Unlock)
		}
	}
}

func TestPublishedProblemIncludesSolutionsForGuests(t *testing.T) {
	h := NewHandler(&stubStore{problem: fullyPopulatedProblem(), itemIDsByProb: map[string][]string{
		"two-sum": {"published-item"},
	}}, freeSetGuest)
	h.SetEntitlementEngine(freeLearningContentEngine())
	access := h.evaluateProblemAccess(context.Background(), nil, "two-sum", "published-item")
	if access.locked || !access.includeSecrets {
		t.Fatalf("guest published problem must include full learning content: %+v", access)
	}
	got := fetchProblem(t, h, "/api/content/problems/two-sum")
	if got.Locked || len(got.Solutions) != 2 || len(got.SolutionMeta) != 2 || got.Solutions[1].File != "variants/brute.java" || got.SolutionMeta[1].File != "variants/brute.java" || len(got.Quiz) != 1 {
		t.Fatalf("guest published problem must carry full solutions, solutionMeta, and quiz: %+v", got)
	}
	sols := fetchProblemSolutions(t, h, "/api/content/problems/two-sum/solutions")
	if sols.Locked || len(sols.Solutions) != 2 || sols.Solutions[1].File != "variants/brute.java" {
		t.Fatalf("guest /solutions must include every solution: %+v", sols)
	}
}

func TestOpenLibraryForFreeAccountsAndGuestTasterOnNonEasyProblems(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	easyProbID := "two-sum"
	mediumProbID := "three-sum"
	easyItem := publishedContentItemForTest(&ContentItem{
		ID: "easy-item", Kind: problemItemKind, CourseID: "arrays", TopicID: "t1",
		Difficulty: ptr("Easy"), ProblemID: &easyProbID, Title: "Two Sum",
	})
	mediumItem := publishedContentItemForTest(&ContentItem{
		ID: "medium-item", Kind: problemItemKind, CourseID: "arrays", TopicID: "t1",
		Difficulty: ptr("Medium"), ProblemID: &mediumProbID, Title: "3Sum",
	})
	freeSet := &stubFreeSet{
		active:     true,
		ids:        []string{"easy-item"},
		tasteCount: 24,
		ruleFree:   map[string]bool{"arrays/Easy": true},
		guestRules: true,
	}
	engine := entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "free", EntitlementKey: entitlementkit.FlagPremiumContent},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "free", EntitlementKey: entitlementkit.FlagExtraSolutions},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPremiumContent},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPersonalization},
	}, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagPremiumContent:  {Key: entitlementkit.FlagPremiumContent, Kind: "flag", Active: true},
		entitlementkit.FlagExtraSolutions:  {Key: entitlementkit.FlagExtraSolutions, Kind: "flag", Active: true},
		entitlementkit.FlagPersonalization: {Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true},
	})
	newHandler := func(auth stubAuth, problem *ContentProblem) *Handler {
		invalidateCatalogCache()
		h := NewHandler(&stubStore{
			courses: []ContentCourse{{ID: "arrays", Topics: []ContentTopic{{ID: "t1", Items: []ContentItem{*easyItem, *mediumItem}}}}},
			problem: problem,
			itemIDsByProb: map[string][]string{
				easyProbID:   {easyItem.ID},
				mediumProbID: {mediumItem.ID},
			},
		}, auth)
		h.SetEntitlementEngine(engine)
		h.SetFreeSet(freeSet)
		return h
	}

	// Signed-in Free member opens Medium problems AND their full solutions directly.
	memberProb := fullyPopulatedProblem()
	memberProb.ID = mediumProbID
	memberProb.Difficulty = "Medium"
	member := newHandler(freeSetFree, memberProb)
	memberItems := catalogItemsByID(fetchCatalog(t, member))
	if memberItems[easyItem.ID].Locked || memberItems[mediumItem.ID].Locked {
		t.Fatalf("signed-in Free member must open both Easy and Medium items: %+v", memberItems)
	}
	if memberItems[mediumItem.ID].AccessTier != accessTierFree {
		t.Fatalf("Medium item accessTier=%q, want %q", memberItems[mediumItem.ID].AccessTier, accessTierFree)
	}
	gotMember := fetchProblem(t, member, "/api/content/problems/"+mediumProbID)
	if gotMember.Locked || len(gotMember.Solutions) != 2 || len(gotMember.Quiz) != 1 {
		t.Fatalf("signed-in Free member lost Medium problem solutions or quiz: %+v", gotMember)
	}
	if member.ProblemLockedForProfile(context.Background(), freeSetFree.profile, mediumProbID) {
		t.Fatal("signed-in Free member must not be locked on Medium problem writes")
	}

	// Signed-out Guest gets Easy open with full solutions, and Medium as read-only preview prompting free sign-in.
	guestEasy := fullyPopulatedProblem()
	guest := newHandler(freeSetGuest, guestEasy)
	guestItems := catalogItemsByID(fetchCatalog(t, guest))
	if guestItems[easyItem.ID].Locked {
		t.Fatalf("guest Easy item must be open: %+v", guestItems[easyItem.ID])
	}
	if !guestItems[mediumItem.ID].Locked || !guestItems[mediumItem.ID].Unlock.RequiresAuth || guestItems[mediumItem.ID].Unlock.MinPlan != "free" || guestItems[mediumItem.ID].Unlock.Access != entitlementkit.AccessRead {
		t.Fatalf("guest Medium item must serve read-tier sign-in hint: %+v", guestItems[mediumItem.ID].Unlock)
	}
	gotGuestEasy := fetchProblem(t, guest, "/api/content/problems/"+easyProbID)
	if gotGuestEasy.Locked || len(gotGuestEasy.Solutions) != 2 {
		t.Fatalf("guest Easy problem must include full solutions: %+v", gotGuestEasy)
	}
	guestMedium := fullyPopulatedProblem()
	guestMedium.ID = mediumProbID
	guestMedium.Difficulty = "Medium"
	guestMedHandler := newHandler(freeSetGuest, guestMedium)
	gotGuestMed := fetchProblem(t, guestMedHandler, "/api/content/problems/"+mediumProbID)
	if !gotGuestMed.Locked || gotGuestMed.Unlock.Access != entitlementkit.AccessRead || !gotGuestMed.Unlock.RequiresAuth || gotGuestMed.Unlock.MinPlan != "free" {
		t.Fatalf("guest Medium problem must serve read-tier sign-in preview: %+v", gotGuestMed.Unlock)
	}
	if gotGuestMed.Narrative == "" || len(gotGuestMed.Solutions) != 0 {
		t.Fatalf("guest Medium preview must keep narrative and withhold solutions until free sign-in: %+v", gotGuestMed)
	}
	if !guestMedHandler.ProblemLockedForProfile(context.Background(), nil, mediumProbID) {
		t.Fatal("guest Medium problem must remain locked for practice writes")
	}
}

// Legacy item rows still wall guests under free learning (docs/BILLING-ENGINE.md),
// and only guests: the card and the page must agree on both sides.
func TestLegacyItemRowWallsGuestPageLikeItsCard(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	engine := entitlement.NewMemoryEngine([]entitlement.Paywall{
		{RefType: "item", RefID: "p1", RequiredOfferID: "legacy-pack"},
	}, nil, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagPersonalization: {
			Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true,
		},
	})
	newHandler := func(auth stubAuth) *Handler {
		invalidateCatalogCache()
		h := NewHandler(&stubStore{
			courses:       positionalTestCourses(),
			problem:       fullyPopulatedProblem(),
			itemIDsByProb: map[string][]string{"two-sum": {"p1"}},
		}, auth)
		h.SetEntitlementEngine(engine)
		return h
	}

	guest := newHandler(freeSetGuest)
	if card := catalogItemsByID(fetchCatalog(t, guest))["p1"]; !card.Locked {
		t.Fatalf("guest card must stay walled by the item row: %+v", card)
	}
	access := guest.evaluateProblemAccess(context.Background(), nil, "two-sum", "p1")
	if !access.locked || access.includeSecrets {
		t.Fatalf("guest page opened a problem its card locks: %+v", access)
	}
	if got := fetchProblem(t, guest, "/api/content/problems/two-sum?itemId=p1"); !got.Locked || got.Solutions != nil || got.Narrative != "" {
		t.Fatalf("guest page leaked a walled problem: %+v", got)
	}

	member := newHandler(freeSetFree)
	if card := catalogItemsByID(fetchCatalog(t, member))["p1"]; card.Locked {
		t.Fatalf("member card must open (item rows reach guests only): %+v", card)
	}
	access = member.evaluateProblemAccess(context.Background(), freeSetFree.profile, "two-sum", "p1")
	if access.locked || !access.includeSecrets {
		t.Fatalf("member page must open (item rows reach guests only): %+v", access)
	}
}

func TestFreeLearningProblemWithoutPublishedPlacementStaysStripped(t *testing.T) {
	h := NewHandler(&stubStore{problem: fullyPopulatedProblem()}, freeSetGuest)
	h.SetEntitlementEngine(freeLearningContentEngine())
	got := fetchProblem(t, h, "/api/content/problems/two-sum")
	if !got.Locked || got.Narrative != "" || got.Solutions != nil || got.Quiz != nil {
		t.Fatalf("unpublished problem leaked learning content: %+v", got)
	}
}

// The core product rule: membership in the curated list, not position in a
// topic, decides who may practise — and the gate now reaches signed-in free
// accounts, which the positional rule never did.
func TestCuratedFreeSetReplacesPositionalRule(t *testing.T) {
	cases := []struct {
		name       string
		auth       stubAuth
		wantOpen   []string
		wantLocked []string
	}{
		{
			name: "guest practises only the taste problem",
			auth: freeSetGuest,
			// p4 is index 0 of the curated list; p1 and q3 are curated but past
			// the taste window, and everything else is uncurated.
			wantOpen:   []string{"p4"},
			wantLocked: []string{"p1", "p2", "p3", "p5", "p6", "q1", "q2", "q3", "q4"},
		},
		{
			name:     "signed-in free account practises every problem",
			auth:     freeSetFree,
			wantOpen: []string{"p1", "p2", "p3", "p4", "p5", "p6", "q1", "q2", "q3", "q4", "q5", "q6"},
		},
		{
			name:       "pro practises everything",
			auth:       freeSetPro,
			wantOpen:   []string{"p1", "p2", "p3", "p4", "p5", "p6", "q1", "q2", "q3", "q4", "q5", "q6"},
			wantLocked: nil,
		},
		{
			name:       "admin practises everything",
			auth:       freeSetAdmin,
			wantOpen:   []string{"p1", "p2", "p3", "p4", "p5", "p6", "q1", "q2", "q3", "q4", "q5", "q6"},
			wantLocked: nil,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			h := freeSetHandler(t, curatedSet(), tc.auth)
			items := catalogItemsByID(fetchCatalog(t, h))

			for _, id := range tc.wantOpen {
				if items[id].Locked {
					t.Fatalf("item %s locked; want practiceable (unlock=%+v)", id, items[id].Unlock)
				}
			}
			for _, id := range tc.wantLocked {
				it := items[id]
				if !it.Locked {
					t.Fatalf("item %s open; the curated set must bar practice on it", id)
				}
			}
			// Readings and quizzes are never gated by this rule.
			if items["r1"].Locked || items["r2"].Locked || items["z1"].Locked {
				t.Fatal("readings and quizzes must not be practice-gated")
			}
		})
	}
}

// A curated denial is a READ-tier denial: the card keeps what it needs to be
// opened and read (problem id, illustration, gist) and loses the authored
// curriculum (objectives, lesson body).
func TestCuratedDenialKeepsCardAndStripsCurriculum(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	courses := positionalTestCourses()
	for ti := range courses[0].Topics {
		for ii := range courses[0].Topics[ti].Items {
			item := &courses[0].Topics[ti].Items[ii]
			if item.ID != "p6" {
				continue
			}
			problemID := "secret-problem"
			item.ProblemID = &problemID
			item.LearningObjectives = []string{"secret objective"}
			item.Svg = "secret svg"
			item.Gist = "secret gist"
			item.PluginID = "secret-plugin"
		}
	}
	h := NewHandler(&stubStore{courses: courses}, freeSetGuest)
	h.SetEntitlementEngine(premiumMemoryEngine(nil))
	h.SetFreeSet(curatedSet())
	items := catalogItemsByID(fetchCatalog(t, h))

	// p6 is uncurated and carries a body in the fixture.
	p6 := items["p6"]
	if !p6.Locked {
		t.Fatalf("p6 should be locked: locked=%v unlock=%+v", p6.Locked, p6.Unlock)
	}
	if p6.Unlock.Access != entitlementkit.AccessRead {
		t.Fatalf("a curated denial is the read tier: %+v", p6.Unlock)
	}
	if p6.LearningObjectives != nil || p6.LessonBody != nil {
		t.Fatalf("read tier leaked authored curriculum: %+v", p6)
	}
	// Without these the card cannot be rendered or opened, which is the whole
	// point of the tier.
	if p6.ProblemID == nil || p6.Svg == "" || p6.Gist == "" || p6.PluginID == "" {
		t.Fatalf("read tier dropped the card handle: %+v", p6)
	}
}

// Every guest denial points to sign-in, including problems outside the curated set.
func TestCuratedHintTargetsTheRightAction(t *testing.T) {
	t.Run("guest past the taste window is pointed at sign-in", func(t *testing.T) {
		h := freeSetHandler(t, curatedSet(), freeSetGuest)
		got := catalogItemsByID(fetchCatalog(t, h))["p1"]
		if !got.Locked {
			t.Fatalf("p1 unlock=%+v", got.Unlock)
		}
		if got.Unlock.MinPlan != "free" || !got.Unlock.RequiresAuth {
			t.Fatalf("guest denial must prompt sign-in: %+v", got.Unlock)
		}
	})
	t.Run("guest outside the set is pointed at sign-in", func(t *testing.T) {
		h := freeSetHandler(t, curatedSet(), freeSetGuest)
		got := catalogItemsByID(fetchCatalog(t, h))["p2"]
		if !got.Locked {
			t.Fatalf("p2 unlock=%+v", got.Unlock)
		}
		if got.Unlock.MinPlan != "free" {
			t.Fatalf("signing in clears this problem: %+v", got.Unlock)
		}
		if !got.Unlock.RequiresAuth {
			t.Fatalf("a guest must be told to sign in: %+v", got.Unlock)
		}
	})
}

// Problem detail: a curated denial serves the read tier — story in, answer out.
func TestProblemDetailCuratedDenialServesReadTier(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()

	prob := premiumProblemForTest()
	prob.Extra = json.RawMessage(`{"drills":["secret"]}`)
	h := NewHandler(&stubStore{
		courses:       positionalTestCourses(),
		problem:       prob,
		itemIDsByProb: map[string][]string{"two-sum": {"p2"}},
	}, freeSetGuest)
	h.SetEntitlementEngine(premiumMemoryEngine(nil))
	h.SetFreeSet(curatedSet())

	got := fetchProblem(t, h, "/api/content/problems/two-sum")
	assertProblemReadTier(t, got, "curated denial")
}

// A curated placement frees the problem even when the requested placement is
// not itself curated, mirroring the min-rank fan-out of the positional rule so
// a catalog card and the problem endpoint cannot disagree.
func TestCuratedPlacementFanOutFreesTheProblem(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()

	h := NewHandler(&stubStore{
		courses: positionalTestCourses(),
		problem: premiumProblemForTest(),
		// p2 is uncurated, p4 is curated; the problem lives at both.
		itemIDsByProb: map[string][]string{"two-sum": {"p2", "p4"}},
	}, freeSetFree)
	h.SetEntitlementEngine(premiumMemoryEngine(nil))
	h.SetFreeSet(curatedSet())

	got := fetchProblem(t, h, "/api/content/problems/two-sum")
	if got.Locked {
		t.Fatalf("a curated placement must free the problem: unlock=%+v", got.Unlock)
	}
}

// The same fan-out has to happen on the CATALOG CARD, which is gated per item
// with no placement query — otherwise a card would read "locked" for a problem
// GET /api/content/problems/{id} serves freely. That fan-out is what
// catalogSnapshot.itemsByProblem exists for.
func TestCuratedFanOutAgreesOnTheCatalogCard(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()

	shared := "two-sum"
	courses := []ContentCourse{{
		ID: "course-1", Title: "Course",
		Topics: []ContentTopic{
			{ID: "topic-1", Title: "One", Items: []ContentItem{
				{ID: "p1", Kind: problemItemKind, Title: "Uncurated placement", ProblemID: &shared},
				{ID: "p2", Kind: problemItemKind, Title: "Unrelated"},
			}},
			{ID: "topic-2", Title: "Two", Items: []ContentItem{
				{ID: "p4", Kind: problemItemKind, Title: "Curated placement", ProblemID: &shared},
			}},
		},
	}}

	for _, tc := range []struct {
		name string
		auth stubAuth
	}{
		{name: "guest", auth: freeSetGuest},
		{name: "signed-in free", auth: freeSetFree},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Cleanup(invalidateCatalogCache)
			invalidateCatalogCache()
			h := NewHandler(&stubStore{courses: courses}, tc.auth)
			h.SetEntitlementEngine(premiumMemoryEngine(nil))
			h.SetFreeSet(curatedSet())

			items := catalogItemsByID(fetchCatalog(t, h))
			if items["p1"].Locked {
				t.Fatalf("p1 shares a problem with the curated p4 and must not read as locked: %+v", items["p1"].Unlock)
			}
			if items["p2"].Locked != (tc.auth.profile == nil) {
				t.Fatal("only guests need a curated placement to practise p2")
			}
		})
	}
}

// Signed-in practice access also covers progress and evidence writes.
func TestSignedInUncuratedProblemsAcceptWritePaths(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()

	h := NewHandler(&stubStore{
		courses:       positionalTestCourses(),
		problem:       premiumProblemForTest(),
		itemIDsByProb: map[string][]string{"two-sum": {"p2"}},
	}, freeSetFree)
	h.SetEntitlementEngine(premiumMemoryEngine(nil))
	h.SetFreeSet(curatedSet())

	if h.ProblemLockedForProfile(context.Background(), freeSetFree.profile, "two-sum") {
		t.Fatal("an uncurated problem must be open for submission/attestation write paths")
	}
	batch := h.ProblemsLockedForProfile(context.Background(), freeSetFree.profile, []string{"two-sum"})
	if batch["two-sum"] {
		t.Fatalf("batch gate disagrees with the single gate: %+v", batch)
	}
}

func TestItemLockedForProfileAllowsSignedInUncuratedProblems(t *testing.T) {
	h := freeSetHandler(t, curatedSet(), freeSetFree)
	item := publishedContentItemForTest(&ContentItem{
		ID: "p6", Kind: "problem", Title: "Problem 6",
		LessonBody: json.RawMessage(`{"secret":"lesson"}`),
	})
	if h.ItemLockedForProfile(context.Background(), freeSetFree.profile, item) {
		t.Fatal("curated membership must not block a signed-in account")
	}
	if item.Locked || item.LessonBody == nil {
		t.Fatal("the probe mutated the caller's item")
	}
}

// An inactive or unavailable canonical policy must never recover the old
// first-problem-per-topic allowance. A still-readable authored list may retain
// only its explicit first entry; missing or empty policy data opens nothing.
func TestInactiveFreeSetFailsClosedWithoutPositionalFallback(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	cases := []struct {
		name     string
		set      FreeSet
		wantOpen []string
	}{
		{name: "nil (wiring removed)", set: nil},
		{
			name: "switch off with readable authored starter",
			set: &stubFreeSet{
				active: false, ids: []string{"p4", "p2"}, tasteCount: 1,
			},
			wantOpen: []string{"p4"},
		},
		{name: "empty list (unseeded)", set: &stubFreeSet{active: true, ids: nil, tasteCount: 1}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			wantOpen := map[string]bool{}
			for _, id := range tc.wantOpen {
				wantOpen[id] = true
			}
			for _, auth := range []stubAuth{freeSetGuest, freeSetFree} {
				items := catalogItemsByID(fetchCatalog(t, freeSetHandler(t, tc.set, auth)))
				for _, id := range []string{"p1", "p2", "p4", "p5", "q1", "q2"} {
					item := items[id]
					open := wantOpen[id] || auth.profile != nil
					if item.Locked == open {
						t.Fatalf("item %s locked=%v, want open=%v", id, item.Locked, wantOpen[id])
					}
					if !open && (item.Unlock.MinPlan != "free" || !item.Unlock.RequiresAuth) {
						t.Fatalf("item %s denial was not a sign-in lock: %+v", id, item.Unlock)
					}
				}
			}
		})
	}
}

// A guest taste count of 0 bars practice everywhere without granting anything:
// it must not fall back to the positional rule.
func TestGuestTasteCountZeroLocksEveryCuratedProblem(t *testing.T) {
	set := curatedSet()
	set.tasteCount = 0
	h := freeSetHandler(t, set, freeSetGuest)
	items := catalogItemsByID(fetchCatalog(t, h))
	for _, id := range []string{"p1", "p2", "p4", "q1", "q3"} {
		if !items[id].Locked {
			t.Fatalf("item %s practiceable at taste count 0", id)
		}
	}
	if items["r1"].Locked {
		t.Fatal("readings must stay open at taste count 0")
	}
}

// An explicit billing.paywalls row is authored intent and still outranks the
// synthetic curated gate.
func TestExplicitPaywallRowOverridesTheCuratedSet(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	h := NewHandler(&stubStore{courses: positionalTestCourses()}, freeSetFree)
	h.SetEntitlementEngine(premiumMemoryEngine(
		[]entitlement.Paywall{{
			RefType: "item", RefID: "p6", RequiredEntitlement: entitlementkit.FlagLearn, Preview: false,
		}},
		entitlement.GrantRule{SourceKind: entitlement.RuleSourcePlan, SourceID: "free", EntitlementKey: entitlementkit.FlagLearn},
	))
	h.SetFreeSet(curatedSet())

	items := catalogItemsByID(fetchCatalog(t, h))
	if items["p6"].Locked {
		t.Fatal("an explicit row satisfied by the viewer must take precedence over the curated gate")
	}
}

// The curated list lives in its own store, so a catalog snapshot outage cannot
// make membership unknowable — it only costs the sibling-placement fan-out,
// which can make fewer items practiceable, never more.
func TestCuratedSetSurvivesCatalogLoadFailure(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	h := NewHandler(&failingCatalogStore{&stubStore{
		item: publishedContentItemForTest(&ContentItem{
			ID: "p4", Kind: "problem", Title: "Curated",
			LessonBody: json.RawMessage(`{"secret":"lesson"}`),
		}),
	}}, freeSetGuest)
	h.SetEntitlementEngine(premiumMemoryEngine(nil))
	h.SetFreeSet(curatedSet())

	got := fetchContentItem(t, h, "/api/content/items/p4")
	if got.Locked {
		t.Fatalf("a curated item must stay practiceable through a catalog outage: %+v", got.Unlock)
	}

	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	h2 := NewHandler(&failingCatalogStore{&stubStore{
		item: publishedContentItemForTest(&ContentItem{
			ID: "p6", Kind: "problem", Title: "Uncurated",
			LessonBody: json.RawMessage(`{"secret":"lesson"}`),
		}),
	}}, freeSetGuest)
	h2.SetEntitlementEngine(premiumMemoryEngine(nil))
	h2.SetFreeSet(curatedSet())

	locked := fetchContentItem(t, h2, "/api/content/items/p6")
	if !locked.Locked {
		t.Fatalf("an uncurated item must stay hard-locked through the outage: locked=%v unlock=%+v",
			locked.Locked, locked.Unlock)
	}
	if locked.LessonBody != nil {
		t.Fatal("hard denial leaked the body during an outage")
	}
}

// With the curated set active, position in a topic stops meaning anything: a
// topic-less item is uncurated and therefore practice-gated, where the
// positional rule left it free for want of a rank.
func TestTopicLessItemIsGatedByTheCuratedSet(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	h := NewHandler(&stubStore{
		courses: positionalTestCourses(),
		item: publishedContentItemForTest(&ContentItem{
			ID: "orphan", Kind: "problem", Title: "Standalone",
			LessonBody: json.RawMessage(`{"secret":"lesson"}`),
		}),
	}, freeSetGuest)
	h.SetEntitlementEngine(premiumMemoryEngine(nil))
	h.SetFreeSet(curatedSet())

	got := fetchContentItem(t, h, "/api/content/items/orphan")
	if !got.Locked {
		t.Fatalf("membership is an allowlist: locked=%v unlock=%+v", got.Locked, got.Unlock)
	}
	if got.LessonBody != nil {
		t.Fatal("the hard-locked orphan leaked its body")
	}
}

type aliasingProblemStore struct {
	*stubStore
	aliases map[string]string
}

func (s *aliasingProblemStore) ResolveProblemContentID(_ context.Context, id string) (string, error) {
	if resolved, ok := s.aliases[id]; ok {
		return resolved, nil
	}
	return id, nil
}

func (s *aliasingProblemStore) ResolveProblemContentIDs(ctx context.Context, ids []string) (map[string]string, error) {
	out := make(map[string]string, len(ids))
	for _, id := range ids {
		resolved, err := s.ResolveProblemContentID(ctx, id)
		if err != nil {
			return nil, err
		}
		out[id] = resolved
	}
	return out, nil
}

// Studio deep-links send the catalog item id. The loader already maps that onto
// the imported problem row; the paywall must resolve first or placement
// discovery sees an empty list and hands the visitor the solutions.
func TestProblemGetByCatalogItemIDAppliesTheSamePaywall(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()

	problemID := "prep-strings-is-palindrome"
	itemID := "valid-palindrome-core"
	problem := premiumProblemForTest()
	problem.ID = problemID
	store := &aliasingProblemStore{
		stubStore: &stubStore{
			courses: []ContentCourse{{
				ID: "strings", Title: "Strings",
				Topics: []ContentTopic{{
					ID: "strings-foundation", Title: "Foundation",
					Items: []ContentItem{
						{ID: itemID, Kind: problemItemKind, Title: "Valid palindrome", ProblemID: &problemID},
					},
				}},
			}},
			problem:       problem,
			itemIDsByProb: map[string][]string{problemID: {itemID}},
		},
		aliases: map[string]string{itemID: problemID},
	}

	h := NewHandler(store, freeSetGuest)
	h.SetEntitlementEngine(premiumMemoryEngine(nil))
	h.SetFreeSet(&stubFreeSet{active: true, ids: []string{"two-sum-sorted", itemID}, tasteCount: 1})

	byProblem := fetchProblem(t, h, "/api/content/problems/"+problemID)
	byItem := fetchProblem(t, h, "/api/content/problems/"+itemID)
	if !byProblem.Locked || byProblem.Unlock.Access != entitlementkit.AccessRead {
		t.Fatalf("canonical problem GET unlock=%+v", byProblem.Unlock)
	}
	if !byItem.Locked || byItem.Unlock.Access != entitlementkit.AccessRead {
		t.Fatalf("item-id problem GET must not skip the paywall: unlock=%+v solutions=%v", byItem.Unlock, byItem.Solutions)
	}
	if byItem.Solutions != nil {
		t.Fatalf("item-id lookup leaked solutions: %+v", byItem.Solutions)
	}
	if !h.ProblemLockedForProfile(context.Background(), nil, itemID) {
		t.Fatal("write-path gate must resolve catalog item ids")
	}
	batch := h.ProblemsLockedForProfile(context.Background(), nil, []string{itemID, problemID})
	if !batch[itemID] || !batch[problemID] {
		t.Fatalf("batch gate must lock both aliases: %+v", batch)
	}
}
