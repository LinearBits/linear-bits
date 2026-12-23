package learning

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type coachingTestAuth struct {
	profile *identitykit.Profile
}

func (a coachingTestAuth) ProfileFromRequest(
	context.Context,
	*http.Request,
) (*identitykit.Profile, int, string) {
	return a.profile, 0, ""
}

type coachingTestStore struct {
	Store
	shareLearnerID   string
	shareEducatorID  string
	shareScopes      []string
	assignmentOwner  string
	assignmentInput  AssignmentInput
	assignmentStatus string
	assignmentErr    error
	noteErr          error
	educatorOwner    string
	learnerErr       error
	assignments      []Assignment
	notes            []CoachingNote
}

func (s *coachingTestStore) PublishedCatalogItemIDs(
	_ context.Context, itemIDs []string,
) (map[string]struct{}, error) {
	out := make(map[string]struct{}, len(itemIDs))
	for _, id := range itemIDs {
		out[id] = struct{}{}
	}
	return out, nil
}

func (s *coachingTestStore) ListEligibleEducators(
	_ context.Context,
	learnerID string,
	_ int,
) ([]CoachingPeer, error) {
	s.educatorOwner = learnerID
	return []CoachingPeer{{ID: "educator-1", DisplayName: "Coach Ada"}}, nil
}

func (s *coachingTestStore) ListCoachingShares(_ context.Context, learnerID string) ([]LearnerSharing, error) {
	s.shareLearnerID = learnerID
	return []LearnerSharing{}, nil
}

func (s *coachingTestStore) SaveCoachingShare(
	_ context.Context,
	learnerID, educatorID string,
	scopes []string,
) (*LearnerSharing, error) {
	s.shareLearnerID = learnerID
	s.shareEducatorID = educatorID
	s.shareScopes = scopes
	return &LearnerSharing{EducatorID: educatorID, Scopes: scopes}, nil
}

func (s *coachingTestStore) ListLearnerAssignments(context.Context, string) ([]Assignment, error) {
	if s.assignments != nil {
		return s.assignments, nil
	}
	return []Assignment{}, nil
}

func (s *coachingTestStore) UpdateLearnerAssignmentStatus(
	_ context.Context,
	_ string,
	_ string,
	status string,
) (*Assignment, error) {
	s.assignmentStatus = status
	return &Assignment{ContractVersion: LearningContractVersion, ID: "assignment-1"}, nil
}

func (s *coachingTestStore) ListEducatorLearners(
	context.Context,
	string,
	int,
) ([]CoachingPeer, error) {
	return []CoachingPeer{}, nil
}

func (s *coachingTestStore) GetEducatorLearner(
	context.Context,
	string,
	string,
) (*EducatorLearnerDetail, error) {
	if s.learnerErr != nil {
		return nil, s.learnerErr
	}
	assignments := s.assignments
	if assignments == nil {
		assignments = []Assignment{}
	}
	notes := s.notes
	if notes == nil {
		notes = []CoachingNote{}
	}
	return &EducatorLearnerDetail{
		ContractVersion: LearningContractVersion,
		Assignments:     assignments,
		CoachingNotes:   notes,
	}, nil
}

func (s *coachingTestStore) CreateAssignment(
	_ context.Context,
	educatorID string,
	input AssignmentInput,
) (*Assignment, error) {
	s.assignmentOwner = educatorID
	s.assignmentInput = input
	if s.assignmentErr != nil {
		return nil, s.assignmentErr
	}
	now := time.Now().UTC()
	return &Assignment{
		ContractVersion: LearningContractVersion,
		ID:              "assignment-1", LearnerID: input.LearnerID, Title: input.Title,
		ItemIDs: input.ItemIDs, Status: input.Status, CreatedBy: educatorID,
		AssignedAt: now, UpdatedAt: now,
	}, nil
}

func (s *coachingTestStore) UpdateAssignment(
	context.Context,
	string,
	string,
	AssignmentInput,
) (*Assignment, error) {
	return &Assignment{ContractVersion: LearningContractVersion, ID: "assignment-1"}, nil
}

