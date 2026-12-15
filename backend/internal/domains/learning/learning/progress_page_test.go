package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type progressPageTestStore struct {
	legacyBoundaryStore
	firstPage          []ProblemProgressDTO
	reviewPage         []ReviewCardDTO
	mistakesPage       []AttemptDTO
	seenProgressCursor *statePageCursor
	seenReviewCursor   *statePageCursor
	seenMistakesCursor *statePageCursor
}

func (s *progressPageTestStore) ListProgress(_ context.Context, _ string, limit int) ([]ProblemProgressDTO, error) {
	page := s.firstPage
	if limit > 0 && len(page) > limit {
		page = page[:limit]
	}
	return append([]ProblemProgressDTO(nil), page...), nil
}

func (s *progressPageTestStore) ListProgressBefore(
	context.Context, string, time.Time, int,
) ([]ProblemProgressDTO, error) {
	return nil, nil
}

func (s *progressPageTestStore) ListProgressPage(
	_ context.Context, _ string, cursor *statePageCursor, limit int,
) ([]ProblemProgressDTO, error) {
	if cursor != nil {
		copy := *cursor
		s.seenProgressCursor = &copy
	}
	return s.ListProgress(context.Background(), "", limit)
}

func (s *progressPageTestStore) ListReviews(_ context.Context, _ string, limit int) ([]ReviewCardDTO, error) {
	page := s.reviewPage
	if limit > 0 && len(page) > limit {
		page = page[:limit]
	}
	return append([]ReviewCardDTO(nil), page...), nil
}

func (s *progressPageTestStore) ListReviewsPage(
	_ context.Context, _ string, cursor *statePageCursor, limit int,
) ([]ReviewCardDTO, error) {
	if cursor != nil {
		copy := *cursor
		s.seenReviewCursor = &copy
	}
	return s.ListReviews(context.Background(), "", limit)
}

func (s *progressPageTestStore) ListMistakes(_ context.Context, _ string, limit int) ([]AttemptDTO, error) {
	page := s.mistakesPage
	if limit > 0 && len(page) > limit {
		page = page[:limit]
	}
	return append([]AttemptDTO(nil), page...), nil
}

func (s *progressPageTestStore) ListMistakesPage(
	_ context.Context, _ string, cursor *statePageCursor, limit int,
) ([]AttemptDTO, error) {
	if cursor != nil {
		copy := *cursor
		s.seenMistakesCursor = &copy
	}
	return s.ListMistakes(context.Background(), "", limit)
}

func TestHandleGetProgress_EmitsNextBeforeWhenPageFull(t *testing.T) {
	now := time.Date(2026, 8, 10, 12, 0, 0, 0, time.UTC)
	rows := make([]ProblemProgressDTO, 3)
	for i := range rows {
		rows[i] = ProblemProgressDTO{
			ProblemID: "prob-" + string(rune('a'+i)),
			UpdatedAt: now.Add(-time.Duration(i) * time.Minute),
		}
	}
	store := &progressPageTestStore{firstPage: rows}
	h := &Handler{
		repo:        store,
		auth:        httpBoundaryAuth{profile: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}},
		problemGate: openProblemGate{},
	}
	req := httptest.NewRequest(http.MethodGet, "/api/progress?limit=3", nil)
	rec := httptest.NewRecorder()
	h.handleGetProgress(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, body = %s", rec.Code, rec.Body.String())
	}
	var body struct {
		Problems     []ProblemProgressDTO `json:"problems"`
		NextBefore   string               `json:"nextBefore"`
		NextBeforeID string               `json:"nextBeforeId"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Problems) != 3 {
		t.Fatalf("problems = %d, want 3", len(body.Problems))
	}
	if body.NextBefore == "" {
		t.Fatal("expected nextBefore when page is full")
	}
	if body.NextBeforeID != "prob-c" {
		t.Fatalf("nextBeforeId=%q want prob-c", body.NextBeforeID)
	}
}

func TestHandleGetProgressOmitsLockedProblems(t *testing.T) {
	now := time.Date(2026, 8, 10, 12, 0, 0, 0, time.UTC)
	store := &progressPageTestStore{firstPage: []ProblemProgressDTO{
		{ProblemID: "free-1", UpdatedAt: now},
		{ProblemID: "premium-problem", UpdatedAt: now.Add(-time.Minute)},
	}}
	h := &Handler{
		repo:        store,
		auth:        httpBoundaryAuth{profile: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}},
		problemGate: lockedProblemsGate{"premium-problem": true},
	}
	rec := httptest.NewRecorder()
	h.handleGetProgress(rec, httptest.NewRequest(http.MethodGet, "/api/progress", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, body = %s", rec.Code, rec.Body.String())
	}
	var body struct {
		Problems []ProblemProgressDTO `json:"problems"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Problems) != 1 || body.Problems[0].ProblemID != "free-1" {
		t.Fatalf("problems=%+v", body.Problems)
	}
}

