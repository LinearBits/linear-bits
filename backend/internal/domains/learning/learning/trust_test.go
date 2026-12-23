package learning

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type gradeTestAuth struct{ profile *identitykit.Profile }

func (a gradeTestAuth) ProfileFromRequest(
	context.Context,
	*http.Request,
) (*identitykit.Profile, int, string) {
	return a.profile, 0, ""
}

type openLearningItemGate struct{}

func (openLearningItemGate) ItemsLockedForProfileIDs(
	_ context.Context, _ *identitykit.Profile, ids []string,
) map[string]bool {
	out := make(map[string]bool, len(ids))
	for _, id := range ids {
		out[id] = false
	}
	return out
}

// openEvidence wires never-locked problem and item gates so unit tests can
// exercise evidence writes under fail-closed nil-gate production behavior.
func openEvidence(h *Handler) *Handler {
	h.problemGate = openProblemGate{}
	h.memoryRoomItems = openLearningItemGate{}
	h.applyEntitlementEngine(memorizationTestEngine())
	return h
}

func entitledLearner(id string) *identitykit.Profile {
	return &identitykit.Profile{ID: id, PlanID: "pro", SubscriptionStatus: "active"}
}

// allowAllPublishedReadings treats every requested id as a published reading.
func allowAllPublishedReadings(_ context.Context, itemIDs []string) (map[string]struct{}, error) {
	out := make(map[string]struct{}, len(itemIDs))
	for _, id := range itemIDs {
		out[id] = struct{}{}
	}
	return out, nil
}

type gradeTestKeys struct {
	key    *CheckpointGradeKey
	locked bool
}

func (k gradeTestKeys) LoadPublishedGradeKey(
	context.Context,
	*identitykit.Profile,
	string,
) (*CheckpointGradeKey, error) {
	if k.locked {
		return nil, ErrCheckpointLocked
	}
	return k.key, nil
}

// gradeTestStore records what the grader persists and replays it on the next
// keyed get, so multi-attempt carry-over can be exercised without a database.
type gradeTestStore struct {
	Store
	rows []AssessmentResultDTO
}

func (s *gradeTestStore) ListAssessments(
	context.Context,
	string,
	int,
) ([]AssessmentResultDTO, error) {
	return s.rows, nil
}

func (s *gradeTestStore) GetAssessmentForGrade(
	_ context.Context, _, checkpointID string,
) (*AssessmentResultDTO, error) {
	for i := range s.rows {
		if s.rows[i].CheckpointID == checkpointID {
			row := s.rows[i]
			return &row, nil
		}
	}
	return nil, nil
}

func (s *gradeTestStore) UpsertAssessments(
	_ context.Context,
	_ string,
	items []AssessmentResultDTO,
) ([]AssessmentResultDTO, error) {
	for _, in := range items {
		replaced := false
		for i, existing := range s.rows {
			if existing.CheckpointID != in.CheckpointID {
				continue
			}
			merged := in
			if in.BestPct < existing.BestPct {
				merged.BestPct = existing.BestPct
			}
			if in.CorrectQuestionIds == nil {
				merged.CorrectQuestionIds = existing.CorrectQuestionIds
			}
			s.rows[i] = merged
			replaced = true
			break
		}
		if !replaced {
			s.rows = append(s.rows, in)
		}
	}
	return s.rows, nil
}

func gradeCheckpointHandler(store Store) *Handler {
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
	h.checkpointKeys = gradeTestKeys{key: &CheckpointGradeKey{
		ID:             "cp-1",
		PassPct:        100,
		ContentVersion: "version-1",
		QuestionIDs:    []string{"q1", "q2", "q3", "q4"},
		CorrectChoiceByQuestion: map[string]string{
			"q1": "a", "q2": "a", "q3": "a", "q4": "a",
		},
	}}
	return h
}

func postGrade(t *testing.T, h *Handler, body string) gradeCheckpointResponse {
	t.Helper()
	req := httptest.NewRequest(
		http.MethodPost,
		"/api/learning/grade-checkpoint",
		strings.NewReader(body),
	)
	rec := httptest.NewRecorder()
	h.handleGradeCheckpoint(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("grade returned %d: %s", rec.Code, rec.Body.String())
	}
	var out gradeCheckpointResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatalf("decode grade response: %v", err)
	}
	return out
}

func TestGradeCheckpointRejectsPaywalledCheckpoint(t *testing.T) {
	h := NewHandler(&gradeTestStore{}, gradeTestAuth{profile: entitledLearner("learner-1")})
	h.checkpointKeys = gradeTestKeys{locked: true}
	req := httptest.NewRequest(
		http.MethodPost,
		"/api/learning/grade-checkpoint",
		strings.NewReader(`{"checkpointId":"cp-1","answers":{"q1":"a"}}`),
	)
	rec := httptest.NewRecorder()
	h.handleGradeCheckpoint(rec, req)
	if rec.Code != http.StatusPaymentRequired {
		t.Fatalf("locked checkpoint graded: %d %s", rec.Code, rec.Body.String())
	}
}

func TestGradeCheckpointRejectsInvalidCheckpointIDBeforeCatalogLookup(t *testing.T) {
	for name, checkpointID := range map[string]string{
		"nul":       "cp-1\x00suffix",
		"oversized": strings.Repeat("x", maxLearningID+1),
	} {
		t.Run(name, func(t *testing.T) {
			store := &gradeTestStore{}
			h := gradeCheckpointHandler(store)
			body, err := json.Marshal(gradeCheckpointBody{
				CheckpointID: checkpointID,
				Answers:      map[string]string{"q1": "a", "q2": "a", "q3": "a", "q4": "a"},
			})
			if err != nil {
				t.Fatal(err)
			}
			req := httptest.NewRequest(http.MethodPost, "/api/learning/grade-checkpoint", strings.NewReader(string(body)))
			rec := httptest.NewRecorder()
			h.handleGradeCheckpoint(rec, req)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
			}
			if len(store.rows) != 0 {
				t.Fatalf("invalid checkpoint id wrote rows: %+v", store.rows)
			}
		})
	}
}

func TestGradeCheckpointContentVersionGuard(t *testing.T) {
	current, outdated, empty := "version-1", "version-0", ""
	for _, tc := range []struct {
		name    string
		version *string
		status  int
	}{
		{name: "current", version: &current, status: http.StatusOK},
		{name: "omitted for existing clients", status: http.StatusOK},
		{name: "changed", version: &outdated, status: http.StatusConflict},
		{name: "supplied empty", version: &empty, status: http.StatusConflict},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := &gradeTestStore{}
			h := gradeCheckpointHandler(store)
			body, err := json.Marshal(gradeCheckpointBody{
				CheckpointID:           "cp-1",
				Answers:                map[string]string{"q1": "a", "q2": "a", "q3": "a", "q4": "a"},
				ExpectedContentVersion: tc.version,
			})
			if err != nil {
				t.Fatal(err)
			}
			req := httptest.NewRequest(http.MethodPost, "/api/learning/grade-checkpoint", strings.NewReader(string(body)))
			rec := httptest.NewRecorder()
			h.handleGradeCheckpoint(rec, req)
			if rec.Code != tc.status {
				t.Fatalf("status=%d want %d body=%s", rec.Code, tc.status, rec.Body.String())
			}
			if tc.status == http.StatusConflict {
				if len(store.rows) != 0 {
					t.Fatalf("changed content wrote an assessment: %+v", store.rows)
				}
				got := postGrade(t, h, `{"checkpointId":"cp-1","expectedContentVersion":"version-1","answers":{"q1":"a","q2":"a","q3":"a","q4":"a"}}`)
				if got.Attempts != 1 || got.ContentVersion != current {
					t.Fatalf("rejected version affected the next valid attempt: %+v", got)
				}
			}
			if len(store.rows) != 1 || store.rows[0].Attempts != 1 {
				t.Fatalf("want exactly one accepted attempt: %+v", store.rows)
			}
		})
	}
}

func TestGradeCheckpointIgnoresClientClaimedCorrectAnswers(t *testing.T) {
	store := &gradeTestStore{}
	h := gradeCheckpointHandler(store)

	// The classic exploit: claim every question was already answered correctly and
	// get only one of them right. Only the real answers may count.
	got := postGrade(t, h, `{
		"checkpointId": "cp-1",
		"answers": {"q1": "a", "q2": "z", "q3": "z", "q4": "z"},
		"previouslyCorrectQuestionIds": ["q1", "q2", "q3", "q4"]
	}`)

	if got.Passed {
		t.Fatalf("checkpoint passed on client-claimed answers: %+v", got)
	}
	if got.Correct != 0 || got.Pct != 0 || got.Scoring != checkpointScoringPassFail {
		t.Fatalf("a failed attempt revealed a score: %d/%d (%d%%)", got.Correct, got.Total, got.Pct)
	}
	if len(store.rows) != 1 || len(store.rows[0].CorrectQuestionIds) != 1 ||
		store.rows[0].CorrectQuestionIds[0] != "q1" {
		t.Fatalf("credited unanswered questions server-side: %+v", store.rows)
	}
}