func (s *coachingTestStore) CreateCoachingNote(
	context.Context,
	string,
	string,
	string,
) (*CoachingNote, error) {
	return nil, s.noteErr
}

func (s *coachingTestStore) UpdateCoachingNote(
	context.Context,
	string,
	string,
	string,
) (*CoachingNote, error) {
	return nil, s.noteErr
}

func (s *coachingTestStore) DeleteCoachingNote(context.Context, string, string) (bool, error) {
	return true, nil
}

type coachingPageTestStore struct {
	*coachingTestStore
	assignmentLimit  int
	assignmentCursor *assignmentPageCursor
	notesCursor      *coachingNotePageCursor
}

func (s *coachingPageTestStore) ListLearnerAssignmentsPage(
	_ context.Context,
	_ string,
	cursor *assignmentPageCursor,
	limit int,
) ([]Assignment, *assignmentPageCursor, error) {
	s.assignmentLimit = limit
	s.assignmentCursor = cursor
	now := time.Date(2026, 8, 30, 12, 0, 0, 0, time.UTC)
	return []Assignment{{
			ID: "11111111-1111-4111-8111-111111111111", AssignedAt: now,
		}}, &assignmentPageCursor{
			AssignedAt: now,
			ID:         "11111111-1111-4111-8111-111111111111",
		}, nil
}

func (s *coachingPageTestStore) GetEducatorLearnerPage(
	_ context.Context,
	_, _ string,
	assignmentsCursor *assignmentPageCursor,
	notesCursor *coachingNotePageCursor,
	limit int,
) (
	*EducatorLearnerDetail,
	*assignmentPageCursor,
	*coachingNotePageCursor,
	error,
) {
	s.assignmentLimit = limit
	s.assignmentCursor = assignmentsCursor
	s.notesCursor = notesCursor
	now := time.Date(2026, 8, 30, 12, 0, 0, 0, time.UTC)
	return &EducatorLearnerDetail{
			ContractVersion: LearningContractVersion,
			Assignments:     []Assignment{},
			CoachingNotes:   []CoachingNote{},
		}, &assignmentPageCursor{
			AssignedAt: now,
			ID:         "22222222-2222-4222-8222-222222222222",
		}, &coachingNotePageCursor{
			CreatedAt: now,
			ID:        "33333333-3333-4333-8333-333333333333",
		}, nil
}

