package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type itemAccessCaptureStore struct {
	Store
	notes             []NoteDTO
	drafts            []CodeDraftDTO
	problemTags       []ProblemTagDTO
	existingBookmarks []string
	existingTags      []ProblemTagDTO
	enrollments       []EnrollmentDTO
	reads             []LessonReadDTO
}

type preservedEnrollmentStore struct {
	itemAccessCaptureStore
	rows []EnrollmentDTO
}

func (s *preservedEnrollmentStore) ListEnrollments(context.Context, string, int) ([]EnrollmentDTO, error) {
	return s.rows, nil
}

func (s *preservedEnrollmentStore) UpsertEnrollments(
	_ context.Context, _ string, items []EnrollmentDTO,
) ([]EnrollmentDTO, error) {
	s.enrollments = append([]EnrollmentDTO(nil), items...)
	return s.rows, nil
}

func (s *itemAccessCaptureStore) UpsertNotes(
	_ context.Context, _ string, items []NoteDTO,
) ([]NoteDTO, error) {
	s.notes = append([]NoteDTO(nil), items...)
	return items, nil
}

func (s *itemAccessCaptureStore) UpsertDrafts(
	_ context.Context, _ string, items []CodeDraftDTO,
) ([]CodeDraftDTO, error) {
	s.drafts = append([]CodeDraftDTO(nil), items...)
	return items, nil
}

func (s *itemAccessCaptureStore) ListBookmarks(
	context.Context, string, int,
) ([]string, error) {
	return append([]string(nil), s.existingBookmarks...), nil
}

func (s *itemAccessCaptureStore) ListProblemTags(
	context.Context, string, int,
) ([]ProblemTagDTO, error) {
	return append([]ProblemTagDTO(nil), s.existingTags...), nil
}

func (s *itemAccessCaptureStore) ReplaceProblemTags(
	_ context.Context, _ string, build func([]ProblemTagDTO) ([]ProblemTagDTO, error),
) ([]ProblemTagDTO, error) {
	items, err := build(append([]ProblemTagDTO(nil), s.existingTags...))
	if err != nil {
		return nil, err
	}
	s.problemTags = append([]ProblemTagDTO(nil), items...)
	return items, nil
}

// The PUT handler reads the stored rows before it writes: nothing stored yet.
func (s *itemAccessCaptureStore) ListEnrollments(context.Context, string, int) ([]EnrollmentDTO, error) {
	return nil, nil
}

func (s *itemAccessCaptureStore) UpsertEnrollments(
	_ context.Context, _ string, items []EnrollmentDTO,
) ([]EnrollmentDTO, error) {
	s.enrollments = append([]EnrollmentDTO(nil), items...)
	return items, nil
}

func (s *itemAccessCaptureStore) PublishedReadingIDs(
	_ context.Context, ids []string,
) (map[string]struct{}, error) {
	out := make(map[string]struct{}, len(ids))
	for _, id := range ids {
		out[id] = struct{}{}
	}
	return out, nil
}

func (s *itemAccessCaptureStore) UpsertReads(
	_ context.Context, _ string, items []LessonReadDTO,
) ([]LessonReadDTO, error) {
	s.reads = append([]LessonReadDTO(nil), items...)
	return items, nil
}

func itemAccessHandler(store Store) *Handler {
	h := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{
		ID: "learner-free", PlanID: "free",
	}})
	h.SetMemoryRoomItemGate(memoryRoomItemGateStub{
		"free-item": true, "premium-item": false, "premium-old": false,
	})
	return h
}

func putLearnerState(t *testing.T, h *Handler, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPut, path, strings.NewReader(body))
	switch path {
	case "/api/notes":
		h.handlePutNotes(rec, req)
	case "/api/drafts":
		h.handlePutDrafts(rec, req)
	case "/api/problem-tags":
		h.handlePutProblemTags(rec, req)
	case "/api/enrollments":
		h.handlePutEnrollments(rec, req)
	default:
		t.Fatalf("unsupported path %s", path)
	}
	if rec.Code != http.StatusOK {
		t.Fatalf("PUT %s status=%d body=%s", path, rec.Code, rec.Body.String())
	}
	return rec
}

func TestItemBoundContinuityWritesRequireCatalogAccess(t *testing.T) {
	store := &itemAccessCaptureStore{
		existingBookmarks: []string{"premium-old"},
		existingTags:      []ProblemTagDTO{{ItemID: "premium-old", Tags: []string{"later"}}},
	}
	h := itemAccessHandler(store)

	putLearnerState(t, h, "/api/notes", `{"notes":[{"itemId":"free-item","body":"ok"},{"itemId":"premium-item","body":"blocked"}]}`)
	if len(store.notes) != 1 || store.notes[0].ItemID != "free-item" {
		t.Fatalf("notes=%+v", store.notes)
	}

	putLearnerState(t, h, "/api/drafts", `{"drafts":[{"itemId":"free-item","language":"go"},{"itemId":"premium-item","language":"go"}]}`)
	if len(store.drafts) != 1 || store.drafts[0].ItemID != "free-item" {
		t.Fatalf("drafts=%+v", store.drafts)
	}

	putLearnerState(t, h, "/api/problem-tags", `{"items":[{"itemId":"free-item","tags":["next"]},{"itemId":"premium-item","tags":["blocked"]}]}`)
	if len(store.problemTags) != 2 || store.problemTags[0].ItemID != "free-item" || store.problemTags[1].ItemID != "premium-old" {
		t.Fatalf("problem tags=%+v", store.problemTags)
	}

	putLearnerState(t, h, "/api/enrollments", `{"enrollments":[{"courseId":"arrays","lastItemId":"premium-item"}]}`)
	if len(store.enrollments) != 1 || store.enrollments[0].LastItemID != "" {
		t.Fatalf("enrollments=%+v", store.enrollments)
	}
}

