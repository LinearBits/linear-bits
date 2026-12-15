package learning

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// The production gate must offer the checked call, or the reads silently fall
// back to folding an outage into "locked".
var (
	_ checkedProblemGate = (*content.Handler)(nil)
	_ checkedItemGate    = (*content.Handler)(nil)
)

// outageProblemGate is a gate whose sources cannot be read: the unchecked
// method fails closed (every id locked), the checked one says why.
type outageProblemGate struct{}

func (outageProblemGate) ProblemLockedForProfile(context.Context, *identitykit.Profile, string) bool {
	return true
}

func (outageProblemGate) ProblemsLockedForProfile(
	_ context.Context, _ *identitykit.Profile, ids []string,
) map[string]bool {
	out := make(map[string]bool, len(ids))
	for _, id := range ids {
		out[id] = true
	}
	return out
}

func (outageProblemGate) ProblemsLockedForProfileChecked(
	context.Context, *identitykit.Profile, []string,
) (map[string]bool, error) {
	return nil, errors.New("placements query failed")
}

// outageItemGate is the item-keyed counterpart.
type outageItemGate struct{}

func (outageItemGate) ItemsLockedForProfileIDs(
	_ context.Context, _ *identitykit.Profile, ids []string,
) map[string]bool {
	out := make(map[string]bool, len(ids))
	for _, id := range ids {
		out[id] = true
	}
	return out
}

func (outageItemGate) ItemsLockedForProfileIDsChecked(
	context.Context, *identitykit.Profile, []string,
) (map[string]bool, error) {
	return nil, errors.New("catalog snapshot unreadable")
}

type typeAlongOutageStore struct {
	*progressPageTestStore
	rows     []TypeAlongProgressDTO
	upserted int
}

func (s *typeAlongOutageStore) ListTypeAlongProgress(context.Context, string, int) ([]TypeAlongProgressDTO, error) {
	return append([]TypeAlongProgressDTO(nil), s.rows...), nil
}

func (s *typeAlongOutageStore) UpsertTypeAlongProgress(
	_ context.Context, _ string, items []TypeAlongProgressDTO,
) ([]TypeAlongProgressDTO, error) {
	s.upserted += len(items)
	return items, nil
}

func (s *typeAlongOutageStore) CompleteCourseIfEligible(context.Context, string, string) (*EnrollmentDTO, bool, error) {
	return nil, false, nil
}

// A gate that cannot decide is an outage, not a paywall. These reads used to
// answer 200 with every row filtered out, and the client applies a successful
// pull as the account's whole record, so a transient placements error emptied
// the learner's progress, review deck and mistake log on the device. A 503 is
// a failed pull, which the client answers by keeping its local copy.
func TestLearnerStateReadsAnswer503WhenTheGateCannotDecide(t *testing.T) {
	now := time.Date(2026, 11, 16, 12, 0, 0, 0, time.UTC)
	store := &progressPageTestStore{
		firstPage:  []ProblemProgressDTO{{ProblemID: "two-sum", UpdatedAt: now}},
		reviewPage: []ReviewCardDTO{{ProblemID: "two-sum", Due: now, UpdatedAt: now}},
		mistakesPage: []AttemptDTO{{
			ID: "22222222-2222-4222-8222-222222222222", ProblemID: "two-sum", Kind: "quiz", CreatedAt: now,
		}},
	}
	cases := []struct {
		name   string
		path   string
		handle func(*Handler, http.ResponseWriter, *http.Request)
	}{
		{"progress", "/api/progress", (*Handler).handleGetProgress},
		{"reviews", "/api/reviews", (*Handler).handleGetReviews},
		{"mistakes", "/api/progress/mistakes", (*Handler).handleGetMistakes},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			h := &Handler{
				repo:        store,
				auth:        httpBoundaryAuth{profile: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}},
				problemGate: outageProblemGate{},
			}
			rec := httptest.NewRecorder()
			tc.handle(h, rec, httptest.NewRequest(http.MethodGet, tc.path, nil))
			if rec.Code != http.StatusServiceUnavailable {
				t.Fatalf("status = %d, want 503 (body %s)", rec.Code, rec.Body.String())
			}
		})
	}
}

