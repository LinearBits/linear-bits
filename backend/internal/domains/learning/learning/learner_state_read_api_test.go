package learning

// Read and delete coverage for the learner-state endpoints that had no unit
// test: mistakes, reviews, notes, bookmarks, enrollments, type-along progress,
// lesson reads, assessments and activity days. Their write siblings were
// already covered; the read halves carry the owner scoping, the `before`
// pagination contract and — for assessments — the answer-key redaction, so an
// untested read path is where those quietly stop applying.

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type learnerReadStore struct {
	Store

	seenOwner  string
	seenLimit  int
	seenBefore time.Time
	seenKind   string
	seenItemID string

	mistakes       []AttemptDTO
	mistakesBefore []AttemptDTO
	reviews        []ReviewCardDTO
	reviewsBefore  []ReviewCardDTO
	notes          []NoteDTO
	bookmarks      []string
	enrollments    []EnrollmentDTO
	reads          []LessonReadDTO
	assessments    []AssessmentResultDTO
	activity       []ActivityDayDTO

	deleted bool
	err     error
}

func (s *learnerReadStore) ListMistakes(_ context.Context, ownerID string, limit int) ([]AttemptDTO, error) {
	s.seenOwner, s.seenLimit = ownerID, limit
	return s.mistakes, s.err
}

func (s *learnerReadStore) ListMistakesBefore(
	_ context.Context, ownerID string, before time.Time, limit int,
) ([]AttemptDTO, error) {
	s.seenOwner, s.seenLimit, s.seenBefore = ownerID, limit, before
	return s.mistakesBefore, s.err
}

func (s *learnerReadStore) ListReviews(_ context.Context, ownerID string, limit int) ([]ReviewCardDTO, error) {
	s.seenOwner, s.seenLimit = ownerID, limit
	return s.reviews, s.err
}

func (s *learnerReadStore) ListReviewsBefore(
	_ context.Context, ownerID string, before time.Time, limit int,
) ([]ReviewCardDTO, error) {
	s.seenOwner, s.seenLimit, s.seenBefore = ownerID, limit, before
	return s.reviewsBefore, s.err
}

func (s *learnerReadStore) ListNotes(_ context.Context, ownerID string, limit int) ([]NoteDTO, error) {
	s.seenOwner, s.seenLimit = ownerID, limit
	return s.notes, s.err
}

func (s *learnerReadStore) DeleteNote(_ context.Context, ownerID, itemID, kind string, _ time.Time) (bool, error) {
	s.seenOwner, s.seenItemID, s.seenKind = ownerID, itemID, kind
	return s.deleted, s.err
}

func (s *learnerReadStore) ListBookmarks(_ context.Context, ownerID string, limit int) ([]string, error) {
	s.seenOwner, s.seenLimit = ownerID, limit
	return s.bookmarks, s.err
}

func (s *learnerReadStore) ListEnrollments(_ context.Context, ownerID string, limit int) ([]EnrollmentDTO, error) {
	s.seenOwner, s.seenLimit = ownerID, limit
	return s.enrollments, s.err
}

func (s *learnerReadStore) ListReads(_ context.Context, ownerID string, limit int) ([]LessonReadDTO, error) {
	s.seenOwner, s.seenLimit = ownerID, limit
	return s.reads, s.err
}

func (s *learnerReadStore) DeleteRead(_ context.Context, ownerID, itemID string, _ time.Time) (bool, error) {
	s.seenOwner, s.seenItemID = ownerID, itemID
	return s.deleted, s.err
}

func (s *learnerReadStore) ListAssessments(
	_ context.Context, ownerID string, limit int,
) ([]AssessmentResultDTO, error) {
	s.seenOwner, s.seenLimit = ownerID, limit
	return s.assessments, s.err
}

func (s *learnerReadStore) ListActivity(_ context.Context, ownerID string, limit int) ([]ActivityDayDTO, error) {
	s.seenOwner, s.seenLimit = ownerID, limit
	return s.activity, s.err
}

// typeAlongReadStore adds the optional type-along surface. It is separate from
// learnerReadStore so the "store does not implement it" branch stays reachable.
type typeAlongReadStore struct {
	learnerReadStore

	progress   []TypeAlongProgressDTO
	enrollment *EnrollmentDTO
	cleared    bool
	completeID string
}

func (s *typeAlongReadStore) ListTypeAlongProgress(
	_ context.Context, ownerID string, limit int,
) ([]TypeAlongProgressDTO, error) {
	s.seenOwner, s.seenLimit = ownerID, limit
	return s.progress, s.err
}

func (s *typeAlongReadStore) UpsertTypeAlongProgress(
	_ context.Context, _ string, items []TypeAlongProgressDTO,
) ([]TypeAlongProgressDTO, error) {
	return items, s.err
}