func TestCoachingListPaginationClampsLimitsAndRoundTripsCursors(t *testing.T) {
	store := &coachingPageTestStore{coachingTestStore: &coachingTestStore{}}
	mux := educatorMux(store, nil, learnerProfile())

	rec := getEducator(t, mux, "/api/assignments?limit=999")
	if rec.Code != http.StatusOK || store.assignmentLimit != maxLimit {
		t.Fatalf("status=%d limit=%d body=%s", rec.Code, store.assignmentLimit, rec.Body.String())
	}
	if rec.Header().Get("Cache-Control") != "private, no-store" ||
		rec.Header().Get("Pragma") != "no-cache" {
		t.Fatalf("assignment cache headers=%v", rec.Header())
	}
	var assignmentBody struct {
		NextCursor string `json:"nextCursor"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &assignmentBody); err != nil || assignmentBody.NextCursor == "" {
		t.Fatalf("decode assignment page: err=%v body=%s", err, rec.Body.String())
	}
	rec = getEducator(t, mux, "/api/assignments?limit=bad&cursor="+assignmentBody.NextCursor)
	if rec.Code != http.StatusOK || store.assignmentLimit != defaultLimit || store.assignmentCursor == nil {
		t.Fatalf("cursor round trip status=%d limit=%d cursor=%+v body=%s",
			rec.Code, store.assignmentLimit, store.assignmentCursor, rec.Body.String())
	}

	store = &coachingPageTestStore{coachingTestStore: &coachingTestStore{}}
	mux = educatorMux(store, nil, editorProfile())
	rec = getEducator(t, mux, "/api/educator/learners/44444444-4444-4444-8444-444444444444?limit=1")
	if rec.Code != http.StatusOK || store.assignmentLimit != 1 {
		t.Fatalf("detail status=%d limit=%d body=%s", rec.Code, store.assignmentLimit, rec.Body.String())
	}
	var detail EducatorLearnerDetail
	if err := json.Unmarshal(rec.Body.Bytes(), &detail); err != nil ||
		detail.AssignmentsNextCursor == "" || detail.CoachingNotesNextCursor == "" {
		t.Fatalf("decode educator page: err=%v detail=%+v body=%s", err, detail, rec.Body.String())
	}
	rec = getEducator(t, mux,
		"/api/educator/learners/44444444-4444-4444-8444-444444444444?assignmentsCursor="+
			detail.AssignmentsNextCursor+"&coachingNotesCursor="+detail.CoachingNotesNextCursor)
	if rec.Code != http.StatusOK || store.assignmentCursor == nil || store.notesCursor == nil {
		t.Fatalf("detail cursor round trip status=%d assignments=%+v notes=%+v body=%s",
			rec.Code, store.assignmentCursor, store.notesCursor, rec.Body.String())
	}
}

func TestCoachingListPaginationRejectsInvalidCursors(t *testing.T) {
	tests := []struct {
		name    string
		profile *identitykit.Profile
		path    string
	}{
		{"learner assignments", learnerProfile(), "/api/assignments?cursor=invalid"},
		{"educator assignments", editorProfile(), "/api/educator/learners/44444444-4444-4444-8444-444444444444?assignmentsCursor=invalid"},
		{"educator notes", editorProfile(), "/api/educator/learners/44444444-4444-4444-8444-444444444444?coachingNotesCursor=invalid"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			store := &coachingPageTestStore{coachingTestStore: &coachingTestStore{}}
			rec := getEducator(t, educatorMux(store, nil, tc.profile), tc.path)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
		})
	}
}

func TestLearnerControlsOwnCoachingShare(t *testing.T) {
	store := &coachingTestStore{}
	handler := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{
		ID: "learner-authenticated", IsAnonymous: false,
	}})
	mux := http.NewServeMux()
	handler.Register(mux)

	req := httptest.NewRequest(
		http.MethodPut,
		"/api/coaching/sharing/22222222-2222-4222-8222-222222222222",
		strings.NewReader(`{"scopes":[" progress ","reviews","assignments","notes","progress"]}`),
	)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.shareLearnerID != "learner-authenticated" ||
		store.shareEducatorID != "22222222-2222-4222-8222-222222222222" {
		t.Fatalf("share owner was not derived from auth: %+v", store)
	}
	if !slices.Equal(store.shareScopes, []string{"progress", "reviews", "assignments", "notes"}) {
		t.Fatalf("scopes=%v", store.shareScopes)
	}
}

func TestEligibleEducatorsDeriveLearnerFromAuthentication(t *testing.T) {
	store := &coachingTestStore{}
	handler := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{
		ID: "learner-authenticated", IsAnonymous: false, IsAdmin: true, AdminRole: "owner",
	}})
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/coaching/educators", nil))
	if rec.Code != http.StatusOK || store.shareLearnerID != "learner-authenticated" {
		t.Fatalf("status=%d owner=%q body=%s", rec.Code, store.shareLearnerID, rec.Body.String())
	}
	if store.educatorOwner != "" {
		t.Fatalf("learner educators route dumped staff directory for owner=%q", store.educatorOwner)
	}
	if !strings.Contains(rec.Body.String(), `"educators":[]`) {
		t.Fatalf("want empty educators list, body=%s", rec.Body.String())
	}
}

func TestEligibleEducatorsEmptyWithoutConsent(t *testing.T) {
	store := &coachingTestStore{}
	handler := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{
		ID: "learner-authenticated", IsAnonymous: false,
	}})
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/coaching/educators", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	if !strings.Contains(rec.Body.String(), `"educators":[]`) {
		t.Fatalf("want empty educators list, body=%s", rec.Body.String())
	}
}

func TestEducatorAssignmentDerivesCreatorAndNormalizesItems(t *testing.T) {
	store := &coachingTestStore{}
	handler := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{
		ID: "educator-authenticated", IsAnonymous: false, AdminRole: "editor",
	}})
	mux := http.NewServeMux()
	handler.Register(mux)

	req := httptest.NewRequest(
		http.MethodPost,
		"/api/educator/assignments",
		strings.NewReader(`{
			"learnerId":"11111111-1111-4111-8111-111111111111",
			"title":"  Arrays repair  ",
			"itemIds":[" two-sum ","two-sum","three-sum"],
			"status":"completed"
		}`),
	)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.assignmentOwner != "educator-authenticated" {
		t.Fatalf("creator=%q", store.assignmentOwner)
	}
	if store.assignmentInput.Title != "Arrays repair" ||
		store.assignmentInput.Status != "assigned" ||
		len(store.assignmentInput.ItemIDs) != 2 {
		t.Fatalf("input=%+v", store.assignmentInput)
	}
}

func TestAssignmentCatalogValidationFailsClosedWhenUnwired(t *testing.T) {
	h := NewHandler(&struct{ Store }{}, nil)
	err := h.validateAssignmentCatalogItems(context.Background(), []string{"two-sum"})
	if !errors.Is(err, errAssignmentCatalogUnavailable) {
		t.Fatalf("catalog-less assignment validation error=%v", err)
	}
}

func TestCoachingNotesRequireLearnerConsent(t *testing.T) {
	store := &coachingTestStore{noteErr: ErrCoachingConsentRequired}
	handler := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{
		ID: "educator-1", IsAnonymous: false, AdminRole: "editor",
	}})
	mux := http.NewServeMux()
	handler.Register(mux)

	req := httptest.NewRequest(
		http.MethodPost,
		"/api/educator/learners/11111111-1111-4111-8111-111111111111/notes",
		strings.NewReader(`{"body":"Practice the invariant next session."}`),
	)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestEducatorAssignmentRequiresLearnerConsent(t *testing.T) {
	store := &coachingTestStore{assignmentErr: ErrCoachingConsentRequired}
	handler := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{
		ID: "educator-1", IsAnonymous: false, AdminRole: "editor",
	}})
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPost,
		"/api/educator/assignments",
		strings.NewReader(`{
			"learnerId":"44444444-4444-4444-8444-444444444444",
			"title":"Arrays repair",
			"itemIds":["two-sum"]
		}`),
	))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestEducatorRoutesRejectOrdinaryLearner(t *testing.T) {
	handler := NewHandler(&coachingTestStore{}, coachingTestAuth{profile: &identitykit.Profile{
		ID: "learner-1", IsAnonymous: false,
	}})
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/educator/learners", nil))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestLearnerCannotCancelAssignment(t *testing.T) {
	handler := NewHandler(&coachingTestStore{}, coachingTestAuth{profile: &identitykit.Profile{
		ID: "learner-1", IsAnonymous: false,
	}})
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPatch,
		"/api/assignments/33333333-3333-4333-8333-333333333333",
		strings.NewReader(`{"status":"cancelled"}`),
	))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestEducatorCannotOpenUnsharedLearner(t *testing.T) {
	handler := NewHandler(&coachingTestStore{
		learnerErr: ErrCoachingConsentRequired,
	}, coachingTestAuth{profile: &identitykit.Profile{
		ID: "educator-1", IsAnonymous: false, AdminRole: "editor",
	}})
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodGet,
		"/api/educator/learners/11111111-1111-4111-8111-111111111111",
		nil,
	))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

// "Mark complete" in Profile → Assignments is a learner-owned transition; only
// cancelling stays educator-only. Rejecting `completed` made that button fail
// with "invalid learner assignment status" for every learner.
func TestLearnerMayCompleteOwnAssignment(t *testing.T) {
	const path = "/api/assignments/11111111-1111-4111-8111-111111111111"
	for _, tc := range []struct {
		name   string
		status string
		want   int
	}{
		{"completed", "completed", http.StatusOK},
		{"in_progress", "in_progress", http.StatusOK},
		{"cancelled", "cancelled", http.StatusBadRequest},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := &coachingTestStore{}
			handler := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{
				ID: "learner-authenticated", IsAnonymous: false,
			}})
			mux := http.NewServeMux()
			handler.Register(mux)

			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(
				http.MethodPatch, path, strings.NewReader(`{"status":"`+tc.status+`"}`),
			))
			if rec.Code != tc.want {
				t.Fatalf("status=%d want %d body=%s", rec.Code, tc.want, rec.Body.String())
			}
			if tc.want == http.StatusOK && store.assignmentStatus != tc.status {
				t.Fatalf("stored status=%q want %q", store.assignmentStatus, tc.status)
			}
		})
	}
}

func TestCoachingRoutesRejectMalformedUUIDs(t *testing.T) {
	learner := &identitykit.Profile{ID: "learner-authenticated", IsAnonymous: false}
	educator := &identitykit.Profile{
		ID: "educator-authenticated", IsAnonymous: false, AdminRole: "editor",
	}
	tests := []struct {
		name    string
		method  string
		path    string
		body    string
		profile *identitykit.Profile
	}{
		{"share educator", http.MethodPut, "/api/coaching/sharing/not-a-uuid", `{"scopes":["progress"]}`, learner},
		{"learner assignment", http.MethodPatch, "/api/assignments/not-a-uuid", `{"status":"in_progress"}`, learner},
		{"learner detail", http.MethodGet, "/api/educator/learners/not-a-uuid", "", educator},
		{"assignment learner", http.MethodPost, "/api/educator/assignments", `{"learnerId":"not-a-uuid","title":"Arrays","itemIds":["two-sum"]}`, educator},
		{"assignment id", http.MethodPut, "/api/educator/assignments/not-a-uuid", `{"title":"Arrays","itemIds":["two-sum"]}`, educator},
		{"note learner", http.MethodPost, "/api/educator/learners/not-a-uuid/notes", `{"body":"Practice."}`, educator},
		{"note id", http.MethodPut, "/api/educator/notes/not-a-uuid", `{"body":"Practice."}`, educator},
		{"delete note id", http.MethodDelete, "/api/educator/notes/not-a-uuid", "", educator},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			handler := NewHandler(&coachingTestStore{}, coachingTestAuth{profile: tc.profile})
			mux := http.NewServeMux()
			handler.Register(mux)
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(tc.method, tc.path, strings.NewReader(tc.body)))
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
			}
		})
	}
}

func TestUnpagedCoachingFallbackRefusesSilentTruncation(t *testing.T) {
	assignments := make([]Assignment, defaultLimit+1)
	for i := range assignments {
		assignments[i] = Assignment{ID: fmt.Sprintf("assignment-%d", i)}
	}
	store := &coachingTestStore{assignments: assignments}
	mux := educatorMux(store, nil, learnerProfile())
	rec := getEducator(t, mux, "/api/assignments")
	if rec.Code != http.StatusNotImplemented {
		t.Fatalf("status=%d want 501 body=%s", rec.Code, rec.Body.String())
	}

	store.notes = make([]CoachingNote, defaultLimit+1)
	mux = educatorMux(store, nil, editorProfile())
	rec = getEducator(t, mux, "/api/educator/learners/44444444-4444-4444-8444-444444444444")
	if rec.Code != http.StatusNotImplemented {
		t.Fatalf("educator status=%d want 501 body=%s", rec.Code, rec.Body.String())
	}
}

func TestNormalizeAssignmentInputKeepsStatusWhenOmittedOnUpdate(t *testing.T) {
	base := AssignmentInput{Title: "Graphs week", ItemIDs: []string{"bfs"}}
	updated, err := normalizeAssignmentInput(base, false)
	if err != nil || updated.Status != "" {
		t.Fatalf("update without status = %q, %v; want empty status kept for the repository", updated.Status, err)
	}
	base.LearnerID = "00000000-0000-0000-0000-000000000001"
	created, err := normalizeAssignmentInput(base, true)
	if err != nil || created.Status != "assigned" {
		t.Fatalf("create status = %q, %v; want assigned", created.Status, err)
	}
	base.Status = "completed"
	if _, err := normalizeAssignmentInput(base, false); err == nil {
		t.Fatal("educator update to a terminal status must be rejected")
	}
}