func TestEnrollmentResponsesHideRetainedLockedResumeItem(t *testing.T) {
	store := &preservedEnrollmentStore{rows: []EnrollmentDTO{
		{CourseID: "arrays", LastItemID: "premium-old"},
		{CourseID: "lists", LastItemID: "free-item"},
	}}
	h := itemAccessHandler(store)
	checkResponse := func(rec *httptest.ResponseRecorder) {
		t.Helper()
		if rec.Code != http.StatusOK {
			t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
		}
		var body struct {
			Enrollments []EnrollmentDTO `json:"enrollments"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		if len(body.Enrollments) != 2 || body.Enrollments[0].LastItemID != "" || body.Enrollments[1].LastItemID != "free-item" {
			t.Fatalf("enrollment resume access was not applied: %+v", body.Enrollments)
		}
	}

	get := httptest.NewRecorder()
	h.handleGetEnrollments(get, httptest.NewRequest(http.MethodGet, "/api/enrollments", nil))
	checkResponse(get)
	put := putLearnerState(t, h, "/api/enrollments", `{"enrollments":[{"courseId":"arrays","lastItemId":"premium-item"}]}`)
	if len(store.enrollments) != 1 || store.enrollments[0].LastItemID != "" {
		t.Fatalf("locked resume item reached store: %+v", store.enrollments)
	}
	checkResponse(put)
}

func TestCompletedEnrollmentHidesRetainedLockedResumeItem(t *testing.T) {
	store := &typeAlongReadStore{
		cleared:    true,
		enrollment: &EnrollmentDTO{CourseID: "arrays", LastItemID: "premium-old", Progress: 1},
	}
	h := itemAccessHandler(store)
	req := httptest.NewRequest(http.MethodPost, "/api/enrollments/arrays/complete", nil)
	req.SetPathValue("courseId", "arrays")
	rec := httptest.NewRecorder()
	h.handleCompleteEnrollment(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body struct {
		Enrollment EnrollmentDTO `json:"enrollment"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.Enrollment.LastItemID != "" || body.Enrollment.Progress != 1 {
		t.Fatalf("completed enrollment exposed locked resume: %+v", body.Enrollment)
	}
	if store.enrollment.LastItemID != "premium-old" {
		t.Fatalf("stored resume item was mutated: %+v", store.enrollment)
	}
}

func TestItemBoundContinuityWritesFailClosedWithoutCatalogGate(t *testing.T) {
	store := &itemAccessCaptureStore{}
	h := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{ID: "learner-free"}})
	putLearnerState(t, h, "/api/notes", `{"notes":[{"itemId":"free-item","body":"unverified"}]}`)
	if len(store.notes) != 0 {
		t.Fatalf("ungated notes persisted: %+v", store.notes)
	}
}

func TestScratchPadNoteIsNotDroppedByItemLockFilter(t *testing.T) {
	for name, h := range map[string]func(Store) *Handler{
		"gated": itemAccessHandler,
		"ungated": func(s Store) *Handler {
			return NewHandler(s, coachingTestAuth{profile: &identitykit.Profile{ID: "learner-free"}})
		},
	} {
		t.Run(name, func(t *testing.T) {
			store := &itemAccessCaptureStore{}
			putLearnerState(t, h(store), "/api/notes", `{"notes":[{"itemId":"my-scratch-pad","body":"todo"}]}`)
			if len(store.notes) != 1 || store.notes[0].ItemID != scratchPadItemID {
				t.Fatalf("scratch note dropped: %+v", store.notes)
			}
		})
	}
}

func TestLessonReadTrackingRequiresCatalogAccessAndFailsClosed(t *testing.T) {
	store := &itemAccessCaptureStore{}
	h := itemAccessHandler(store)
	rec := httptest.NewRecorder()
	h.handlePutReads(rec, httptest.NewRequest(http.MethodPut, "/api/reads", strings.NewReader(
		`{"reads":[{"itemId":"free-item"},{"itemId":"premium-item"}]}`,
	)))
	if rec.Code != http.StatusOK || len(store.reads) != 1 || store.reads[0].ItemID != "free-item" {
		t.Fatalf("status=%d reads=%+v body=%s", rec.Code, store.reads, rec.Body.String())
	}

	store.reads = nil
	h = NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{ID: "learner-free"}})
	rec = httptest.NewRecorder()
	h.handlePutReads(rec, httptest.NewRequest(http.MethodPut, "/api/reads", strings.NewReader(
		`{"reads":[{"itemId":"free-item"}]}`,
	)))
	if rec.Code != http.StatusOK || len(store.reads) != 0 {
		t.Fatalf("missing gate status=%d reads=%+v body=%s", rec.Code, store.reads, rec.Body.String())
	}
}