func TestEvidenceEndpointsMapMemoryHouseRowsToCatalogAccessItem(t *testing.T) {
	const evidenceID = "memory-house:two-pointers"
	tests := []struct {
		name   string
		path   string
		key    string
		store  *progressPageTestStore
		handle func(*Handler, http.ResponseWriter, *http.Request)
	}{
		{
			name:  "progress",
			path:  "/api/progress?limit=2",
			key:   "problems",
			store: &progressPageTestStore{firstPage: []ProblemProgressDTO{{ProblemID: evidenceID}}},
			handle: func(h *Handler, w http.ResponseWriter, r *http.Request) {
				h.handleGetProgress(w, r)
			},
		},
		{
			name: "mistakes",
			path: "/api/progress/mistakes?limit=2",
			key:  "mistakes",
			store: &progressPageTestStore{mistakesPage: []AttemptDTO{{
				ID: "11111111-1111-4111-8111-111111111111", ProblemID: evidenceID,
			}}},
			handle: func(h *Handler, w http.ResponseWriter, r *http.Request) {
				h.handleGetMistakes(w, r)
			},
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			gate := &recordingGate{locked: map[string]bool{memoryHouseTwoPointersAccessItem: false}}
			h := &Handler{
				repo:        tc.store,
				auth:        httpBoundaryAuth{profile: &identitykit.Profile{ID: "22222222-2222-4222-8222-222222222222"}},
				problemGate: gate,
			}
			rec := httptest.NewRecorder()
			tc.handle(h, rec, httptest.NewRequest(http.MethodGet, tc.path, nil))
			if rec.Code != http.StatusOK {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
			var body map[string]json.RawMessage
			if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
				t.Fatal(err)
			}
			var rows []struct {
				ProblemID string `json:"problemId"`
			}
			if err := json.Unmarshal(body[tc.key], &rows); err != nil {
				t.Fatal(err)
			}
			if len(rows) != 1 || rows[0].ProblemID != evidenceID {
				t.Fatalf("rows=%+v", rows)
			}
			if gate.asked != 1 || len(gate.askedIDs) != 1 || gate.askedIDs[0] != memoryHouseTwoPointersAccessItem {
				t.Fatalf("gate asked ids=%v", gate.askedIDs)
			}
		})
	}
}

