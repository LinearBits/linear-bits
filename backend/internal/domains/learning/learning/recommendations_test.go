package learning

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type recoTestStore struct {
	Store
	mu           sync.Mutex
	due          []ReviewCardDTO
	stats        []SkillMasteryStat
	dueCalls     int
	masteryCalls int
	lastDueLimit int
}

type blockedMasteryStore struct {
	*recoTestStore
	started chan struct{}
	release chan struct{}
}

func (s *blockedMasteryStore) SkillMastery(ctx context.Context, owner string, limit int) ([]SkillMasteryStat, error) {
	close(s.started)
	<-s.release
	return s.recoTestStore.SkillMastery(ctx, owner, limit)
}

func (s *recoTestStore) ListDueReviews(
	_ context.Context, _ string, _ time.Time, limit int,
) ([]ReviewCardDTO, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.dueCalls++
	s.lastDueLimit = limit
	return append([]ReviewCardDTO(nil), s.due...), nil
}

func (s *recoTestStore) SkillMastery(
	context.Context, string, int,
) ([]SkillMasteryStat, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.masteryCalls++
	return append([]SkillMasteryStat(nil), s.stats...), nil
}

func memorizationTestEngine() *entitlement.Engine {
	return entitlement.NewMemoryEngine(nil,
		[]entitlement.GrantRule{{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
			EntitlementKey: entitlementkit.FlagMemorization,
		}},
		map[string]entitlement.EntitlementDef{
			entitlementkit.FlagMemorization: {Key: entitlementkit.FlagMemorization, Kind: "flag"},
		})
}

