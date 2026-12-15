package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

/* ------------------------------------------ grade-checkpoint brute-force guard */

func postGradeRaw(h *Handler, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(
		http.MethodPost,
		"/api/learning/grade-checkpoint",
		strings.NewReader(body),
	)
	rec := httptest.NewRecorder()
	h.handleGradeCheckpoint(rec, req)
	return rec
}

func TestGradeCheckpointRequiresWholeAttempt(t *testing.T) {
	h := gradeCheckpointHandler(&gradeTestStore{})
	h.gradeCooldown = 0

	rec := postGradeRaw(h, `{"checkpointId":"cp-1","answers":{"q1":"a"}}`)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("one-question probe was graded: status=%d body=%s", rec.Code, rec.Body.String())
	}
	rec = postGradeRaw(h, `{
		"checkpointId":"cp-1",
		"answers":{"q1":"a","q2":"b","q3":"b","q4":"b"}
	}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("whole attempt refused: status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestGradeCheckpointThrottlesRepeatAttempts(t *testing.T) {
	h := gradeCheckpointHandler(&gradeTestStore{})

	whole := `{"checkpointId":"cp-1","answers":{"q1":"a","q2":"b","q3":"b","q4":"b"}}`
	if rec := postGradeRaw(h, whole); rec.Code != http.StatusOK {
		t.Fatalf("first attempt refused: status=%d body=%s", rec.Code, rec.Body.String())
	}
	rec := postGradeRaw(h, whole)
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("back-to-back attempts unthrottled: status=%d body=%s", rec.Code, rec.Body.String())
	}
	if rec.Header().Get("Retry-After") == "" {
		t.Fatalf("throttled response has no Retry-After header")
	}
	// A different checkpoint is a different budget.
	h.SetCheckpointGradeKeyLoader(gradeTestKeys{key: &CheckpointGradeKey{
		ID: "cp-2", PassPct: 100, QuestionIDs: []string{"q1"},
		CorrectChoiceByQuestion: map[string]string{"q1": "a"},
	}})
	if rec := postGradeRaw(h, `{"checkpointId":"cp-2","answers":{"q1":"a"}}`); rec.Code != http.StatusOK {
		t.Fatalf("throttle leaked across checkpoints: status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestPutAssessmentsCannotForgeAttemptCount(t *testing.T) {
	store := &upsertCaptureStore{}
	h := gradeCheckpointHandler(store)

	req := httptest.NewRequest(http.MethodPut, "/api/assessments", strings.NewReader(`{
		"results": [{"checkpointId": "cp-1", "attempts": 99}]
	}`))
	rec := httptest.NewRecorder()
	h.handlePutAssessments(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("put assessments returned %d: %s", rec.Code, rec.Body.String())
	}
	// Neutral after strip — skip upsert rather than write a zeroed row.
	if len(store.got) != 0 {
		t.Fatalf("neutral assessment upsert should be skipped, got %+v", store.got)
	}
}

/* ------------------------------------------------------------ attempts batch */

type attemptCaptureStore struct {
	Store
	mu         sync.Mutex
	got        []AttemptDTO
	fail       error
	conflictID string
}

func (s *attemptCaptureStore) InsertAttempts(_ context.Context, _ string, items []AttemptDTO) ([]string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.fail != nil {
		return nil, s.fail
	}
	var conflicted []string
	for _, item := range items {
		if s.conflictID != "" && item.ID == s.conflictID {
			conflicted = append(conflicted, item.ID)
			continue
		}
		s.got = append(s.got, item)
	}
	return conflicted, nil
}

func postAttempts(h *Handler, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, "/api/attempts", strings.NewReader(body))
	rec := httptest.NewRecorder()
	h.handlePostAttempts(rec, req)
	return rec
}

func TestPostAttemptsRejectsBatchWithNothingUsable(t *testing.T) {
	store := &attemptCaptureStore{}
	h := NewHandler(store, gradeTestAuth{profile: &identitykit.Profile{ID: "learner-1"}})

	// Every row has an unknown kind, so nothing is written. The all-bad-uuid batch
	// already answers 400; this one used to answer 200 and silently drop the log.
	rec := postAttempts(h, `{"attempts":[
		{"id":"3f2504e0-4f89-11d3-9a0c-0305e82c3301","problemId":"p1","kind":"bogus"},
		{"id":"3f2504e0-4f89-11d3-9a0c-0305e82c3302","problemId":"p1","kind":"also-bogus"}
	]}`)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("all-unusable batch returned %d: %s", rec.Code, rec.Body.String())
	}
	if len(store.got) != 0 {
		t.Fatalf("unusable batch reached the store: %+v", store.got)
	}

	// An empty batch is a no-op sync push, not a client error.
	if rec := postAttempts(h, `{"attempts":[]}`); rec.Code != http.StatusOK {
		t.Fatalf("empty batch returned %d: %s", rec.Code, rec.Body.String())
	}
	// One invalid row no longer fails the batch: the client discards a 400
	// batch wholesale, which took every good queued event with the bad one.
	// The bad row is named in "rejected"; the good one is still decided on.
	h.SetProblemGate(openProblemGate{})
	rec = postAttempts(h, `{"attempts":[
		{"id":"3f2504e0-4f89-11d3-9a0c-0305e82c3303","problemId":"p1","kind":"quiz"},
		{"id":"3f2504e0-4f89-11d3-9a0c-0305e82c3304","problemId":"p1","kind":"bogus"}
	]}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("mixed batch returned %d: %s", rec.Code, rec.Body.String())
	}
	var body struct {
		Rejected []rejectedRow `json:"rejected"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Rejected) != 1 || body.Rejected[0].ItemID != "3f2504e0-4f89-11d3-9a0c-0305e82c3304" {
		t.Fatalf("bad row was not reported: %s", rec.Body.String())
	}
	if len(store.got) != 1 || store.got[0].ID != "3f2504e0-4f89-11d3-9a0c-0305e82c3303" {
		t.Fatalf("good row was not written: %+v", store.got)
	}
}

// One id already stored against different data used to answer 409, which the
// client reads as non-retryable and responds to by erasing the whole queued
// batch — up to a hundred attempts a learner had actually earned. The stale id
// is the only thing that cannot be saved.
func TestPostAttemptsKeepsTheBatchWhenOneIDConflicts(t *testing.T) {
	const conflictID = "3f2504e0-4f89-11d3-9a0c-0305e82c3401"
	store := &attemptCaptureStore{conflictID: conflictID}
	h := NewHandler(store, gradeTestAuth{profile: &identitykit.Profile{ID: "learner-1"}})
	h.SetProblemGate(lockedSyncGate{})

	rec := postAttempts(h, `{"attempts":[
		{"id":"`+conflictID+`","problemId":"p1","kind":"quiz"},
		{"id":"3f2504e0-4f89-11d3-9a0c-0305e82c3402","problemId":"p2","kind":"quiz"},
		{"id":"3f2504e0-4f89-11d3-9a0c-0305e82c3403","problemId":"p3","kind":"quiz"}
	]}`)

	if rec.Code != http.StatusOK {
		t.Fatalf("one conflicting id failed the batch: status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.got) != 2 {
		t.Fatalf("stored %d attempts, want the 2 non-conflicting ones: %+v", len(store.got), store.got)
	}
	var body struct {
		OK         bool     `json:"ok"`
		Conflicted []string `json:"conflicted"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if !body.OK {
		t.Fatalf("partial success did not report ok: %s", rec.Body.String())
	}
	if len(body.Conflicted) != 1 || body.Conflicted[0] != conflictID {
		t.Fatalf("conflicted = %v, want [%s]", body.Conflicted, conflictID)
	}
}