func TestHandleGetProgressKeepsCursorWhenFilteringAFullPage(t *testing.T) {
	now := time.Date(2026, 8, 10, 12, 0, 0, 0, time.UTC)
	boundary := now.Add(-time.Minute)
	store := &progressPageTestStore{firstPage: []ProblemProgressDTO{
		{ProblemID: "free-1", UpdatedAt: now},
		{ProblemID: "premium-problem", UpdatedAt: boundary},
	}}
	h := &Handler{
		repo:        store,
		auth:        httpBoundaryAuth{profile: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}},
		problemGate: lockedProblemsGate{"premium-problem": true},
	}
	rec := httptest.NewRecorder()
	h.handleGetProgress(rec, httptest.NewRequest(http.MethodGet, "/api/progress?limit=2", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, body = %s", rec.Code, rec.Body.String())
	}
	var body struct {
		Problems     []ProblemProgressDTO `json:"problems"`
		NextBefore   string               `json:"nextBefore"`
		NextBeforeID string               `json:"nextBeforeId"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Problems) != 1 || body.Problems[0].ProblemID != "free-1" {
		t.Fatalf("problems=%+v", body.Problems)
	}
	if body.NextBefore != boundary.Format(time.RFC3339Nano) {
		t.Fatalf("nextBefore=%q want raw page boundary %q", body.NextBefore, boundary.Format(time.RFC3339Nano))
	}
	if body.NextBeforeID != "premium-problem" {
		t.Fatalf("nextBeforeId=%q want raw page boundary id", body.NextBeforeID)
	}
}

func TestHandleGetReviewsKeepsCursorWhenFilteringAFullPage(t *testing.T) {
	now := time.Date(2026, 8, 10, 12, 0, 0, 0, time.UTC)
	boundary := now.Add(-time.Minute)
	store := &progressPageTestStore{reviewPage: []ReviewCardDTO{
		{ProblemID: "free-1", UpdatedAt: now},
		{ProblemID: "premium-problem", UpdatedAt: boundary},
	}}
	h := &Handler{
		repo:        store,
		auth:        httpBoundaryAuth{profile: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}},
		problemGate: lockedProblemsGate{"premium-problem": true},
	}
	rec := httptest.NewRecorder()
	h.handleGetReviews(rec, httptest.NewRequest(http.MethodGet, "/api/reviews?limit=2", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, body = %s", rec.Code, rec.Body.String())
	}
	var body struct {
		Cards        []ReviewCardDTO `json:"cards"`
		NextBefore   string          `json:"nextBefore"`
		NextBeforeID string          `json:"nextBeforeId"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Cards) != 1 || body.Cards[0].ProblemID != "free-1" {
		t.Fatalf("cards=%+v", body.Cards)
	}
	if body.NextBefore != boundary.Format(time.RFC3339Nano) {
		t.Fatalf("nextBefore=%q want raw page boundary %q", body.NextBefore, boundary.Format(time.RFC3339Nano))
	}
	if body.NextBeforeID != "premium-problem" {
		t.Fatalf("nextBeforeId=%q want raw page boundary id", body.NextBeforeID)
	}
}

func TestProgressAndReviewCompositeCursorsAreForwarded(t *testing.T) {
	at := time.Date(2026, 8, 10, 12, 0, 0, 123, time.UTC)
	store := &progressPageTestStore{
		firstPage:  []ProblemProgressDTO{{ProblemID: "prob-a", UpdatedAt: at}},
		reviewPage: []ReviewCardDTO{{ProblemID: "prob-a", UpdatedAt: at}},
	}
	h := &Handler{
		repo:        store,
		auth:        httpBoundaryAuth{profile: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}},
		problemGate: openProblemGate{},
	}
	query := "?limit=1&before=" + at.Format(time.RFC3339Nano) + "&beforeId=prob-b"

	progressRec := httptest.NewRecorder()
	h.handleGetProgress(progressRec, httptest.NewRequest(http.MethodGet, "/api/progress"+query, nil))
	if progressRec.Code != http.StatusOK {
		t.Fatalf("progress status=%d body=%s", progressRec.Code, progressRec.Body.String())
	}
	if store.seenProgressCursor == nil || store.seenProgressCursor.ID != "prob-b" || !store.seenProgressCursor.At.Equal(at) {
		t.Fatalf("progress cursor=%+v", store.seenProgressCursor)
	}

	reviewRec := httptest.NewRecorder()
	h.handleGetReviews(reviewRec, httptest.NewRequest(http.MethodGet, "/api/reviews"+query, nil))
	if reviewRec.Code != http.StatusOK {
		t.Fatalf("reviews status=%d body=%s", reviewRec.Code, reviewRec.Body.String())
	}
	if store.seenReviewCursor == nil || store.seenReviewCursor.ID != "prob-b" || !store.seenReviewCursor.At.Equal(at) {
		t.Fatalf("reviews cursor=%+v", store.seenReviewCursor)
	}
}