func TestAccessibleDueReviewsReportsAGateOutage(t *testing.T) {
	now := time.Now().UTC()
	h := &Handler{
		repo:        &dueOutageStore{due: []ReviewCardDTO{{ProblemID: "two-sum", Due: now.Add(-time.Hour)}}},
		problemGate: outageProblemGate{},
	}
	list, err := h.accessibleDueReviews(context.Background(), &identitykit.Profile{ID: "p"}, now, 10)
	if !errors.Is(err, errProblemGateUnavailable) {
		t.Fatalf("err = %v (list %+v), want errProblemGateUnavailable", err, list)
	}
	if _, err := h.accessibleRecommendationCandidates(
		context.Background(), &identitykit.Profile{ID: "p"}, []recoCandidate{{ItemID: "two-sum"}},
	); !errors.Is(err, errProblemGateUnavailable) {
		t.Fatalf("recommendation candidates err = %v, want errProblemGateUnavailable", err)
	}
}

type dueOutageStore struct {
	*progressPageTestStore
	due []ReviewCardDTO
}

func (s *dueOutageStore) ListDueReviews(context.Context, string, time.Time, int) ([]ReviewCardDTO, error) {
	return append([]ReviewCardDTO(nil), s.due...), nil
}

// A gate without the checked method keeps the old fail-closed filtering.
func TestLearnerStateReadsKeepFilteringWithAnUncheckedGate(t *testing.T) {
	now := time.Date(2026, 11, 16, 12, 0, 0, 0, time.UTC)
	h := &Handler{
		repo:        &progressPageTestStore{firstPage: []ProblemProgressDTO{{ProblemID: "two-sum", UpdatedAt: now}}},
		auth:        httpBoundaryAuth{profile: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}},
		problemGate: lockedProblemsGate{"two-sum": true},
	}
	rec := httptest.NewRecorder()
	h.handleGetProgress(rec, httptest.NewRequest(http.MethodGet, "/api/progress", nil))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"problems":[]`) {
		t.Fatalf("status = %d body = %s, want 200 with the locked row filtered", rec.Code, rec.Body.String())
	}
}

func TestTypeAlongAnswers503WhenTheItemGateCannotDecide(t *testing.T) {
	store := &typeAlongOutageStore{
		progressPageTestStore: &progressPageTestStore{},
		rows:                  []TypeAlongProgressDTO{{ItemID: "two-sum", BestProgress: 0.5}},
	}
	h := &Handler{
		repo:            store,
		auth:            httpBoundaryAuth{profile: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}},
		memoryRoomItems: outageItemGate{},
	}
	rec := httptest.NewRecorder()
	h.handleGetTypeAlongProgress(rec, httptest.NewRequest(http.MethodGet, "/api/typealong-progress", nil))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("GET status = %d, want 503 (body %s)", rec.Code, rec.Body.String())
	}
	rec = httptest.NewRecorder()
	h.handlePutTypeAlongProgress(rec, httptest.NewRequest(http.MethodPut, "/api/typealong-progress",
		strings.NewReader(`{"progress":[{"itemId":"two-sum","bestProgress":0.5}]}`)))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("PUT status = %d, want 503 (body %s)", rec.Code, rec.Body.String())
	}
	if store.upserted != 0 {
		t.Fatalf("an outage stored %d rows", store.upserted)
	}
}

var _ checkedMarkGate = (*content.Handler)(nil)

// outageMarkGate reads practice locks fine but cannot read the read tier.
type outageMarkGate struct{ openLearningItemGate }

func (outageMarkGate) ItemsBarredForProfileIDs(
	_ context.Context, _ *identitykit.Profile, ids []string,
) map[string]bool {
	out := make(map[string]bool, len(ids))
	for _, id := range ids {
		out[id] = true
	}
	return out
}

func (outageMarkGate) ItemsBarredForProfileIDsChecked(
	context.Context, *identitykit.Profile, []string,
) (map[string]bool, error) {
	return nil, errors.New("catalog snapshot unreadable")
}

// A guest import that met a catalog outage used to drop every gated row as
// locked, answer 200 and store that answer as the replay for its key, so the
// client's retry could never bring the rows back. It now answers 503 without
// writing anything, and the retry with the same key imports in full.
func TestGuestImportAnswers503OnCatalogOutageAndRetries(t *testing.T) {
	cases := []struct {
		name string
		body string
		gate func(*Handler)
	}{
		{"items", `{"notes":[{"itemId":"two-sum","body":"hash map"}]}`,
			func(h *Handler) { h.SetMemoryRoomItemGate(outageItemGate{}) }},
		{"marks", `{"bookmarks":["two-sum"]}`,
			func(h *Handler) { h.SetMemoryRoomItemGate(outageMarkGate{}) }},
		{"problems", `{"reviews":[{"problemId":"two-sum","due":"2026-01-01T00:00:00Z","intervalDays":1,"reps":1}]}`,
			func(h *Handler) { h.SetProblemGate(outageProblemGate{}) }},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := &guestImportDurableStore{}
			post := func(h *Handler) *httptest.ResponseRecorder {
				req := httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", strings.NewReader(tc.body))
				req.Header.Set("Idempotency-Key", "outage-"+tc.name)
				rec := httptest.NewRecorder()
				h.handleGuestImport(rec, req)
				return rec
			}
			down := openEvidence(NewHandler(store, guestImportTestAuth{}))
			tc.gate(down)
			if rec := post(down); rec.Code != http.StatusServiceUnavailable || store.called || len(store.replays) != 0 {
				t.Fatalf("outage: status=%d imported=%v replays=%d body=%s", rec.Code, store.called, len(store.replays), rec.Body.String())
			}
			up := openEvidence(NewHandler(store, guestImportTestAuth{}))
			if rec := post(up); rec.Code != http.StatusOK || !store.called {
				t.Fatalf("retry: status=%d imported=%v body=%s", rec.Code, store.called, rec.Body.String())
			}
			got := store.imported
			if len(got.Notes)+len(got.Bookmarks)+len(got.Reviews) != 1 {
				t.Fatalf("retry imported %+v, want the one row", got)
			}
		})
	}
}

// PUT /api/progress and /api/reviews filter locked rows out of a 200; an outage
// read as "locked" stored nothing while the client saw a successful save.
func TestProgressAndReviewWritesAnswer503WhenTheGateCannotDecide(t *testing.T) {
	cases := []struct {
		name   string
		body   string
		handle func(*Handler, http.ResponseWriter, *http.Request)
	}{
		{"progress", `{"problems":[{"problemId":"two-sum","attempts":1,"correct":1}]}`, (*Handler).handlePutProgress},
		{"reviews", `{"cards":[{"problemId":"two-sum","due":"2026-01-01T00:00:00Z","intervalDays":1,"reps":1}]}`, (*Handler).handlePutReviews},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := &memoryNamespaceWriteStore{}
			h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
			h.SetProblemGate(outageProblemGate{})
			rec := httptest.NewRecorder()
			tc.handle(h, rec, httptest.NewRequest(http.MethodPut, "/api/"+tc.name, strings.NewReader(tc.body)))
			if rec.Code != http.StatusServiceUnavailable || len(store.progress) != 0 || len(store.reviews) != 0 {
				t.Fatalf("status=%d progress=%v reviews=%v body=%s", rec.Code, store.progress, store.reviews, rec.Body.String())
			}
		})
	}
}

// POST /api/progress/attempts, PUT /api/problem-memory-cards and PUT /api/reads
// read an outage as "locked": attempts came back flagged as paywalled, cards
// as rejected, and reads answered 500. Each now answers 503 and stores nothing.
func TestLearnerStateSyncWritesAnswer503WhenTheGateCannotDecide(t *testing.T) {
	t.Run("attempts", func(t *testing.T) {
		store := &memoryNamespaceWriteStore{}
		h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
		h.SetProblemGate(outageProblemGate{})
		rec := serveSync(h, http.MethodPost, "/api/progress/attempts",
			`{"attempts":[{"id":"3f2504e0-4f89-11d3-9a0c-0305e82c3311","problemId":"two-sum","kind":"quiz"}]}`,
			(*Handler).handlePostAttempts)
		if rec.Code != http.StatusServiceUnavailable || len(store.attemptIDs) != 0 {
			t.Fatalf("status=%d inserted=%v body=%s", rec.Code, store.attemptIDs, rec.Body.String())
		}
	})
	t.Run("memory cards", func(t *testing.T) {
		store := newTombstoneSyncStore()
		h := tombstoneHandler(store)
		h.SetProblemGate(outageProblemGate{})
		rec := serveSync(h, http.MethodPut, "/api/problem-memory-cards",
			`{"cards":[{"problemId":"two-sum","personal":{"title":"Cue","body":"hash map","updatedAt":"2026-11-01T11:00:00Z"}}]}`,
			(*Handler).handlePutProblemMemoryCards)
		if rec.Code != http.StatusServiceUnavailable || len(store.cards) != 0 {
			t.Fatalf("status=%d stored=%+v body=%s", rec.Code, store.cards, rec.Body.String())
		}
	})
	t.Run("reads", func(t *testing.T) {
		store := newTombstoneSyncStore()
		h := tombstoneHandler(store)
		h.SetMemoryRoomItemGate(outageItemGate{})
		rec := serveSync(h, http.MethodPut, "/api/reads",
			`{"reads":[{"itemId":"lesson-a","readAt":"2026-11-01T11:00:00Z"}]}`,
			(*Handler).handlePutReads)
		if rec.Code != http.StatusServiceUnavailable || len(store.reads) != 0 {
			t.Fatalf("status=%d stored=%+v body=%s", rec.Code, store.reads, rec.Body.String())
		}
	})
}

// Bookmarks and tags (full-set PUT and PATCH delta) dropped every pushed mark
// as barred on an outage and still wrote the set. They now answer 503 before
// writing, and the stored set is untouched.
func TestMarkWritesAnswer503WhenTheGateCannotDecide(t *testing.T) {
	cases := []struct {
		name, method, body string
		handle             func(*Handler, http.ResponseWriter, *http.Request)
	}{
		{"patch bookmarks", http.MethodPatch, `{"add":["two-sum"],"remove":["kept"]}`, (*Handler).handlePatchBookmarks},
		{"put tags", http.MethodPut, `{"items":[{"itemId":"two-sum","tags":["revisit"]}]}`, (*Handler).handlePutProblemTags},
		{"patch tags", http.MethodPatch, `{"add":[{"itemId":"two-sum","tags":["revisit"]}]}`, (*Handler).handlePatchProblemTags},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := &staleMarksStore{setDeltaTestStore: newSetDeltaTestStore()}
			store.bookmarks["owner"] = []string{"kept"}
			store.tags["owner"] = map[string][]string{"kept": {"x"}}
			h := setDeltaHandler(store, "owner")
			h.SetMemoryRoomItemGate(outageMarkGate{})
			rec := serveSync(h, tc.method, "/api/marks", tc.body, tc.handle)
			if rec.Code != http.StatusServiceUnavailable || store.writes != 0 {
				t.Fatalf("status=%d writes=%d body=%s", rec.Code, store.writes, rec.Body.String())
			}
			if got := store.bookmarks["owner"]; len(got) != 1 || got[0] != "kept" || len(store.tags["owner"]) != 1 {
				t.Fatalf("stored marks changed: bookmarks=%v tags=%v", got, store.tags["owner"])
			}
		})
	}
}
