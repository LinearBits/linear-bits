package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
)

// enrollmentLatchStore holds the server's current rows and records what the
// handler asks it to write.
type enrollmentLatchStore struct {
	Store
	existing []EnrollmentDTO
	got      []EnrollmentDTO
}

func (s *enrollmentLatchStore) ListEnrollments(_ context.Context, _ string, _ int) ([]EnrollmentDTO, error) {
	return s.existing, nil
}

func (s *enrollmentLatchStore) UpsertEnrollments(
	_ context.Context, _ string, items []EnrollmentDTO,
) ([]EnrollmentDTO, error) {
	s.got = append(s.got, items...)
	return items, nil
}

func newEnrollmentsMux(store Store) *http.ServeMux {
	handler := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{
		ID: "learner-enrolled", IsAnonymous: false,
	}})
	handler.SetMemoryRoomItemGate(openLearningItemGate{})
	mux := http.NewServeMux()
	handler.Register(mux)
	return mux
}

func putEnrollments(t *testing.T, mux http.Handler, body string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(http.MethodPut, "/api/enrollments", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func TestPutEnrollmentsPassesResumeTimestampsToStorage(t *testing.T) {
	store := &enrollmentLatchStore{}
	mux := newEnrollmentsMux(store)
	rec := putEnrollments(t, mux, `{"enrollments":[
		{"courseId":"arrays","lastItemId":"arrays-lesson-3","updatedAt":"2026-10-19T09:00:00Z"},
		{"courseId":"graphs","lastItemId":"graphs-lesson-4"}
	]}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.got) != 2 || store.got[0].LastItemID != "arrays-lesson-3" ||
		store.got[0].UpdatedAt.Format(time.RFC3339) != "2026-10-19T09:00:00Z" || !store.got[1].UpdatedAt.IsZero() {
		t.Fatalf("unexpected enrollment write: %+v", store.got)
	}
}

func assertEmptyEnrollments(t *testing.T, rec *httptest.ResponseRecorder) {
	t.Helper()
	var body struct {
		Enrollments []EnrollmentDTO `json:"enrollments"`
	}
	if rec.Code != http.StatusOK || json.Unmarshal(rec.Body.Bytes(), &body) != nil ||
		body.Enrollments == nil || len(body.Enrollments) != 0 {
		t.Fatalf("want an empty enrollments array, got status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestGetEnrollmentsEmptyCollectionAnswersAList(t *testing.T) {
	for _, rows := range [][]EnrollmentDTO{nil, {}} {
		mux := newEnrollmentsMux(&enrollmentLatchStore{existing: rows})
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/enrollments", nil))
		assertEmptyEnrollments(t, rec)
	}
}

func TestPutEnrollmentsEmptyCollectionWritesNothingAndAnswersAList(t *testing.T) {
	store := &enrollmentLatchStore{}
	mux := newEnrollmentsMux(store)

	rec := putEnrollments(t, mux, `{"enrollments":[]}`)
	assertEmptyEnrollments(t, rec)
	if len(store.got) != 0 {
		t.Fatalf("stored=%+v, want nothing", store.got)
	}
}

// A catalog outage is not a paywall. GET answered 200 with every "Continue"
// pointer blanked, which the client applied as the record; PUT dropped every
// pushed pointer and still answered 200, so the move was silently lost.
func TestEnrollmentsAnswer503WhenTheItemGateCannotDecide(t *testing.T) {
	store := &enrollmentLatchStore{existing: []EnrollmentDTO{
		{CourseID: "arrays", LastItemID: "arrays-lesson-5", UpdatedAt: time.Now().Add(-time.Hour)},
	}}
	h := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{ID: "learner-enrolled"}})
	h.SetMemoryRoomItemGate(outageItemGate{})
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/enrollments", nil))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("GET status=%d body=%s, want 503", rec.Code, rec.Body.String())
	}
	rec = putEnrollments(t, mux, `{"enrollments":[{"courseId":"arrays","lastItemId":"arrays-lesson-6"}]}`)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("PUT status=%d body=%s, want 503", rec.Code, rec.Body.String())
	}
	if len(store.got) != 0 {
		t.Fatalf("an outage stored %+v", store.got)
	}
}

// lockedLearningItemGate locks exactly the listed ids, checked or not.
type lockedLearningItemGate map[string]bool

func (g lockedLearningItemGate) ItemsLockedForProfileIDs(
	_ context.Context, _ *identitykit.Profile, ids []string,
) map[string]bool {
	out := make(map[string]bool, len(ids))
	for _, id := range ids {
		out[id] = g[id]
	}
	return out
}

func (g lockedLearningItemGate) ItemsLockedForProfileIDsChecked(
	ctx context.Context, p *identitykit.Profile, ids []string,
) (map[string]bool, error) {
	return g.ItemsLockedForProfileIDs(ctx, p, ids), nil
}

// A resume pointer to a locked item is neither stored nor echoed.
func TestEnrollmentsBlankLockedResumePointers(t *testing.T) {
	store := &enrollmentLatchStore{existing: []EnrollmentDTO{
		{CourseID: "graphs", LastItemID: "graphs-pro-lesson", UpdatedAt: time.Now().Add(-time.Hour)},
	}}
	h := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{ID: "learner-enrolled"}})
	h.SetMemoryRoomItemGate(lockedLearningItemGate{"arrays-pro-lesson": true, "graphs-pro-lesson": true})
	mux := http.NewServeMux()
	h.Register(mux)

	rec := putEnrollments(t, mux, `{"enrollments":[{"courseId":"arrays","lastItemId":"arrays-pro-lesson"}]}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("PUT status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.got) != 1 || store.got[0].LastItemID != "" {
		t.Fatalf("stored=%+v, want the locked pointer blanked", store.got)
	}

	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/enrollments", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("GET status=%d body=%s", rec.Code, rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), "graphs-pro-lesson") {
		t.Fatalf("GET echoed a locked resume pointer: %s", rec.Body.String())
	}
}

// A course moved into a pack keeps its old id as an alias. Guest import stored
// the enrollment under the retired id, a second row beside the canonical one.
func TestGuestImportEnrollmentLandsOnTheCanonicalCourse(t *testing.T) {
	itemalias.SetCourseAliases(nil, map[string]string{"old-course": "new-course"})
	t.Cleanup(func() { itemalias.SetCourseAliases(nil, nil) })
	body := guestImportBody{Enrollments: []EnrollmentDTO{{CourseID: "old-course"}}}
	if code, msg := body.validate(); code != 0 {
		t.Fatalf("validate = %d %s", code, msg)
	}
	if got := body.Enrollments[0].CourseID; got != "new-course" {
		t.Fatalf("courseId = %q, want new-course", got)
	}
}