func TestMistakesCompositeCursorIsForwarded(t *testing.T) {
	at := time.Date(2026, 8, 10, 12, 0, 0, 123, time.UTC)
	boundaryID := "11111111-1111-4111-8111-111111111111"
	store := &progressPageTestStore{mistakesPage: []AttemptDTO{{
		ID: boundaryID, ProblemID: "prob-a", CreatedAt: at,
	}}}
	h := &Handler{
		repo: store,
		auth: httpBoundaryAuth{profile: &identitykit.Profile{ID: "22222222-2222-4222-8222-222222222222"}},
	}
	query := "?limit=1&before=" + at.Format(time.RFC3339Nano) + "&beforeId=" + boundaryID
	rec := httptest.NewRecorder()
	h.handleGetMistakes(rec, httptest.NewRequest(http.MethodGet, "/api/progress/mistakes"+query, nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.seenMistakesCursor == nil || store.seenMistakesCursor.ID != boundaryID || !store.seenMistakesCursor.At.Equal(at) {
		t.Fatalf("cursor=%+v", store.seenMistakesCursor)
	}
	var body struct {
		NextBeforeID string `json:"nextBeforeId"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.NextBeforeID != boundaryID {
		t.Fatalf("nextBeforeId=%q want %q", body.NextBeforeID, boundaryID)
	}
}

func TestMistakesKeepRawCursorWhenLockedRowsAreFiltered(t *testing.T) {
	now := time.Date(2026, 8, 10, 12, 0, 0, 0, time.UTC)
	boundary := now.Add(-time.Minute)
	boundaryID := "11111111-1111-4111-8111-111111111111"
	store := &progressPageTestStore{mistakesPage: []AttemptDTO{
		{ID: "22222222-2222-4222-8222-222222222222", ProblemID: "free-1", CreatedAt: now},
		{ID: boundaryID, ProblemID: "premium-problem", CreatedAt: boundary},
	}}
	h := &Handler{
		repo:        store,
		auth:        httpBoundaryAuth{profile: &identitykit.Profile{ID: "33333333-3333-4333-8333-333333333333"}},
		problemGate: lockedProblemsGate{"premium-problem": true},
	}
	rec := httptest.NewRecorder()
	h.handleGetMistakes(rec, httptest.NewRequest(http.MethodGet, "/api/progress/mistakes?limit=2", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body struct {
		Mistakes     []AttemptDTO `json:"mistakes"`
		NextBefore   string       `json:"nextBefore"`
		NextBeforeID string       `json:"nextBeforeId"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Mistakes) != 1 || body.Mistakes[0].ProblemID != "free-1" {
		t.Fatalf("mistakes=%+v", body.Mistakes)
	}
	if body.NextBefore != boundary.Format(time.RFC3339Nano) || body.NextBeforeID != boundaryID {
		t.Fatalf("cursor=(%q,%q) want (%q,%q)", body.NextBefore, body.NextBeforeID, boundary.Format(time.RFC3339Nano), boundaryID)
	}
}

func TestStateCursorRejectsIDWithoutTimestamp(t *testing.T) {
	for _, path := range []string{
		"/api/progress?beforeId=prob-a",
		"/api/reviews?beforeId=prob-a",
		"/api/progress/mistakes?beforeId=11111111-1111-4111-8111-111111111111",
	} {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodGet, path, nil)
		if _, ok := stateCursorParams(rec, req); ok || rec.Code != http.StatusBadRequest {
			t.Fatalf("%s accepted beforeId without before: status=%d", path, rec.Code)
		}
	}
}

func TestStateCursorRejectsTimestampWithoutID(t *testing.T) {
	for _, path := range []string{
		"/api/progress?before=2026-08-10T12:00:00Z",
		"/api/reviews?before=2026-08-10T12:00:00Z",
		"/api/progress/mistakes?before=2026-08-10T12:00:00Z",
	} {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodGet, path, nil)
		if _, ok := stateCursorParams(rec, req); ok || rec.Code != http.StatusBadRequest {
			t.Fatalf("%s accepted before without beforeId: status=%d", path, rec.Code)
		}
	}
}

func TestMistakesRejectsNonUUIDCompositeCursor(t *testing.T) {
	store := &progressPageTestStore{}
	h := &Handler{
		repo: store,
		auth: httpBoundaryAuth{profile: &identitykit.Profile{ID: "22222222-2222-4222-8222-222222222222"}},
	}
	rec := httptest.NewRecorder()
	h.handleGetMistakes(rec, httptest.NewRequest(
		http.MethodGet,
		"/api/progress/mistakes?before=2026-08-10T12:00:00Z&beforeId=not-a-uuid",
		nil,
	))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
	}
}