func fetchRecommendations(t *testing.T, h *Handler) []LearningRecommendation {
	t.Helper()
	req := httptest.NewRequest(http.MethodGet, "/api/learning/recommendations", nil)
	rec := httptest.NewRecorder()
	h.handleGetRecommendations(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body struct {
		Recommendations []LearningRecommendation `json:"recommendations"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	return body.Recommendations
}

func TestMasteryCanceledWaiterReturnsBeforeSharedLoad(t *testing.T) {
	store := &blockedMasteryStore{
		recoTestStore: &recoTestStore{},
		started:       make(chan struct{}),
		release:       make(chan struct{}),
	}
	defer close(store.release)
	h := NewHandler(store, gradeTestAuth{profile: &identitykit.Profile{ID: "owner-1"}})
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	done := make(chan struct{})
	go func() {
		h.handleGetMastery(httptest.NewRecorder(),
			httptest.NewRequest(http.MethodGet, "/api/learning/mastery", nil).WithContext(ctx))
		close(done)
	}()
	select {
	case <-store.started:
	case <-time.After(2 * time.Second):
		t.Fatal("mastery load never started")
	}
	cancel()
	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatal("canceled mastery request waited for the shared load")
	}
}

func TestMasteryStatsCanceledWaiterReturnsBeforeSharedLoad(t *testing.T) {
	store := &blockedMasteryStore{
		recoTestStore: &recoTestStore{},
		started:       make(chan struct{}),
		release:       make(chan struct{}),
	}
	defer close(store.release)
	h := NewHandler(store, gradeTestAuth{profile: &identitykit.Profile{ID: "owner-1"}})
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	done := make(chan error, 1)
	go func() {
		_, err := h.loadSkillMasteryStats(ctx, "owner-1")
		done <- err
	}()
	select {
	case <-store.started:
	case <-time.After(2 * time.Second):
		t.Fatal("mastery stats load never started")
	}
	cancel()
	select {
	case err := <-done:
		if !errors.Is(err, context.Canceled) {
			t.Fatalf("canceled mastery stats returned %v, want context canceled", err)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("canceled mastery stats waited for the shared load")
	}
}

func TestRecommendationsCanceledWaiterReturnsBeforeSharedLoad(t *testing.T) {
	store := &blockedMasteryStore{
		recoTestStore: &recoTestStore{},
		started:       make(chan struct{}),
		release:       make(chan struct{}),
	}
	defer close(store.release)
	p := &identitykit.Profile{ID: "owner-1", PlanID: "pro", SubscriptionStatus: "active"}
	h := NewHandler(store, gradeTestAuth{profile: p})
	h.SetProblemGate(openProblemGate{})
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	done := make(chan error, 1)
	go func() {
		_, err := h.recommendations(ctx, p, false)
		done <- err
	}()
	select {
	case <-store.started:
	case <-time.After(2 * time.Second):
		t.Fatal("recommendations mastery load never started")
	}
	cancel()
	select {
	case err := <-done:
		if !errors.Is(err, context.Canceled) {
			t.Fatalf("canceled recommendations returned %v, want context canceled", err)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("canceled recommendations waited for the shared load")
	}
}

func TestRecommendationsCacheAssembledResponse(t *testing.T) {
	store := &recoTestStore{
		due: []ReviewCardDTO{{ProblemID: "two-sum", Due: time.Now().Add(-time.Hour)}},
		stats: []SkillMasteryStat{{
			SkillID: "hashing", MasteryPct: 40, EvidenceCount: 3, RepItemID: "group-anagrams",
		}},
	}
	h := NewHandler(store, gradeTestAuth{profile: &identitykit.Profile{
		ID: "00000000-0000-0000-0000-000000000002", PlanID: "pro", SubscriptionStatus: "active",
	}})
	h.SetProblemGate(openProblemGate{})

	first := fetchRecommendations(t, h)
	second := fetchRecommendations(t, h)
	if len(first) != 2 || len(second) != 2 {
		t.Fatalf("recommendations first=%d second=%d want 2", len(first), len(second))
	}
	store.mu.Lock()
	dueCalls, masteryCalls, lastDueLimit := store.dueCalls, store.masteryCalls, store.lastDueLimit
	store.mu.Unlock()
	if dueCalls != 1 || masteryCalls != 1 {
		t.Fatalf("assembled response queried due=%d mastery=%d times, want 1 each", dueCalls, masteryCalls)
	}
	// The read widens past the page so locked cards cannot crowd out free ones,
	// but it stays bounded.
	if lastDueLimit < maxRecommendationDueReviews || lastDueLimit > maxReviewsPush {
		t.Fatalf("due limit=%d want between %d and %d", lastDueLimit, maxRecommendationDueReviews, maxReviewsPush)
	}
}

func TestMasteryStatsSharedWithRecommendations(t *testing.T) {
	store := &recoTestStore{
		stats: []SkillMasteryStat{{
			SkillID: "hashing", MasteryPct: 40, EvidenceCount: 3, RepItemID: "group-anagrams",
		}},
	}
	h := NewHandler(store, gradeTestAuth{profile: &identitykit.Profile{
		ID: "00000000-0000-0000-0000-000000000002", PlanID: "pro", SubscriptionStatus: "active",
	}})
	h.SetProblemGate(openProblemGate{})

	masteryRec := httptest.NewRecorder()
	h.handleGetMastery(masteryRec, httptest.NewRequest(http.MethodGet, "/api/learning/mastery", nil))
	if masteryRec.Code != http.StatusOK {
		t.Fatalf("mastery status=%d body=%s", masteryRec.Code, masteryRec.Body.String())
	}
	_ = fetchRecommendations(t, h)

	store.mu.Lock()
	masteryCalls := store.masteryCalls
	store.mu.Unlock()
	if masteryCalls != 1 {
		t.Fatalf("SkillMastery called %d times, want 1 across mastery + recommendations", masteryCalls)
	}
}

func TestMasteryResponseBuildsAfterRecommendationsPopulateStats(t *testing.T) {
	store := &recoTestStore{
		stats: []SkillMasteryStat{{
			SkillID: "hashing", MasteryPct: 40, EvidenceCount: 3, RepItemID: "group-anagrams",
		}},
	}
	h := NewHandler(store, gradeTestAuth{profile: &identitykit.Profile{
		ID: "00000000-0000-0000-0000-000000000002", PlanID: "pro", SubscriptionStatus: "active",
	}})
	h.SetProblemGate(openProblemGate{})

	_ = fetchRecommendations(t, h)

	masteryRec := httptest.NewRecorder()
	h.handleGetMastery(masteryRec, httptest.NewRequest(http.MethodGet, "/api/learning/mastery", nil))
	if masteryRec.Code != http.StatusOK {
		t.Fatalf("mastery status=%d body=%s", masteryRec.Code, masteryRec.Body.String())
	}
	var body struct {
		Skills []SkillMasteryDTO `json:"skills"`
	}
	if err := json.Unmarshal(masteryRec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Skills) != 1 || body.Skills[0].SkillID != "hashing" {
		t.Fatalf("mastery after recommendations must return the shared stats, got %#v", body.Skills)
	}

	store.mu.Lock()
	masteryCalls := store.masteryCalls
	store.mu.Unlock()
	if masteryCalls != 1 {
		t.Fatalf("SkillMastery called %d times, want 1 across recommendations + mastery", masteryCalls)
	}
}

func TestRecommendationsCachePreservesEmptyArray(t *testing.T) {
	h := NewHandler(&recoTestStore{}, gradeTestAuth{profile: &identitykit.Profile{
		ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none",
	}})
	h.SetProblemGate(openProblemGate{})
	for request := range 2 {
		if recommendations := fetchRecommendations(t, h); recommendations == nil || len(recommendations) != 0 {
			t.Fatalf("request %d must return an empty recommendations array, got %#v", request+1, recommendations)
		}
	}
}

func TestRecommendationsIncludeAccessibleOverdueReviewsForEverySignedInRole(t *testing.T) {
	due := []ReviewCardDTO{{ProblemID: "two-sum", Due: time.Now().Add(-time.Hour)}}
	cases := []struct {
		name        string
		viewer      *identitykit.Profile
		wantOverdue bool
	}{
		{
			name: "free account gets overdue reviews",
			viewer: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none",
			},
			wantOverdue: true,
		},
		{
			name: "active pro gets overdue reviews",
			viewer: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000002", PlanID: "pro", SubscriptionStatus: "active",
			},
			wantOverdue: true,
		},
		{
			name: "admin bypasses",
			viewer: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000003", IsAdmin: true,
			},
			wantOverdue: true,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			h := NewHandler(&recoTestStore{due: due}, gradeTestAuth{profile: tc.viewer})
			h.SetProblemGate(openProblemGate{})

			recs := fetchRecommendations(t, h)
			gotOverdue := false
			for _, rec := range recs {
				if rec.ReasonCode == RecommendationOverdueReview {
					gotOverdue = true
				}
			}
			if gotOverdue != tc.wantOverdue {
				t.Fatalf("overdue portion present=%v want %v (recs=%+v)", gotOverdue, tc.wantOverdue, recs)
			}
		})
	}
}

func TestDueReviewsAreIncludedForEverySignedInRole(t *testing.T) {
	due := []ReviewCardDTO{{ProblemID: "two-sum", Due: time.Now().Add(-time.Hour)}}
	cases := []struct {
		name      string
		viewer    *identitykit.Profile
		wantCards int
	}{
		{
			name: "free account gets due cards",
			viewer: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none",
			},
			wantCards: 1,
		},
		{
			name: "active pro gets due cards",
			viewer: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000002", PlanID: "pro", SubscriptionStatus: "active",
			},
			wantCards: 1,
		},
		{
			name: "admin bypasses",
			viewer: &identitykit.Profile{
				ID: "00000000-0000-0000-0000-000000000003", IsAdmin: true,
			},
			wantCards: 1,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			h := NewHandler(&recoTestStore{due: due}, gradeTestAuth{profile: tc.viewer})
			h.SetProblemGate(openProblemGate{})

			req := httptest.NewRequest(http.MethodGet, "/api/reviews/due", nil)
			rec := httptest.NewRecorder()
			h.handleGetDueReviews(rec, req)
			if rec.Code != http.StatusOK {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
			var body struct {
				Cards []ReviewCardDTO `json:"cards"`
			}
			if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
				t.Fatal(err)
			}
			if body.Cards == nil {
				t.Fatalf("cards must be the normal list shape, got %s", rec.Body.String())
			}
			if len(body.Cards) != tc.wantCards {
				t.Fatalf("cards=%d want %d (%+v)", len(body.Cards), tc.wantCards, body.Cards)
			}
		})
	}
}

func TestDueReviewsClampsFarFutureAt(t *testing.T) {
	store := &recoTestStore{due: []ReviewCardDTO{{ProblemID: "two-sum"}}}
	h := NewHandler(store, gradeTestAuth{profile: &identitykit.Profile{
		ID: "00000000-0000-0000-0000-000000000002", PlanID: "pro", SubscriptionStatus: "active",
	}})
	h.SetProblemGate(openProblemGate{})
	far := time.Now().UTC().Add(24 * time.Hour).Format(time.RFC3339)
	rec := httptest.NewRecorder()
	h.handleGetDueReviews(rec, httptest.NewRequest(http.MethodGet, "/api/reviews/due?at="+far, nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestDueReviewsAndRecommendationsDropLockedProblems(t *testing.T) {
	due := []ReviewCardDTO{
		{ProblemID: "locked-problem", Due: time.Now().Add(-2 * time.Hour)},
		{ProblemID: "two-sum", Due: time.Now().Add(-time.Hour)},
	}
	viewer := &identitykit.Profile{ID: "free", PlanID: "free"}
	h := NewHandler(&recoTestStore{due: due}, gradeTestAuth{profile: viewer})
	h.SetProblemGate(lockedProblemsGate{"locked-problem": true})

	dueRec := httptest.NewRecorder()
	h.handleGetDueReviews(dueRec, httptest.NewRequest(http.MethodGet, "/api/reviews/due", nil))
	if dueRec.Code != http.StatusOK || strings.Contains(dueRec.Body.String(), "locked-problem") ||
		!strings.Contains(dueRec.Body.String(), "two-sum") {
		t.Fatalf("due status=%d body=%s", dueRec.Code, dueRec.Body.String())
	}
	recs := fetchRecommendations(t, h)
	if len(recs) != 1 || recs[0].ItemID != "two-sum" {
		t.Fatalf("recommendations=%+v", recs)
	}
}

func TestReviewGradeAndDeckPushStayOpenForFreeAccounts(t *testing.T) {
	store := &memoryNamespaceWriteStore{}
	h := NewHandler(store, gradeTestAuth{profile: &identitykit.Profile{
		ID: "free-learner", PlanID: "free", SubscriptionStatus: "none",
	}})
	h.SetProblemGate(openProblemGate{})

	put := httptest.NewRecorder()
	h.handlePutReviews(put, httptest.NewRequest(http.MethodPut, "/api/reviews", strings.NewReader(`{
		"cards":[{"problemId":"two-sum","due":"2026-01-01T00:00:00Z","intervalDays":1,"reps":1}]
	}`)))
	if put.Code != http.StatusOK {
		t.Fatalf("put status=%d want 200 body=%s", put.Code, put.Body.String())
	}
	if len(store.reviews) != 1 || store.reviews[0].ProblemID != "two-sum" {
		t.Fatalf("stored=%+v want the pushed card", store.reviews)
	}

	grade := httptest.NewRecorder()
	h.handlePostReviewGrade(grade, httptest.NewRequest(http.MethodPost, "/api/reviews/grade", strings.NewReader(`{
		"problemId":"two-sum","rating":3,"reps":1,"intervalDays":1
	}`)))
	if grade.Code != http.StatusOK {
		t.Fatalf("grade status=%d want 200 body=%s", grade.Code, grade.Body.String())
	}
}

func TestReviewGradeIsIncludedForEverySignedInRole(t *testing.T) {
	for _, viewer := range []*identitykit.Profile{
		{ID: "free", PlanID: "free", SubscriptionStatus: "none"},
		{ID: "pro", PlanID: "pro", SubscriptionStatus: "active"},
		{ID: "admin", IsAdmin: true},
	} {
		t.Run(viewer.ID, func(t *testing.T) {
			h := NewHandler(&memoryNamespaceWriteStore{}, gradeTestAuth{profile: viewer})
			h.SetProblemGate(openProblemGate{})
			rec := httptest.NewRecorder()
			h.handlePostReviewGrade(rec, httptest.NewRequest(
				http.MethodPost, "/api/reviews/grade", strings.NewReader(`{
					"problemId":"two-sum","rating":3,"reps":1,"intervalDays":1
				}`),
			))
			if rec.Code != http.StatusOK {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
		})
	}
}

func TestWeakSkillCandidatesCollapseSharedRepresentativeItem(t *testing.T) {
	got := weakSkillCandidates([]SkillMasteryStat{
		{SkillID: "arrays", MasteryPct: 60, RepItemID: "two-sum"},
		{SkillID: "hashing", MasteryPct: 40, RepItemID: "two-sum"},
		{SkillID: "graphs", MasteryPct: 90, RepItemID: "bfs"},
		{SkillID: "trees", MasteryPct: 50, RepItemID: "invert-tree"},
	})
	if len(got) != 2 {
		t.Fatalf("candidates = %+v, want one per weak representative item", got)
	}
	if got[0].ItemID != "two-sum" || got[0].SkillID != "hashing" || got[0].MasteryPct != 40 {
		t.Fatalf("shared item kept %+v, want the weakest skill", got[0])
	}
	if got[1].ItemID != "invert-tree" {
		t.Fatalf("second candidate = %+v", got[1])
	}
}

// limitedDueStore answers ListDueReviews the way the database does: the first
// `limit` cards in due order, never more.
type limitedDueStore struct {
	recoTestStore
}

func (s *limitedDueStore) ListDueReviews(
	ctx context.Context, owner string, at time.Time, limit int,
) ([]ReviewCardDTO, error) {
	all, err := s.recoTestStore.ListDueReviews(ctx, owner, at, limit)
	if err != nil || len(all) <= limit {
		return all, err
	}
	return all[:limit], nil
}

// A lapsed Pro deck: the oldest due cards are all locked now. The free card
// due behind them must still be recommended, as GET /api/reviews/due serves it.
func TestRecommendationsReachFreeDueCardsBehindLockedOnes(t *testing.T) {
	locked := lockedProblemsGate{}
	var due []ReviewCardDTO
	base := time.Now().Add(-48 * time.Hour)
	for i := 0; i < maxRecommendationDueReviews*2; i++ {
		id := "pro-problem-" + strconv.Itoa(i)
		locked[id] = true
		due = append(due, ReviewCardDTO{ProblemID: id, Due: base.Add(time.Duration(i) * time.Minute)})
	}
	due = append(due, ReviewCardDTO{ProblemID: "two-sum", Due: time.Now().Add(-time.Hour)})
	viewer := &identitykit.Profile{ID: "00000000-0000-0000-0000-000000000004", PlanID: "free"}
	h := NewHandler(&limitedDueStore{recoTestStore{due: due}}, gradeTestAuth{profile: viewer})
	h.SetProblemGate(locked)

	recs := fetchRecommendations(t, h)
	if len(recs) != 1 || recs[0].ItemID != "two-sum" || recs[0].ReasonCode != RecommendationOverdueReview {
		t.Fatalf("recommendations=%+v, want the free overdue card", recs)
	}
}