func (s *typeAlongReadStore) CompleteCourseIfEligible(
	_ context.Context, ownerID, courseID string,
) (*EnrollmentDTO, bool, error) {
	s.seenOwner, s.completeID = ownerID, courseID
	return s.enrollment, s.cleared, s.err
}

func newLearnerReadMux(store Store) *http.ServeMux {
	handler := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{
		ID: "learner-read", IsAnonymous: false,
	}})
	handler.SetProblemGate(openProblemGate{})
	handler.SetMemoryRoomItemGate(openLearningItemGate{})
	mux := http.NewServeMux()
	handler.Register(mux)
	return mux
}

func getLearnerRead(t *testing.T, mux http.Handler, target string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, target, nil))
	return rec
}

func decodeLearnerRead(t *testing.T, rec *httptest.ResponseRecorder) map[string]json.RawMessage {
	t.Helper()
	out := map[string]json.RawMessage{}
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatalf("decode body: %v (%s)", err, rec.Body.String())
	}
	return out
}

func TestLearnerStateReadsAreOwnerScopedAndUseTheirEnvelopeKey(t *testing.T) {
	stamp := time.Date(2026, 3, 1, 12, 0, 0, 0, time.UTC)
	store := &typeAlongReadStore{
		learnerReadStore: learnerReadStore{
			mistakes:    []AttemptDTO{{ID: "a1", ProblemID: "two-sum", Kind: "run", CreatedAt: stamp}},
			reviews:     []ReviewCardDTO{{ProblemID: "two-sum", Due: stamp, UpdatedAt: stamp}},
			notes:       []NoteDTO{{ItemID: "two-sum", Kind: "note", Body: "hi", UpdatedAt: stamp}},
			bookmarks:   []string{"two-sum"},
			enrollments: []EnrollmentDTO{{CourseID: "arrays", EnrolledAt: stamp, UpdatedAt: stamp}},
			reads:       []LessonReadDTO{{ItemID: "lesson-1", ReadAt: stamp}},
			activity:    []ActivityDayDTO{{Date: "2026-03-01", Count: 3}},
		},
		progress: []TypeAlongProgressDTO{{ItemID: "two-sum"}},
	}
	mux := newLearnerReadMux(store)

	cases := []struct {
		name   string
		path   string
		key    string
		expect int
	}{
		{"mistakes", "/api/progress/mistakes", "mistakes", 1},
		{"reviews", "/api/reviews", "cards", 1},
		{"notes", "/api/notes", "notes", 1},
		{"bookmarks", "/api/bookmarks", "itemIds", 1},
		{"enrollments", "/api/enrollments", "enrollments", 1},
		{"reads", "/api/reads", "reads", 1},
		{"activity", "/api/activity", "days", 1},
		{"typealong", "/api/typealong-progress", "progress", 1},
	}
	for _, test := range cases {
		t.Run(test.name, func(t *testing.T) {
			store.seenOwner = ""
			rec := getLearnerRead(t, mux, test.path)
			if rec.Code != http.StatusOK {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
			body := decodeLearnerRead(t, rec)
			raw, ok := body[test.key]
			if !ok {
				t.Fatalf("response has no %q key: %s", test.key, rec.Body.String())
			}
			var rows []json.RawMessage
			if err := json.Unmarshal(raw, &rows); err != nil {
				t.Fatalf("decode %q: %v", test.key, err)
			}
			if len(rows) != test.expect {
				t.Fatalf("%s rows=%d want %d", test.key, len(rows), test.expect)
			}
			if store.seenOwner != "learner-read" {
				t.Fatalf("read must be owner-scoped, store saw %q", store.seenOwner)
			}
		})
	}
}

func TestLearnerStateReadsClampTheClientLimit(t *testing.T) {
	store := &learnerReadStore{}
	mux := newLearnerReadMux(store)

	// Under the cap the client's own limit is honoured...
	if rec := getLearnerRead(t, mux, "/api/activity?limit=7"); rec.Code != http.StatusOK {
		t.Fatalf("status=%d", rec.Code)
	}
	if store.seenLimit != 7 {
		t.Fatalf("limit=%d want 7", store.seenLimit)
	}

	// ...and above it the server cap wins, so one request cannot ask for the
	// whole table.
	if rec := getLearnerRead(t, mux, "/api/activity?limit=100000"); rec.Code != http.StatusOK {
		t.Fatalf("status=%d", rec.Code)
	}
	if store.seenLimit != maxActivityDays {
		t.Fatalf("limit=%d want clamp to %d", store.seenLimit, maxActivityDays)
	}
}

func TestMistakesAndReviewsPageOnBefore(t *testing.T) {
	older := time.Date(2026, 2, 1, 0, 0, 0, 0, time.UTC)
	store := &learnerReadStore{
		mistakesBefore: []AttemptDTO{{ID: "a0", ProblemID: "two-sum", CreatedAt: older}},
		reviewsBefore:  []ReviewCardDTO{{ProblemID: "two-sum", UpdatedAt: older}},
	}
	mux := newLearnerReadMux(store)

	rec := getLearnerRead(t, mux, "/api/progress/mistakes?before=2026-03-01T00:00:00Z&beforeId=11111111-1111-4111-8111-111111111111&limit=1")
	if rec.Code != http.StatusOK {
		t.Fatalf("mistakes status=%d body=%s", rec.Code, rec.Body.String())
	}
	if !store.seenBefore.Equal(time.Date(2026, 3, 1, 0, 0, 0, 0, time.UTC)) {
		t.Fatalf("before not forwarded as UTC, got %v", store.seenBefore)
	}
	// A full page advertises the next cursor; the client pages on this value.
	body := decodeLearnerRead(t, rec)
	if _, ok := body["nextBefore"]; !ok {
		t.Fatalf("a full page must advertise nextBefore: %s", rec.Body.String())
	}

	rec = getLearnerRead(t, mux, "/api/reviews?before=2026-03-01T00:00:00Z&beforeId=two-sum&limit=1")
	if rec.Code != http.StatusOK {
		t.Fatalf("reviews status=%d body=%s", rec.Code, rec.Body.String())
	}
	if _, ok := decodeLearnerRead(t, rec)["nextBefore"]; !ok {
		t.Fatalf("a full review page must advertise nextBefore: %s", rec.Body.String())
	}

	// A short page ends the walk: no cursor, so the client stops instead of
	// re-requesting the same tail forever.
	rec = getLearnerRead(t, mux, "/api/progress/mistakes?before=2026-03-01T00:00:00Z&beforeId=11111111-1111-4111-8111-111111111111&limit=5")
	if _, ok := decodeLearnerRead(t, rec)["nextBefore"]; ok {
		t.Fatalf("a partial page must not advertise nextBefore: %s", rec.Body.String())
	}
}

func TestMistakesAndReviewsRejectUnparseableBefore(t *testing.T) {
	mux := newLearnerReadMux(&learnerReadStore{})
	for _, path := range []string{
		"/api/progress/mistakes?before=yesterday",
		"/api/reviews?before=yesterday",
	} {
		if rec := getLearnerRead(t, mux, path); rec.Code != http.StatusBadRequest {
			t.Errorf("%s status=%d want 400 body=%s", path, rec.Code, rec.Body.String())
		}
	}
}

func TestLearnerStateReadsSurfaceStoreFailuresAs500(t *testing.T) {
	store := &learnerReadStore{err: errors.New("boom")}
	mux := newLearnerReadMux(store)
	for _, path := range []string{
		"/api/progress/mistakes",
		"/api/reviews",
		"/api/notes",
		"/api/bookmarks",
		"/api/enrollments",
		"/api/reads",
		"/api/assessments",
		"/api/activity",
	} {
		if rec := getLearnerRead(t, mux, path); rec.Code != http.StatusInternalServerError {
			t.Errorf("%s status=%d want 500 body=%s", path, rec.Code, rec.Body.String())
		}
	}
}

func TestGetAssessmentsRedactsServerOwnedGradingState(t *testing.T) {
	store := &learnerReadStore{assessments: []AssessmentResultDTO{{
		CheckpointID:       "cp-1",
		BestPct:            80,
		Attempts:           2,
		CorrectQuestionIds: []string{"q1", "q3"},
	}}}
	mux := newLearnerReadMux(store)

	rec := getLearnerRead(t, mux, "/api/assessments")
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	// The answer key never leaves the process: shipping correctQuestionIds
	// hands the learner the graded subset, which is the whole checkpoint.
	var body struct {
		Results []AssessmentResultDTO `json:"results"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if len(body.Results) != 1 {
		t.Fatalf("results=%d want 1", len(body.Results))
	}
	if body.Results[0].CorrectQuestionIds != nil {
		t.Fatalf("correctQuestionIds must be redacted, got %v", body.Results[0].CorrectQuestionIds)
	}
	if body.Results[0].BestPct != 80 {
		t.Fatalf("redaction must not drop the score, got %d", body.Results[0].BestPct)
	}
}

func TestDeleteNoteDefaultsToNoteKindAndValidatesIt(t *testing.T) {
	store := &learnerReadStore{deleted: true}
	mux := newLearnerReadMux(store)

	del := func(target string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodDelete, target, nil))
		return rec
	}

	if rec := del("/api/notes/two-sum"); rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.seenKind != "note" {
		t.Fatalf("missing kind must default to note, got %q", store.seenKind)
	}
	if store.seenItemID != "two-sum" || store.seenOwner != "learner-read" {
		t.Fatalf("delete not scoped: owner=%q item=%q", store.seenOwner, store.seenItemID)
	}

	if rec := del("/api/notes/two-sum?kind=edge_cases"); rec.Code != http.StatusOK {
		t.Fatalf("edge_cases status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.seenKind != "edge_cases" {
		t.Fatalf("kind not forwarded, got %q", store.seenKind)
	}

	// An unknown kind is refused rather than silently treated as "note", which
	// would delete the wrong row.
	if rec := del("/api/notes/two-sum?kind=scratch"); rec.Code != http.StatusBadRequest {
		t.Fatalf("unknown kind status=%d want 400 body=%s", rec.Code, rec.Body.String())
	}
}

func TestDeleteNoteAndReadReport404WhenNothingMatched(t *testing.T) {
	store := &learnerReadStore{deleted: false}
	mux := newLearnerReadMux(store)
	for _, target := range []string{"/api/notes/missing", "/api/reads/missing"} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodDelete, target, nil))
		if rec.Code != http.StatusNotFound {
			t.Errorf("%s status=%d want 404 body=%s", target, rec.Code, rec.Body.String())
		}
	}
}

func TestDeleteReadConfirmsWhenARowWasRemoved(t *testing.T) {
	store := &learnerReadStore{deleted: true}
	mux := newLearnerReadMux(store)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodDelete, "/api/reads/lesson-1", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.seenItemID != "lesson-1" || store.seenOwner != "learner-read" {
		t.Fatalf("delete not scoped: owner=%q item=%q", store.seenOwner, store.seenItemID)
	}
}

func TestCompleteEnrollmentRefusesUntilTheCourseIsCleared(t *testing.T) {
	store := &typeAlongReadStore{cleared: false}
	mux := newLearnerReadMux(store)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/enrollments/arrays/complete", nil))
	// 409, not 200-with-nothing: completion is server-derived, and answering OK
	// would let the client treat an unfinished course as finished.
	if rec.Code != http.StatusConflict {
		t.Fatalf("status=%d want 409 body=%s", rec.Code, rec.Body.String())
	}
	if store.completeID != "arrays" {
		t.Fatalf("courseId not forwarded, got %q", store.completeID)
	}
}

func TestCompleteEnrollmentReturnsTheServerDerivedEnrollment(t *testing.T) {
	done := time.Date(2026, 3, 2, 0, 0, 0, 0, time.UTC)
	store := &typeAlongReadStore{
		cleared: true,
		enrollment: &EnrollmentDTO{
			CourseID: "arrays", Progress: 1, CompletedAt: &done, UpdatedAt: done,
		},
	}
	mux := newLearnerReadMux(store)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/enrollments/arrays/complete", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body struct {
		Enrollment *EnrollmentDTO `json:"enrollment"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if body.Enrollment == nil || body.Enrollment.CompletedAt == nil {
		t.Fatalf("completed enrollment must carry completedAt: %s", rec.Body.String())
	}
}

func TestTypeAlongAndCompleteRefuseAStoreWithoutTheSurface(t *testing.T) {
	// learnerReadStore deliberately omits the type-along methods: the handler
	// must answer 501 rather than panic on the failed type assertion.
	mux := newLearnerReadMux(&learnerReadStore{})

	if rec := getLearnerRead(t, mux, "/api/typealong-progress"); rec.Code != http.StatusNotImplemented {
		t.Fatalf("typealong status=%d want 501 body=%s", rec.Code, rec.Body.String())
	}
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/enrollments/arrays/complete", nil))
	if rec.Code != http.StatusNotImplemented {
		t.Fatalf("complete status=%d want 501 body=%s", rec.Code, rec.Body.String())
	}
}

func TestLearnerStatePathIDsRefuseInvalidUTF8(t *testing.T) {
	store := &learnerReadStore{deleted: true}
	mux := newLearnerReadMux(store)
	for _, target := range []string{"/api/notes/%FF", "/api/notes/two-sum%C3"} {
		store.seenItemID = "untouched"
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodDelete, target, nil))
		// Postgres refuses invalid UTF-8 in a text parameter (22021), so
		// reaching the store answered 500 for what is a malformed request.
		if rec.Code != http.StatusBadRequest || store.seenItemID != "untouched" {
			t.Fatalf("%s: status=%d store saw %q", target, rec.Code, store.seenItemID)
		}
	}
	if _, ok := cleanLearningID("two-sum\xff"); ok {
		t.Fatal("sync rows with invalid UTF-8 ids must be rejected per row, not fail the batch")
	}
}