func TestGradeCheckpointCountsAttemptsServerSide(t *testing.T) {
	store := &gradeTestStore{}
	h := gradeCheckpointHandler(store)
	h.gradeCooldown = 0

	postGrade(t, h, `{"checkpointId": "cp-1", "answers": {"q1": "a", "q2": "a", "q3": "z", "q4": "z"}}`)
	second := postGrade(t, h, `{"checkpointId": "cp-1", "answers": {"q1": "a", "q2": "a", "q3": "a", "q4": "a"}}`)

	if !second.Passed || second.Correct != 4 {
		t.Fatalf("a fully correct second attempt did not pass: %+v", second)
	}
	if second.Attempts != 2 {
		t.Fatalf("want attempt 2, got %d", second.Attempts)
	}
}

func TestGradeCheckpointRetractsCreditOnWrongReanswer(t *testing.T) {
	store := &gradeTestStore{}
	h := gradeCheckpointHandler(store)
	h.gradeCooldown = 0

	postGrade(t, h, `{"checkpointId": "cp-1", "answers": {"q1": "a", "q2": "a", "q3": "a", "q4": "a"}}`)
	second := postGrade(t, h, `{"checkpointId": "cp-1", "answers": {"q1": "wrong", "q2": "a", "q3": "a", "q4": "a"}}`)

	if second.Passed || second.Correct != 0 {
		t.Fatalf("want a failed attempt with no score, got %+v", second)
	}
	if len(store.rows) != 1 || len(store.rows[0].CorrectQuestionIds) != 3 {
		t.Fatalf("want 3 credited question ids server-side, got %+v", store.rows)
	}
}

type runEvidenceStore struct {
	Store
	got []ProblemProgressDTO
}

func (s *runEvidenceStore) UpsertProgress(
	_ context.Context,
	_ string,
	items []ProblemProgressDTO,
) ([]ProblemProgressDTO, error) {
	s.got = append(s.got, items...)
	return items, nil
}

func (s *runEvidenceStore) ListProgress(context.Context, string, int) ([]ProblemProgressDTO, error) {
	return nil, nil
}

func TestPutProgressCannotWriteRunEvidence(t *testing.T) {
	store := &runEvidenceStore{}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))

	req := httptest.NewRequest(http.MethodPut, "/api/progress", strings.NewReader(`{
		"problems": [{"problemId": "two-sum", "attempts": 1, "correct": 1,
		              "runPassed": true, "runPassedVersion": "content-v3"}]
	}`))
	rec := httptest.NewRecorder()
	h.handlePutProgress(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("put progress returned %d: %s", rec.Code, rec.Body.String())
	}
	if len(store.got) != 1 {
		t.Fatalf("want one upserted row, got %+v", store.got)
	}
	if store.got[0].RunPassed || store.got[0].RunPassedVersion != "" {
		t.Fatalf("sync push forged run evidence: %+v", store.got[0])
	}
}

func TestPutProgressCannotForgeMastered(t *testing.T) {
	store := &runEvidenceStore{}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))

	req := httptest.NewRequest(http.MethodPut, "/api/progress", strings.NewReader(`{
		"problems": [{"problemId": "two-sum", "attempts": 3, "correct": 2,
		              "streak": 1, "bestStreak": 2, "mastered": true}]
	}`))
	rec := httptest.NewRecorder()
	h.handlePutProgress(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("put progress returned %d: %s", rec.Code, rec.Body.String())
	}
	if len(store.got) != 1 || store.got[0].Mastered {
		t.Fatalf("sync push forged mastered: %+v", store.got)
	}
}

func TestPutProgressRejectsOutOfRangeCounters(t *testing.T) {
	store := &runEvidenceStore{}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))

	req := httptest.NewRequest(http.MethodPut, "/api/progress", strings.NewReader(`{
		"problems": [{"problemId": "two-sum", "attempts": 10001, "correct": 0}]
	}`))
	rec := httptest.NewRecorder()
	h.handlePutProgress(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
	}
	if len(store.got) != 0 {
		t.Fatalf("out-of-range counters were upserted: %+v", store.got)
	}
}

// lockedSyncGate locks exactly the problem ids it lists.
type lockedSyncGate map[string]bool

func (g lockedSyncGate) ProblemLockedForProfile(
	_ context.Context, _ *identitykit.Profile, problemID string,
) bool {
	return g[problemID]
}

func (g lockedSyncGate) ProblemsLockedForProfile(
	_ context.Context, _ *identitykit.Profile, problemIDs []string,
) map[string]bool {
	out := make(map[string]bool, len(problemIDs))
	for _, id := range problemIDs {
		out[id] = g[id]
	}
	return out
}

func TestPutProgressSkipsLockedRowsInsteadOfRefusingTheBatch(t *testing.T) {
	store := &runEvidenceStore{}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
	h.problemGate = lockedSyncGate{"premium-problem": true}

	// The client mirrors its whole stats map, so one retroactively locked row
	// must not 402 the rows the learner solved today.
	req := httptest.NewRequest(http.MethodPut, "/api/progress", strings.NewReader(`{
		"problems": [{"problemId": "premium-problem", "attempts": 4, "correct": 4},
		             {"problemId": "two-sum", "attempts": 1, "correct": 1}]
	}`))
	rec := httptest.NewRecorder()
	h.handlePutProgress(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("put progress returned %d: %s", rec.Code, rec.Body.String())
	}
	if len(store.got) != 1 || store.got[0].ProblemID != "two-sum" {
		t.Fatalf("want only the unlocked row upserted, got %+v", store.got)
	}
}

// The client pushes the whole deck on every edit and treats 402 as permanent,
// so one retroactively locked card used to wedge review sync forever.
func TestPutReviewsSkipsLockedCardsInsteadOfRefusingTheDeck(t *testing.T) {
	store := &memoryNamespaceWriteStore{
		stored: []ReviewCardDTO{{ProblemID: "premium-problem", Reps: 3}},
	}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
	h.problemGate = lockedSyncGate{"premium-problem": true}

	req := httptest.NewRequest(http.MethodPut, "/api/reviews", strings.NewReader(`{
		"cards":[
			{"problemId":"premium-problem","due":"2026-01-01T00:00:00Z","intervalDays":9,"reps":4},
			{"problemId":"two-sum","due":"2026-01-01T00:00:00Z","intervalDays":1,"reps":1}
		]
	}`))
	rec := httptest.NewRecorder()
	h.handlePutReviews(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	if len(store.reviews) != 1 || store.reviews[0].ProblemID != "two-sum" {
		t.Fatalf("want only the unlocked card stored, got %+v", store.reviews)
	}
	// The client replaces its deck from this body, so the filtered card must
	// come back as stored instead of being churned out of local state.
	var got struct {
		Cards []ReviewCardDTO `json:"cards"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if len(got.Cards) != 2 {
		t.Fatalf("want both cards echoed, got %+v", got.Cards)
	}
	for _, card := range got.Cards {
		if card.ProblemID == "premium-problem" && card.Reps != 3 {
			t.Fatalf("locked card was not echoed as stored: %+v", card)
		}
	}
}

func TestPutReviewsEchoesLockedCardsTheServerNeverStored(t *testing.T) {
	store := &memoryNamespaceWriteStore{}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
	h.problemGate = lockedSyncGate{"premium-problem": true}

	rec := httptest.NewRecorder()
	h.handlePutReviews(rec, httptest.NewRequest(http.MethodPut, "/api/reviews", strings.NewReader(`{
		"cards":[{"problemId":"premium-problem","due":"2026-01-01T00:00:00Z","intervalDays":9,"reps":4}]
	}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var got struct {
		Cards         []ReviewCardDTO `json:"cards"`
		LockedPending []string        `json:"lockedPending"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if len(got.Cards) != 1 || got.Cards[0].ProblemID != "premium-problem" || got.Cards[0].Reps != 4 {
		t.Fatalf("locked unstored card must come back as pushed, got %+v", got.Cards)
	}
	if len(got.LockedPending) != 1 || got.LockedPending[0] != "premium-problem" {
		t.Fatalf("locked card must be named as pending, got %+v", got.LockedPending)
	}
	if len(store.reviews) != 0 {
		t.Fatalf("locked card was stored: %+v", store.reviews)
	}
}

// A rejected attempts batch is discarded by the client, so 402ing the batch
// destroyed every unrelated queued learning event travelling with it.
func TestPostAttemptsSkipsLockedRowsInsteadOfRefusingTheBatch(t *testing.T) {
	store := &memoryNamespaceWriteStore{}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
	h.problemGate = lockedSyncGate{"premium-problem": true}

	rec := httptest.NewRecorder()
	h.handlePostAttempts(rec, httptest.NewRequest(http.MethodPost, "/api/progress/attempts", strings.NewReader(`{
		"attempts":[
			{"id":"3f2504e0-4f89-11d3-9a0c-0305e82c3311","problemId":"premium-problem","kind":"quiz"},
			{"id":"3f2504e0-4f89-11d3-9a0c-0305e82c3312","problemId":"two-sum","kind":"quiz"}
		]
	}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	if len(store.attemptIDs) != 1 || store.attemptIDs[0] != "3f2504e0-4f89-11d3-9a0c-0305e82c3312" {
		t.Fatalf("want only the unlocked attempt inserted, got %+v", store.attemptIDs)
	}
	// Learn infra flaw audit item 38: the paywalled id never reached the
	// database, so the client must be told which one to keep queued instead of
	// reading this 200 as "every id in the batch was delivered".
	var mixed struct {
		Locked []string `json:"locked"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &mixed); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if len(mixed.Locked) != 1 || mixed.Locked[0] != "3f2504e0-4f89-11d3-9a0c-0305e82c3311" {
		t.Fatalf("want the locked attempt id reported back, got %+v", mixed.Locked)
	}

	// An all-paywalled batch is a no-op the client may discard, not an error.
	allLocked := httptest.NewRecorder()
	h.handlePostAttempts(allLocked, httptest.NewRequest(http.MethodPost, "/api/progress/attempts", strings.NewReader(`{
		"attempts":[{"id":"3f2504e0-4f89-11d3-9a0c-0305e82c3313","problemId":"premium-problem","kind":"quiz"}]
	}`)))
	if allLocked.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", allLocked.Code, allLocked.Body.String())
	}
	if len(store.attemptIDs) != 1 {
		t.Fatalf("locked attempt was recorded: %+v", store.attemptIDs)
	}
	var wholly struct {
		Locked []string `json:"locked"`
	}
	if err := json.Unmarshal(allLocked.Body.Bytes(), &wholly); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if len(wholly.Locked) != 1 || wholly.Locked[0] != "3f2504e0-4f89-11d3-9a0c-0305e82c3313" {
		t.Fatalf("want the wholly-locked batch reported back too, got %+v", wholly.Locked)
	}
}

func TestGuestImportCannotForgeMastered(t *testing.T) {
	body := guestImportBody{Progress: []ProblemProgressDTO{{
		ProblemID: "two-sum",
		Attempts:  5,
		Correct:   5,
		Mastered:  true,
		RunPassed: true,
	}}}
	snap := body.snapshot()
	if len(snap.Progress) != 1 {
		t.Fatalf("want one progress row, got %+v", snap.Progress)
	}
	if snap.Progress[0].Mastered || snap.Progress[0].RunPassed {
		t.Fatalf("guest import forged progress trust fields: %+v", snap.Progress[0])
	}
}

func TestPutAssessmentsCannotWriteGradingState(t *testing.T) {
	store := &gradeTestStore{}
	h := gradeCheckpointHandler(store)

	req := httptest.NewRequest(http.MethodPut, "/api/assessments", strings.NewReader(`{
		"results": [{"checkpointId": "cp-1", "bestPct": 0, "attempts": 1,
		             "correctQuestionIds": ["q1", "q2", "q3", "q4"]}]
	}`))
	rec := httptest.NewRecorder()
	h.handlePutAssessments(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("put assessments returned %d: %s", rec.Code, rec.Body.String())
	}

	got := postGrade(t, h, `{"checkpointId": "cp-1", "answers": {"q1": "a", "q2": "z", "q3": "z", "q4": "z"}}`)
	if got.Passed || len(store.rows) != 1 || len(store.rows[0].CorrectQuestionIds) != 1 {
		t.Fatalf("sync push seeded grading credit: %+v rows=%+v", got, store.rows)
	}
}

// upsertCaptureStore records the batch handed to UpsertAssessments verbatim so a
// test can assert on what the server would have written to SQL.
type upsertCaptureStore struct {
	Store
	got []AssessmentResultDTO
}

func (s *upsertCaptureStore) UpsertAssessments(
	_ context.Context,
	_ string,
	items []AssessmentResultDTO,
) ([]AssessmentResultDTO, error) {
	s.got = append(s.got, items...)
	return items, nil
}

func TestPutAssessmentsCannotForgePassState(t *testing.T) {
	store := &upsertCaptureStore{}
	h := gradeCheckpointHandler(store)

	req := httptest.NewRequest(http.MethodPut, "/api/assessments", strings.NewReader(`{
		"results": [{"checkpointId": "cp-1", "bestPct": 100, "attempts": 1,
		             "passedAt": "2024-01-01T00:00:00Z"}]
	}`))
	rec := httptest.NewRecorder()
	h.handlePutAssessments(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("put assessments returned %d: %s", rec.Code, rec.Body.String())
	}
	// After strip every grading field is neutral — skip the upsert entirely so
	// sync cannot mint empty assessment_results rows.
	if len(store.got) != 0 {
		t.Fatalf("neutral assessment upsert should be skipped, got %+v", store.got)
	}
}

func TestGuestImportCannotForgePassState(t *testing.T) {
	body := guestImportBody{Assessments: []AssessmentResultDTO{{
		CheckpointID: "cp-1",
		BestPct:      100,
		PassedAt:     &time.Time{},
	}}}
	snap := body.snapshot()
	if len(snap.Assessments) != 0 {
		t.Fatalf("guest import should skip zeroed assessments, got %+v", snap.Assessments)
	}
}

func TestGuestImportClampsActivityCounts(t *testing.T) {
	yesterday := time.Now().UTC().AddDate(0, 0, -1).Format("2006-01-02")
	future := time.Now().UTC().AddDate(0, 0, 30).Format("2006-01-02")
	// A learner east of UTC records a local day one ahead of the UTC date.
	localTomorrow := time.Now().UTC().AddDate(0, 0, 1).Format("2006-01-02")

	got := clampImportedActivity([]ActivityDayDTO{
		{Date: yesterday, Count: 5},
		{Date: yesterday, Count: 100_000},
		{Date: future, Count: 40},
		{Date: yesterday, Count: 0},
		{Date: localTomorrow, Count: 3},
	})

	if len(got) != 3 || got[2].Date != localTomorrow {
		t.Fatalf("want the three plausible days, got %+v", got)
	}
	if got[0].Count != 5 {
		t.Fatalf("clamped a legitimate count: %+v", got[0])
	}
	if got[1].Count != maxActivityDayCount {
		t.Fatalf("want invented count clamped to %d, got %d",
			maxActivityDayCount, got[1].Count)
	}
}

type memoryNamespaceWriteStore struct {
	Store
	progress   []ProblemProgressDTO
	reviews    []ReviewCardDTO
	stored     []ReviewCardDTO
	attemptIDs []string
	attemptErr error
}

func (s *memoryNamespaceWriteStore) UpsertProgress(
	_ context.Context,
	_ string,
	items []ProblemProgressDTO,
) ([]ProblemProgressDTO, error) {
	s.progress = append(s.progress, items...)
	return items, nil
}

func (s *memoryNamespaceWriteStore) ListProgress(context.Context, string, int) ([]ProblemProgressDTO, error) {
	return nil, nil
}

func (s *memoryNamespaceWriteStore) ListReviews(
	context.Context,
	string,
	int,
) ([]ReviewCardDTO, error) {
	return s.stored, nil
}

func (s *memoryNamespaceWriteStore) UpsertReviews(
	_ context.Context,
	_ string,
	items []ReviewCardDTO,
) ([]ReviewCardDTO, error) {
	s.reviews = append(s.reviews, items...)
	return items, nil
}

func (s *memoryNamespaceWriteStore) InsertAttempts(_ context.Context, _ string, items []AttemptDTO) ([]string, error) {
	if s.attemptErr != nil {
		return nil, s.attemptErr
	}
	for _, item := range items {
		s.attemptIDs = append(s.attemptIDs, item.ID)
	}
	return nil, nil
}

func TestGenericWritesSkipMemoryHouseNamespace(t *testing.T) {
	store := &memoryNamespaceWriteStore{}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))

	// Mirror sync must not 400 the whole batch when Learn re-pushes hydrated
	// memory-house:* rows — skip them and keep ordinary catalog ids.
	progressReq := httptest.NewRequest(http.MethodPut, "/api/progress", strings.NewReader(`{
		"problems":[
			{"problemId":"memory-house:two-pointers","attempts":99,"correct":99,"mastered":true},
			{"problemId":"two-sum","attempts":1,"correct":1}
		]
	}`))
	progressRec := httptest.NewRecorder()
	h.handlePutProgress(progressRec, progressReq)
	if progressRec.Code != http.StatusOK || len(store.progress) != 1 || store.progress[0].ProblemID != "two-sum" {
		t.Fatalf("progress status=%d writes=%+v", progressRec.Code, store.progress)
	}

	reviewReq := httptest.NewRequest(http.MethodPut, "/api/reviews", strings.NewReader(`{
		"cards":[
			{"problemId":"memory-house:two-pointers","due":"2026-01-01T00:00:00Z","intervalDays":999,"reps":999},
			{"problemId":"two-sum","due":"2026-01-01T00:00:00Z","intervalDays":1,"reps":1}
		]
	}`))
	reviewRec := httptest.NewRecorder()
	h.handlePutReviews(reviewRec, reviewReq)
	if reviewRec.Code != http.StatusOK || len(store.reviews) != 1 || store.reviews[0].ProblemID != "two-sum" {
		t.Fatalf("reviews status=%d writes=%+v", reviewRec.Code, store.reviews)
	}

	// Direct grade still rejects memory-house — that path has its own endpoint.
	gradeReq := httptest.NewRequest(http.MethodPost, "/api/reviews/grade", strings.NewReader(`{
		"problemId":"memory-house:two-pointers"
	}`))
	gradeRec := httptest.NewRecorder()
	h.handlePostReviewGrade(gradeRec, gradeReq)
	if gradeRec.Code != http.StatusBadRequest || len(store.reviews) != 1 {
		t.Fatalf("grade status=%d writes=%+v", gradeRec.Code, store.reviews)
	}
}

type memoryNamespaceAtomicImportStore struct {
	*memoryNamespaceWriteStore
	snapshot GuestSnapshot
}

type authoritativeReviewGradeStore struct {
	*memoryNamespaceWriteStore
	evidence *reviewGradeEvidence
}

type atomicReviewGradeTestStore struct {
	*memoryNamespaceWriteStore
	command reviewGradeCommand
	card    ReviewCardDTO
	attempt *AttemptDTO
	err     error
	calls   int
}

func (s *atomicReviewGradeTestStore) ApplyReviewGrade(
	_ context.Context,
	_ string,
	command reviewGradeCommand,
) (ReviewCardDTO, *AttemptDTO, error) {
	s.calls++
	s.command = command
	if s.err != nil {
		return ReviewCardDTO{}, nil, s.err
	}
	return s.card, s.attempt, nil
}

func (s *authoritativeReviewGradeStore) LatestReviewGradeEvidence(
	context.Context,
	string,
	string,
) (*reviewGradeEvidence, error) {
	return s.evidence, nil
}

func (s *authoritativeReviewGradeStore) UpsertReviews(
	_ context.Context,
	_ string,
	items []ReviewCardDTO,
) ([]ReviewCardDTO, error) {
	s.reviews = append(s.reviews, items...)
	s.stored = append([]ReviewCardDTO(nil), items...)
	return items, nil
}

func (s *authoritativeReviewGradeStore) InsertAttempts(
	ctx context.Context,
	owner string,
	items []AttemptDTO,
) ([]string, error) {
	if _, err := s.memoryNamespaceWriteStore.InsertAttempts(ctx, owner, items); err != nil {
		return nil, err
	}
	var detail struct {
		Grade struct {
			Rating       int             `json:"rating"`
			RatedAt      time.Time       `json:"ratedAt"`
			Due          time.Time       `json:"due"`
			Reps         int             `json:"reps"`
			IntervalDays int             `json:"interval"`
			Fsrs         json.RawMessage `json:"fsrs"`
		} `json:"fsrsGrade"`
	}
	if err := json.Unmarshal(items[0].Detail, &detail); err != nil {
		return nil, err
	}
	s.evidence = &reviewGradeEvidence{
		Rating: detail.Grade.Rating, RatedAt: detail.Grade.RatedAt, Due: detail.Grade.Due, Reps: detail.Grade.Reps,
		IntervalDays: detail.Grade.IntervalDays, Fsrs: detail.Grade.Fsrs,
		RecordedAt: items[0].CreatedAt,
	}
	return nil, nil
}

func (s *memoryNamespaceAtomicImportStore) ImportGuestSnapshot(
	_ context.Context,
	_ string,
	snapshot GuestSnapshot,
) (map[string]int, error) {
	s.snapshot = snapshot
	return map[string]int{
		"progress": len(snapshot.Progress), "reviews": len(snapshot.Reviews),
	}, nil
}

func memoryNamespaceGuestImportBody() string {
	return `{
		"progress":[
			{"problemId":"memory-house:two-pointers","attempts":99,"correct":99,"mastered":true},
			{"problemId":"two-sum","attempts":1,"correct":1}
		],
		"reviews":[
			{"problemId":"memory-house:two-pointers","due":"2026-01-01T00:00:00Z","intervalDays":99,"reps":99},
			{"problemId":"two-sum","due":"2026-01-01T00:00:00Z","intervalDays":1,"reps":1}
		]
	}`
}

func TestGuestImportFiltersMemoryHouseNamespaceOnAtomicPath(t *testing.T) {
	store := &memoryNamespaceAtomicImportStore{memoryNamespaceWriteStore: &memoryNamespaceWriteStore{}}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
	req := httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", strings.NewReader(memoryNamespaceGuestImportBody()))
	rec := httptest.NewRecorder()
	h.handleGuestImport(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.snapshot.Progress) != 1 || store.snapshot.Progress[0].ProblemID != "two-sum" ||
		len(store.snapshot.Reviews) != 1 || store.snapshot.Reviews[0].ProblemID != "two-sum" {
		t.Fatalf("snapshot=%+v", store.snapshot)
	}
}

func TestGuestImportWithoutImporterRefusesNonAtomicFallback(t *testing.T) {
	store := &memoryNamespaceWriteStore{}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
	req := httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", strings.NewReader(memoryNamespaceGuestImportBody()))
	rec := httptest.NewRecorder()
	h.handleGuestImport(rec, req)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.progress) != 0 || len(store.reviews) != 0 {
		t.Fatalf("non-atomic fallback must not write: progress=%+v reviews=%+v", store.progress, store.reviews)
	}
}

// A forged reps jump is clamped, not rejected: the client treats 400 as
// non-retryable, so rejecting parked the whole review sync in a permanent error
// for the session (an offline deck that ran a few reps ahead did it honestly).
// The bound is unchanged — one rep per push, same as the guest import.
func TestPutReviewsClampsOneShotRepsJump(t *testing.T) {
	store := &memoryNamespaceWriteStore{}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))

	req := httptest.NewRequest(http.MethodPut, "/api/reviews", strings.NewReader(`{
		"cards":[{"problemId":"two-sum","due":"2026-01-01T00:00:00Z","intervalDays":1,"reps":100}]
	}`))
	rec := httptest.NewRecorder()
	h.handlePutReviews(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	if len(store.reviews) != 1 || store.reviews[0].Reps != 1 {
		t.Fatalf("forged review reps were written: %+v", store.reviews)
	}
}

func TestPutReviewsAllowsSingleRepAdvance(t *testing.T) {
	store := &memoryNamespaceWriteStore{
		stored: []ReviewCardDTO{{ProblemID: "two-sum", Reps: 4}},
	}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))

	req := httptest.NewRequest(http.MethodPut, "/api/reviews", strings.NewReader(`{
		"cards":[{"problemId":"two-sum","due":"2026-01-01T00:00:00Z","intervalDays":2,"reps":5}]
	}`))
	rec := httptest.NewRecorder()
	h.handlePutReviews(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	if len(store.reviews) != 1 || store.reviews[0].Reps != 5 {
		t.Fatalf("honest single-step sync failed: %+v", store.reviews)
	}
}

// syncedFsrsCard is a ts-fsrs card blob as the client mirrors it.
const syncedFsrsCard = `{"due":"2026-12-01T00:00:00Z","stability":4.5,"difficulty":6,` +
	`"elapsed_days":0,"scheduled_days":2,"learning_steps":0,"reps":2,"lapses":0,"state":2}`

// The mirror push remains the offline/compatibility scheduler. Blanking its
// FSRS state and rewinding due to the stored value froze those decks at reps=1,
// permanently overdue.
func TestPutReviewsKeepsScheduleForAdvancingCard(t *testing.T) {
	firstDue := time.Now().UTC().Add(10 * time.Minute).Truncate(time.Second)
	nextDue := time.Now().UTC().Add(48 * time.Hour).Truncate(time.Second)
	store := &memoryNamespaceWriteStore{
		stored: []ReviewCardDTO{{
			ProblemID: "two-sum", Due: firstDue, IntervalDays: 0, Reps: 1,
			Fsrs: json.RawMessage(`{}`),
		}},
	}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))

	body := `{"cards":[{"problemId":"two-sum","due":"` + nextDue.Format(time.RFC3339) +
		`","intervalDays":2,"reps":2,"fsrs":` + syncedFsrsCard + `}]}`
	rec := httptest.NewRecorder()
	h.handlePutReviews(rec, httptest.NewRequest(http.MethodPut, "/api/reviews", strings.NewReader(body)))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	if len(store.reviews) != 1 {
		t.Fatalf("stored=%+v", store.reviews)
	}
	saved := store.reviews[0]
	if string(saved.Fsrs) != syncedFsrsCard {
		t.Fatalf("scheduler state was wiped: %s", saved.Fsrs)
	}
	if !saved.Due.Equal(nextDue) || saved.IntervalDays != 2 {
		t.Fatalf("schedule rewound to the stored card: %+v", saved)
	}
}

// A forged reps jump must never reach the stored card. The server assigns reps
// from its own evidence, so the claim is ignored rather than refused — refusing
// it bricked every later grade for a client that had drifted ahead by one.
func TestReviewGradeIgnoresOneShotRepsJump(t *testing.T) {
	past := time.Now().UTC().Add(-time.Hour)
	store := &authoritativeReviewGradeStore{
		memoryNamespaceWriteStore: &memoryNamespaceWriteStore{
			stored: []ReviewCardDTO{{ProblemID: "two-sum", Reps: 4}},
		},
		evidence: &reviewGradeEvidence{
			Rating: 3, Due: past, Reps: 4, Fsrs: json.RawMessage(`{}`), RecordedAt: past,
		},
	}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))

	req := httptest.NewRequest(http.MethodPost, "/api/reviews/grade", strings.NewReader(`{
		"problemId":"two-sum","rating":3,"due":"2026-01-01T00:00:00Z",
		"intervalDays":7,"reps":100,"fsrs":{}
	}`))
	rec := httptest.NewRecorder()
	h.handlePostReviewGrade(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	if len(store.reviews) != 1 {
		t.Fatalf("stored=%+v want the server-assigned card", store.reviews)
	}
	if got := store.reviews[0].Reps; got != 5 {
		t.Fatalf("forged grade reps were written: reps=%d want 5", got)
	}
}

// A review_schedule row with no grade evidence was written by the mirror PUT or
// the guest import, so its reps are the client's own mirrored value. Latching
// the first grade against them bricked the card forever: the client re-derives
// reps from its local FSRS card and never adopts the server's.
func TestReviewGradeRecoversFromMirrorCreatedRow(t *testing.T) {
	now := time.Now().UTC()
	store := &memoryNamespaceWriteStore{
		stored: []ReviewCardDTO{{
			// Mirror-written: due in the future, reps behind the client's.
			ProblemID: "two-sum", Due: now.Add(10 * time.Minute),
			IntervalDays: 0, Reps: 1, Fsrs: json.RawMessage(`{}`),
		}},
	}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))

	rec := httptest.NewRecorder()
	h.handlePostReviewGrade(rec, httptest.NewRequest(http.MethodPost, "/api/reviews/grade", strings.NewReader(`{
		"problemId":"two-sum","rating":3,"due":"2026-01-01T00:00:00Z",
		"intervalDays":0,"reps":1,"fsrs":{}
	}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	if len(store.reviews) != 1 || store.reviews[0].Reps != 2 {
		t.Fatalf("grade did not advance the mirror-created row: %+v", store.reviews)
	}
	if len(store.attemptIDs) != 1 {
		t.Fatalf("no grade evidence written: %v", store.attemptIDs)
	}

	// Guest import shape: the row holds the clamped reps while the client kept
	// its own higher count.
	imported := &memoryNamespaceWriteStore{
		stored: []ReviewCardDTO{{
			ProblemID: "two-sum", Due: now.Add(-time.Hour),
			IntervalDays: 0, Reps: 1, Fsrs: json.RawMessage(`{}`),
		}},
	}
	h = openEvidence(NewHandler(imported, gradeTestAuth{profile: entitledLearner("learner-2")}))
	rec = httptest.NewRecorder()
	h.handlePostReviewGrade(rec, httptest.NewRequest(http.MethodPost, "/api/reviews/grade", strings.NewReader(`{
		"problemId":"two-sum","rating":3,"due":"2026-01-01T00:00:00Z",
		"intervalDays":0,"reps":4,"fsrs":{}
	}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("imported-row status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	if len(imported.reviews) != 1 || imported.reviews[0].Reps != 2 {
		t.Fatalf("server did not assign reps from the row: %+v", imported.reviews)
	}
}

func TestReviewGradeSeedsFromScheduleWhenEvidenceMissing(t *testing.T) {
	now := time.Now().UTC()
	store := &memoryNamespaceWriteStore{
		stored: []ReviewCardDTO{{
			ProblemID: "two-sum", Due: now.Add(-time.Hour),
			IntervalDays: 3, Reps: 4, Fsrs: json.RawMessage(`{}`),
		}},
	}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))

	rec := httptest.NewRecorder()
	h.handlePostReviewGrade(rec, httptest.NewRequest(http.MethodPost, "/api/reviews/grade", strings.NewReader(`{
			"problemId":"two-sum","rating":3,"due":"2026-01-01T00:00:00Z",
			"intervalDays":3,"reps":5,"fsrs":{}
		}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	if len(store.reviews) != 1 || store.reviews[0].Reps != 5 {
		t.Fatalf("grade did not advance from schedule reps: %+v", store.reviews)
	}
}

func TestReviewGradeUsesAtomicRepositoryPath(t *testing.T) {
	store := &atomicReviewGradeTestStore{
		memoryNamespaceWriteStore: &memoryNamespaceWriteStore{},
		card:                      ReviewCardDTO{ProblemID: "two-sum", Due: time.Now().UTC().Add(time.Hour), Reps: 1},
	}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
	req := httptest.NewRequest(http.MethodPost, "/api/reviews/grade", strings.NewReader(`{
		"problemId":"two-sum","rating":3,"due":"2026-01-01T00:00:00Z",
		"intervalDays":1,"reps":1,"fsrs":{}
	}`))
	rec := httptest.NewRecorder()
	h.handlePostReviewGrade(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	if store.calls != 1 || store.command.ProblemID != "two-sum" || store.command.Rating != 3 || store.command.Reps != 1 {
		t.Fatalf("atomic command calls=%d command=%+v", store.calls, store.command)
	}
	if len(store.reviews) != 0 || len(store.attemptIDs) != 0 {
		t.Fatalf("handler used split writes reviews=%d attempts=%d", len(store.reviews), len(store.attemptIDs))
	}
}

func TestReviewGradePreservesDelayedReplayTimestampForAtomicStore(t *testing.T) {
	store := &atomicReviewGradeTestStore{
		memoryNamespaceWriteStore: &memoryNamespaceWriteStore{},
		card: ReviewCardDTO{
			ProblemID: "two-sum", Due: time.Now().UTC().Add(time.Hour), Reps: 5,
		},
	}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
	ratedAt := time.Now().UTC().Add(-10 * time.Minute).Truncate(time.Second)
	body := fmt.Sprintf(`{
		"problemId":"two-sum","rating":3,"due":"2026-01-01T00:00:00Z",
		"intervalDays":1,"reps":1,"fsrs":{},"ratedAt":%q
	}`, ratedAt.Format(time.RFC3339Nano))
	rec := httptest.NewRecorder()
	h.handlePostReviewGrade(rec, httptest.NewRequest(http.MethodPost, "/api/reviews/grade", strings.NewReader(body)))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	if !store.command.RatedAt.Equal(ratedAt) {
		t.Fatalf("atomic ratedAt=%s want original replay timestamp %s", store.command.RatedAt, ratedAt)
	}
}

func TestReviewGradeRejectsInvalidRatedAt(t *testing.T) {
	store := &atomicReviewGradeTestStore{
		memoryNamespaceWriteStore: &memoryNamespaceWriteStore{},
	}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
	req := httptest.NewRequest(http.MethodPost, "/api/reviews/grade", strings.NewReader(`{
		"problemId":"two-sum","rating":3,"due":"2026-01-01T00:00:00Z",
		"intervalDays":1,"reps":1,"fsrs":{},"ratedAt":"not-a-time"
	}`))
	rec := httptest.NewRecorder()
	h.handlePostReviewGrade(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
	}
	if store.calls != 0 {
		t.Fatalf("invalid ratedAt reached repository: calls=%d", store.calls)
	}
}

func TestReviewGradeMapsAtomicConflict(t *testing.T) {
	store := &atomicReviewGradeTestStore{
		memoryNamespaceWriteStore: &memoryNamespaceWriteStore{},
		err:                       ErrReviewGradeConflict,
	}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
	req := httptest.NewRequest(http.MethodPost, "/api/reviews/grade", strings.NewReader(`{
		"problemId":"two-sum","rating":3,"due":"2026-01-01T00:00:00Z",
		"intervalDays":1,"reps":1,"fsrs":{}
	}`))
	rec := httptest.NewRecorder()
	h.handlePostReviewGrade(rec, req)
	if rec.Code != http.StatusConflict {
		t.Fatalf("status=%d want 409 body=%s", rec.Code, rec.Body.String())
	}
}

func TestReviewGradeReplayDoesNotMintSecondAttempt(t *testing.T) {
	// Evidence replay (not a deterministic attempt id) makes retries idempotent.
	store := &authoritativeReviewGradeStore{memoryNamespaceWriteStore: &memoryNamespaceWriteStore{}}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
	body := `{
			"problemId":"two-sum","rating":3,"due":"2026-01-01T00:00:00Z",
			"intervalDays":7,"reps":1,"fsrs":{}
		}`
	for i := 0; i < 2; i++ {
		req := httptest.NewRequest(http.MethodPost, "/api/reviews/grade", strings.NewReader(body))
		rec := httptest.NewRecorder()
		h.handlePostReviewGrade(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("replay %d status=%d body=%s", i, rec.Code, rec.Body.String())
		}
	}
	if len(store.attemptIDs) != 1 {
		t.Fatalf("grade replay minted extra attempts: %v", store.attemptIDs)
	}
}

func TestReviewGradeCannotAdvanceAgainBeforeServerDue(t *testing.T) {
	now := time.Now().UTC()
	store := &authoritativeReviewGradeStore{memoryNamespaceWriteStore: &memoryNamespaceWriteStore{
		stored: []ReviewCardDTO{{
			ProblemID: "two-sum", Due: now.Add(-time.Hour), Reps: 4,
			Fsrs: json.RawMessage(`{}`), UpdatedAt: now.Add(-time.Hour),
		}},
	}, evidence: &reviewGradeEvidence{
		Rating: 3, Due: now.Add(-time.Hour), Reps: 4,
		Fsrs: json.RawMessage(`{}`), RecordedAt: now.Add(-time.Hour),
	}}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
	first := `{"problemId":"two-sum","rating":1,"due":"2026-01-01T00:00:00Z","intervalDays":0,"reps":5,"fsrs":{}}`
	rec := httptest.NewRecorder()
	h.handlePostReviewGrade(rec, httptest.NewRequest(http.MethodPost, "/api/reviews/grade", strings.NewReader(first)))
	if rec.Code != http.StatusOK {
		t.Fatalf("first grade status=%d body=%s", rec.Code, rec.Body.String())
	}
	second := `{"problemId":"two-sum","rating":1,"due":"2026-01-01T00:00:00Z","intervalDays":0,"reps":6,"fsrs":{}}`
	rec = httptest.NewRecorder()
	h.handlePostReviewGrade(rec, httptest.NewRequest(http.MethodPost, "/api/reviews/grade", strings.NewReader(second)))
	if rec.Code != http.StatusConflict {
		t.Fatalf("early second grade status=%d want 409 body=%s", rec.Code, rec.Body.String())
	}
	if len(store.attemptIDs) != 1 {
		t.Fatalf("early grade wrote %d attempts", len(store.attemptIDs))
	}
}

func TestReviewGradeEligibilityQueryRequiresPublicProblem(t *testing.T) {
	b, err := os.ReadFile("../content/ownership_ports.go")
	if err != nil {
		t.Fatal(err)
	}
	src := string(b)
	idx := strings.Index(src, "func (r *Repository) ReviewGradeEligibleProblem")
	if idx < 0 {
		t.Fatal("ReviewGradeEligibleProblem not found in content/ownership_ports.go")
	}
	query := src[idx:]
	for _, required := range []string{
		"i.kind = 'problem'", "i.published_at is not null",
		"c.archived_at is null", "t.archived_at is null",
		"join public.problems p on p.id = i.problem_id", "p.archived_at is null",
	} {
		if !strings.Contains(query, required) {
			t.Fatalf("review-grade eligibility query is missing %q", required)
		}
	}
}

func TestResolveReviewGradeReplayPreservesUpdatedAt(t *testing.T) {
	now := time.Now().UTC().Truncate(time.Second)
	updatedAt := now.Add(-time.Minute)
	card, replay, err := resolveReviewGrade(
		&ReviewCardDTO{ProblemID: "two-sum", UpdatedAt: updatedAt},
		&reviewGradeEvidence{
			Rating: 3, Due: now.Add(time.Hour), IntervalDays: 1, Reps: 2,
			Fsrs: json.RawMessage(`{}`), RecordedAt: now.Add(-2 * time.Minute),
		},
		reviewGradeCommand{ProblemID: "two-sum", Rating: 3, Reps: 2, Now: now},
	)
	if err != nil || !replay {
		t.Fatalf("replay=%v err=%v", replay, err)
	}
	if !card.UpdatedAt.Equal(updatedAt) {
		t.Fatalf("replay updatedAt=%s want %s", card.UpdatedAt, updatedAt)
	}
}

func TestBoundedReviewGradeRatedAtUsesServerAndEvidenceClock(t *testing.T) {
	now := time.Date(2026, time.August, 7, 12, 0, 0, 0, time.UTC)
	evidence := &reviewGradeEvidence{RecordedAt: now.Add(-time.Minute)}
	for name, ratedAt := range map[string]time.Time{
		"ancient":         now.Add(-24 * time.Hour),
		"before evidence": now.Add(-2 * time.Minute),
		"future":          now.Add(10 * time.Minute),
	} {
		t.Run(name, func(t *testing.T) {
			if got := boundedReviewGradeRatedAt(ratedAt, now, evidence); !got.Equal(now) {
				t.Fatalf("bounded ratedAt=%s want %s", got, now)
			}
		})
	}
	valid := now.Add(-30 * time.Second)
	if got := boundedReviewGradeRatedAt(valid, now, evidence); !got.Equal(valid) {
		t.Fatalf("valid ratedAt=%s want %s", got, valid)
	}
}

func TestReviewGradeFailsWhenAttemptEvidenceInsertFails(t *testing.T) {
	store := &memoryNamespaceWriteStore{
		attemptErr: errors.New("db down"),
	}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))

	req := httptest.NewRequest(http.MethodPost, "/api/reviews/grade", strings.NewReader(`{
		"problemId":"two-sum","rating":3,"due":"2026-01-01T00:00:00Z",
		"intervalDays":7,"reps":1,"fsrs":{}
	}`))
	rec := httptest.NewRecorder()
	h.handlePostReviewGrade(rec, req)
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("status=%d want 500 body=%s", rec.Code, rec.Body.String())
	}
}

func TestPutEnrollmentsCannotForgeCompletedAt(t *testing.T) {
	store := &enrollmentCaptureStore{}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
	req := httptest.NewRequest(http.MethodPut, "/api/enrollments", strings.NewReader(`{
		"enrollments":[{"courseId":"arrays","progress":1,"completedAt":"2026-01-01T00:00:00Z"}]
	}`))
	rec := httptest.NewRecorder()
	h.handlePutEnrollments(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.got) != 1 || store.got[0].CompletedAt != nil || store.got[0].Progress != 0 {
		t.Fatalf("sync push forged enrollment completion/progress: %+v", store.got)
	}
}

func TestGuestImportCannotForgeEnrollmentCompletion(t *testing.T) {
	at := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	snap := guestImportBody{Enrollments: []EnrollmentDTO{{
		CourseID: "arrays", Progress: 1, CompletedAt: &at,
	}}}.snapshot()
	if len(snap.Enrollments) != 1 ||
		snap.Enrollments[0].CompletedAt != nil ||
		snap.Enrollments[0].Progress != 0 {
		t.Fatalf("guest import forged enrollment completion/progress: %+v", snap.Enrollments)
	}
}

func TestGuestImportWithoutAtomicImporterIsUnavailable(t *testing.T) {
	// Store without GuestSnapshotImporter must not fall back to non-atomic writes.
	combo := &guestFallbackCaptureStore{}
	h := NewHandler(combo, gradeTestAuth{profile: entitledLearner("learner-1")})
	req := httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", strings.NewReader(`{
		"enrollments":[{"courseId":"arrays","progress":1,"completedAt":"2026-01-01T00:00:00Z"}],
		"reads":[{"itemId":"arrays-intro","readAt":"1999-01-01T00:00:00Z"}]
	}`))
	rec := httptest.NewRecorder()
	h.handleGuestImport(rec, req)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(combo.enrollments) != 0 || len(combo.reads) != 0 {
		t.Fatalf("non-atomic path must not write: enrollments=%+v reads=%+v", combo.enrollments, combo.reads)
	}
}

type guestFallbackCaptureStore struct {
	Store
	enrollments []EnrollmentDTO
	reads       []LessonReadDTO
}

// The PUT handler reads the stored rows before it writes: nothing stored yet.
func (s *guestFallbackCaptureStore) ListEnrollments(context.Context, string, int) ([]EnrollmentDTO, error) {
	return nil, nil
}

func (s *guestFallbackCaptureStore) UpsertEnrollments(
	_ context.Context, _ string, items []EnrollmentDTO,
) ([]EnrollmentDTO, error) {
	s.enrollments = append(s.enrollments, items...)
	return items, nil
}

func (s *guestFallbackCaptureStore) UpsertReads(
	_ context.Context, _ string, items []LessonReadDTO,
) ([]LessonReadDTO, error) {
	s.reads = append(s.reads, items...)
	return items, nil
}

func (s *guestFallbackCaptureStore) ListReviews(context.Context, string, int) ([]ReviewCardDTO, error) {
	return nil, nil
}

func (s *guestFallbackCaptureStore) ListProgress(context.Context, string, int) ([]ProblemProgressDTO, error) {
	return nil, nil
}

func TestPutReadsStampsServerReadAt(t *testing.T) {
	store := &readsCaptureStore{}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
	req := httptest.NewRequest(http.MethodPut, "/api/reads", strings.NewReader(`{
		"reads":[{"itemId":"arrays-intro","readAt":"1999-01-01T00:00:00Z"}]
	}`))
	rec := httptest.NewRecorder()
	before := time.Now().UTC().Add(-time.Second)
	h.handlePutReads(rec, req)
	after := time.Now().UTC().Add(time.Second)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.got) != 1 {
		t.Fatalf("want one read, got %+v", store.got)
	}
	if store.got[0].ReadAt.Before(before) || store.got[0].ReadAt.After(after) {
		t.Fatalf("client clock survived: %v", store.got[0].ReadAt)
	}
}

func TestPutReadsSkipsUnknownReadings(t *testing.T) {
	store := &readsCaptureStore{published: map[string]struct{}{"arrays-intro": {}}}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
	req := httptest.NewRequest(http.MethodPut, "/api/reads", strings.NewReader(`{
		"reads":[
			{"itemId":"retired-lesson"},
			{"itemId":"arrays-intro"},
			{"itemId":" "}
		]
	}`))
	rec := httptest.NewRecorder()
	h.handlePutReads(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.got) != 1 || store.got[0].ItemID != "arrays-intro" {
		t.Fatalf("stored=%+v", store.got)
	}
}

type enrollmentCaptureStore struct {
	Store
	got []EnrollmentDTO
}

// The PUT handler reads the stored rows before it writes: nothing stored yet.
func (s *enrollmentCaptureStore) ListEnrollments(context.Context, string, int) ([]EnrollmentDTO, error) {
	return nil, nil
}

func (s *enrollmentCaptureStore) UpsertEnrollments(
	_ context.Context, _ string, items []EnrollmentDTO,
) ([]EnrollmentDTO, error) {
	s.got = append(s.got, items...)
	return items, nil
}

type readsCaptureStore struct {
	Store
	got       []LessonReadDTO
	published map[string]struct{}
}

func (s *readsCaptureStore) UpsertReads(
	_ context.Context, _ string, items []LessonReadDTO,
) ([]LessonReadDTO, error) {
	s.got = append(s.got, items...)
	return items, nil
}

func (s *readsCaptureStore) PublishedReadingIDs(
	ctx context.Context, itemIDs []string,
) (map[string]struct{}, error) {
	if s.published != nil {
		out := make(map[string]struct{}, len(itemIDs))
		for _, id := range itemIDs {
			if _, ok := s.published[id]; ok {
				out[id] = struct{}{}
			}
		}
		return out, nil
	}
	return allowAllPublishedReadings(ctx, itemIDs)
}

func (s *guestFallbackCaptureStore) PublishedReadingIDs(
	ctx context.Context, itemIDs []string,
) (map[string]struct{}, error) {
	return allowAllPublishedReadings(ctx, itemIDs)
}

func TestGuestImportClampsReviewRepsJump(t *testing.T) {
	store := &memoryNamespaceAtomicImportStore{memoryNamespaceWriteStore: &memoryNamespaceWriteStore{}}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
	req := httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", strings.NewReader(`{
		"reviews":[{"problemId":"two-sum","due":"2026-01-01T00:00:00Z","intervalDays":1,"reps":100}]
	}`))
	rec := httptest.NewRecorder()
	h.handleGuestImport(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.snapshot.Reviews) != 1 || store.snapshot.Reviews[0].Reps != 1 {
		t.Fatalf("want reps clamped to 1 for a new card, got %+v", store.snapshot.Reviews)
	}
}

// The import clamps reps, so the client keeps its own higher-reps card and the
// converge push that follows carries the real value. Rejecting that push left
// the review engine parked in a permanent error for the whole session; the
// import must also keep the guest's FSRS state so the deck survives at all.
func TestGuestImportKeepsFsrsStateAndConvergePushClamps(t *testing.T) {
	store := &memoryNamespaceAtomicImportStore{memoryNamespaceWriteStore: &memoryNamespaceWriteStore{}}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
	due := time.Now().UTC().Add(48 * time.Hour).Truncate(time.Second)
	card := `{"problemId":"two-sum","due":"` + due.Format(time.RFC3339) +
		`","intervalDays":5,"reps":3,"fsrs":` + syncedFsrsCard + `}`
	rec := httptest.NewRecorder()
	h.handleGuestImport(rec, httptest.NewRequest(
		http.MethodPost, "/api/learning/guest-import", strings.NewReader(`{"reviews":[`+card+`]}`),
	))
	if rec.Code != http.StatusOK {
		t.Fatalf("import status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.snapshot.Reviews) != 1 {
		t.Fatalf("imported=%+v", store.snapshot.Reviews)
	}
	imported := store.snapshot.Reviews[0]
	if string(imported.Fsrs) != syncedFsrsCard || imported.IntervalDays != 5 {
		t.Fatalf("guest scheduler state was stripped on import: %+v", imported)
	}

	// The client keeps its reps-3 card and converge-pushes it.
	store.stored = []ReviewCardDTO{imported}
	push := httptest.NewRecorder()
	h.handlePutReviews(push, httptest.NewRequest(
		http.MethodPut, "/api/reviews", strings.NewReader(`{"cards":[`+card+`]}`),
	))
	if push.Code != http.StatusOK {
		t.Fatalf("converge push status=%d want 200 body=%s", push.Code, push.Body.String())
	}
	if len(store.reviews) != 1 || store.reviews[0].Reps != 2 {
		t.Fatalf("converge push did not soft-latch: %+v", store.reviews)
	}
}

func TestGuestImportRejectsOutOfRangeReviewCounters(t *testing.T) {
	store := &memoryNamespaceAtomicImportStore{memoryNamespaceWriteStore: &memoryNamespaceWriteStore{}}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
	req := httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", strings.NewReader(`{
		"reviews":[{"problemId":"two-sum","intervalDays":1,"reps":10001}]
	}`))
	rec := httptest.NewRecorder()
	h.handleGuestImport(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
	}
}

func TestClampSyncReviewReps(t *testing.T) {
	stored := map[string]int{"a": 3}
	got := clampSyncReviewReps([]ReviewCardDTO{
		{ProblemID: "a", Reps: 4},
		{ProblemID: "new", Reps: 9},
	}, stored)
	if got[0].Reps != 4 {
		t.Fatalf("stored+1 should pass through unclamped: %+v", got[0])
	}
	if got[1].Reps != 1 {
		t.Fatalf("new card should clamp to 1: %+v", got[1])
	}
	if clamped := clampSyncReviewReps([]ReviewCardDTO{{ProblemID: "a", Reps: 5}}, stored); clamped[0].Reps != 4 {
		t.Fatalf("stored+2 should clamp to stored+1: %+v", clamped[0])
	}
}

func TestSoftLatchProgressCounters(t *testing.T) {
	stored := progressCounterIndex([]ProblemProgressDTO{{
		ProblemID: "two-sum", Attempts: 2, Correct: 1, Streak: 1, BestStreak: 2,
	}})
	got := softLatchProgressCounters([]ProblemProgressDTO{{
		ProblemID: "two-sum", Attempts: 99, Correct: 50, Streak: 40, BestStreak: 40,
	}}, stored)
	if got[0].Attempts != 3 || got[0].Correct != 2 || got[0].Streak != 2 || got[0].BestStreak != 3 {
		t.Fatalf("soft-latch = %+v", got[0])
	}
	fresh := softLatchProgressCounters([]ProblemProgressDTO{{
		ProblemID: "new", Attempts: 5, Correct: 5,
	}}, nil)
	if fresh[0].Attempts != 1 || fresh[0].Correct != 1 {
		t.Fatalf("new problem soft-latch = %+v", fresh[0])
	}
	dojo := softLatchProgressCounters([]ProblemProgressDTO{{
		ProblemID: "dojo:pincer", Attempts: 1, Correct: 3, Streak: 1, BestStreak: 3,
	}}, nil)
	if dojo[0].Attempts != 1 || dojo[0].Correct != 3 || dojo[0].BestStreak != 3 {
		t.Fatalf("new dojo aggregate soft-latch = %+v", dojo[0])
	}
	if err := validateProgressCounters("dojo:pincer", 1, 3, 1, 3); err != nil {
		t.Fatalf("valid dojo aggregate rejected: %v", err)
	}
	if err := validateProgressCounters("two-sum", 1, 3, 1, 3); err == nil {
		t.Fatal("ordinary progress accepted more correct answers than attempts")
	}
}

func TestPrepareSyncReviewSchedulePinsStaleCardsAndKeepsAdvancingOnes(t *testing.T) {
	now := time.Date(2026, 8, 8, 12, 0, 0, 0, time.UTC)
	storedDue := now.Add(24 * time.Hour)
	stored := reviewCardIndex([]ReviewCardDTO{
		{
			ProblemID: "two-sum", Due: storedDue, IntervalDays: 7, Reps: 3,
			Fsrs: json.RawMessage(`{"stability":9}`),
		},
		{
			ProblemID: "valid-parens", Due: storedDue, IntervalDays: 7, Reps: 1,
		},
	})
	ancient := time.Date(2000, 1, 1, 0, 0, 0, 0, time.UTC)
	clientCard := `{"due":"2026-08-10T12:00:00Z","stability":4.5,"difficulty":6,` +
		`"elapsed_days":0,"scheduled_days":2,"learning_steps":0,"reps":2,"lapses":0,"state":2}`
	got := prepareSyncReviewSchedule([]ReviewCardDTO{
		// Stale re-push of a card the server already has at higher reps.
		{
			ProblemID: "two-sum", Due: ancient, IntervalDays: 99, Reps: 3,
			Fsrs: json.RawMessage(`{"stability":999}`),
		},
		// A review the server has not seen: the client's scheduler is the only
		// one that ran, so its state has to survive the round trip.
		{
			ProblemID: "valid-parens", Due: now.Add(48 * time.Hour), IntervalDays: 2, Reps: 2,
			Fsrs: json.RawMessage(clientCard),
		},
		// New card with a junk blob and an out-of-window due.
		{
			ProblemID: "new-card", Due: ancient, IntervalDays: 14, Reps: 1,
			Fsrs: json.RawMessage(`{"stability":1}`),
		},
	}, stored, now)
	if len(got[0].Fsrs) != 0 {
		t.Fatalf("stale card fsrs survived: %s", got[0].Fsrs)
	}
	if !got[0].Due.Equal(storedDue) || got[0].IntervalDays != 7 {
		t.Fatalf("stale schedule not pinned to stored: %+v", got[0])
	}
	if string(got[1].Fsrs) != clientCard {
		t.Fatalf("advancing card lost its fsrs state: %s", got[1].Fsrs)
	}
	if !got[1].Due.Equal(now.Add(48*time.Hour)) || got[1].IntervalDays != 2 {
		t.Fatalf("advancing card schedule not preserved: %+v", got[1])
	}
	if got[2].Due.Before(now.Add(-maxEventOccurredPast)) {
		t.Fatalf("new card due not clamped: %+v", got[2])
	}
	if len(got[2].Fsrs) != 0 {
		t.Fatalf("unparseable fsrs blob survived: %s", got[2].Fsrs)
	}
}

func TestDeferExcessNewReviewCardsCapsMassMint(t *testing.T) {
	cards := []ReviewCardDTO{{ProblemID: "stored"}}
	for i := 0; i < maxNewReviewCardsPerSync+2; i++ {
		cards = append(cards, ReviewCardDTO{ProblemID: "problem-" + strings.Repeat("x", i+1)})
	}
	kept, deferred := deferExcessNewReviewCards(
		cards, map[string]int{"stored": 3}, maxNewReviewCardsPerSync,
	)
	if len(kept) != maxNewReviewCardsPerSync+1 || kept[0].ProblemID != "stored" {
		t.Fatalf("kept=%d first=%q", len(kept), kept[0].ProblemID)
	}
	if len(deferred) != 2 {
		t.Fatalf("deferred=%v", deferred)
	}
}

func TestPutReviewsRejectsMassNewCardMint(t *testing.T) {
	store := &memoryNamespaceWriteStore{}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
	var b strings.Builder
	b.WriteString(`{"cards":[`)
	for i := 0; i < maxNewReviewCardsPerSync+1; i++ {
		if i > 0 {
			b.WriteByte(',')
		}
		b.WriteString(`{"problemId":"p-`)
		b.WriteString(strings.Repeat("x", i+1))
		b.WriteString(`","due":"2026-08-08T00:00:00Z","intervalDays":0,"reps":1}`)
	}
	b.WriteString(`]}`)
	rec := httptest.NewRecorder()
	h.handlePutReviews(rec, httptest.NewRequest(http.MethodPut, "/api/reviews", strings.NewReader(b.String())))
	// The cap still holds per request, but the excess is deferred (named in
	// lockedPending) rather than refusing the batch and wedging the deck.
	if rec.Code != http.StatusOK || len(store.reviews) != maxNewReviewCardsPerSync {
		t.Fatalf("status=%d writes=%d body=%s", rec.Code, len(store.reviews), rec.Body.String())
	}
	var got struct {
		LockedPending []string `json:"lockedPending"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if len(got.LockedPending) != 1 {
		t.Fatalf("want the one excess card pending, got %+v", got.LockedPending)
	}
}

func TestTopicsMasteredRewardQueryRequiresPublishedCatalog(t *testing.T) {
	raw, err := os.ReadFile("../content/ownership_catalog_ports.go")
	if err != nil {
		t.Fatal(err)
	}
	src := string(raw)
	idx := strings.Index(src, "func (r *Repository) RewardTopicProblemsList")
	if idx < 0 {
		t.Fatal("RewardTopicProblemsList not found in content/ownership_catalog_ports.go")
	}
	end := strings.Index(src[idx:], "func (r *Repository) AccessibleReviewProblemIDs")
	if end < 0 {
		end = len(src) - idx
	}
	block := src[idx : idx+end]
	for _, required := range []string{
		"i.published_at is not null",
		"i.archived_at is null",
		"t.archived_at is null",
		"join public.courses c",
		"join public.problems problem",
		"problem.archived_at is null",
		"coalesce(i.content_version, '1')",
	} {
		if !strings.Contains(block, required) {
			t.Fatalf("topics-mastered catalog query missing %q in %q", required, block)
		}
	}
}

// A client that drifted ahead (one rejected grade it never noticed) must still
// be able to grade: the server assigns reps from its own evidence rather than
// demanding the client guessed the next number.
func TestResolveReviewGradeIgnoresDriftedClientReps(t *testing.T) {
	now := time.Now().UTC().Truncate(time.Second)
	evidence := &reviewGradeEvidence{
		Rating: 3, Due: now.Add(-time.Hour), IntervalDays: 1, Reps: 2,
		Fsrs: json.RawMessage(`{}`), RecordedAt: now.Add(-time.Hour),
	}
	for name, claimed := range map[string]int{
		"drifted ahead": 5,
		"stale behind":  1,
		"next":          3,
	} {
		t.Run(name, func(t *testing.T) {
			card, replay, err := resolveReviewGrade(
				nil,
				evidence,
				reviewGradeCommand{ProblemID: "two-sum", Rating: 3, Reps: claimed, Now: now},
			)
			if err != nil {
				t.Fatalf("claimed reps=%d err=%v", claimed, err)
			}
			if replay {
				t.Fatalf("claimed reps=%d treated as a replay", claimed)
			}
			if card.Reps != evidence.Reps+1 {
				t.Fatalf("claimed reps=%d got reps=%d want %d", claimed, card.Reps, evidence.Reps+1)
			}
		})
	}
}

// The replay branch still catches a re-sent grade, and a grade before its own
// due date is still refused.
func TestResolveReviewGradeKeepsReplayAndNotDueGuards(t *testing.T) {
	now := time.Now().UTC().Truncate(time.Second)
	_, replay, err := resolveReviewGrade(nil, &reviewGradeEvidence{
		Rating: 3, Due: now.Add(-time.Hour), Reps: 2,
		Fsrs: json.RawMessage(`{}`), RecordedAt: now.Add(-time.Hour),
	}, reviewGradeCommand{ProblemID: "two-sum", Rating: 3, Reps: 2, Now: now})
	if err != nil || !replay {
		t.Fatalf("re-sent grade replay=%v err=%v", replay, err)
	}
	if _, _, err := resolveReviewGrade(nil, &reviewGradeEvidence{
		Rating: 3, Due: now.Add(time.Hour), Reps: 2,
		Fsrs: json.RawMessage(`{}`), RecordedAt: now,
	}, reviewGradeCommand{ProblemID: "two-sum", Rating: 3, Reps: 9, Now: now}); !errors.Is(err, ErrReviewGradeNotDue) {
		t.Fatalf("early grade err=%v want ErrReviewGradeNotDue", err)
	}
}

func TestResolveReviewGradeUsesRatedAtToIdentifyDriftedReplay(t *testing.T) {
	now := time.Now().UTC().Truncate(time.Second)
	evidence := &reviewGradeEvidence{
		Rating: 3, RatedAt: now.Add(-time.Minute), Due: now.Add(time.Hour), Reps: 5,
		Fsrs: json.RawMessage(`{}`), RecordedAt: now,
	}
	command := reviewGradeCommand{
		ProblemID: "two-sum", Rating: 3, Reps: 1, RatedAt: evidence.RatedAt, Now: now,
	}
	if card, replay, err := resolveReviewGrade(nil, evidence, command); err != nil || !replay || card.Reps != 5 {
		t.Fatalf("same timestamp replay card=%+v replay=%v err=%v", card, replay, err)
	}
	command.Rating = 4
	if _, _, err := resolveReviewGrade(nil, evidence, command); !errors.Is(err, ErrReviewGradeConflict) {
		t.Fatalf("same timestamp conflicting rating err=%v", err)
	}
}
