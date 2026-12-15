package learning

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func drawHandler(store Store) *Handler {
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
	h.SetCheckpointGradeKeyLoader(gradeTestKeys{key: &CheckpointGradeKey{
		ID:              "quest-1",
		PassPct:         100,
		ContentVersion:  "version-1",
		QuestionIDs:     []string{"q1", "q2", "q3", "q4", "q5", "q6"},
		DrawQuestionIDs: []string{"q1", "q2"},
		CorrectChoiceByQuestion: map[string]string{
			"q1": "a", "q2": "a", "q3": "a", "q4": "a", "q5": "a", "q6": "a",
		},
	}})
	h.gradeCooldown = 0
	return h
}

func gradeStatus(h *Handler, body string) int {
	rec := httptest.NewRecorder()
	h.handleGradeCheckpoint(rec, httptest.NewRequest(http.MethodPost, "/api/learning/grade-checkpoint", strings.NewReader(body)))
	return rec.Code
}

// The web surface deals the first drawCount questions and posts only those. The
// published draw is the authored judging basis, so answering exactly it passes.
func TestGradeCheckpointJudgesTheDrawWhenOnlyTheDrawIsAnswered(t *testing.T) {
	h := drawHandler(&gradeTestStore{})
	out := postGrade(t, h, `{"checkpointId":"quest-1","answers":{"q1":"a","q2":"a"}}`)
	if !out.Passed || out.Correct != 2 || out.Total != 2 {
		t.Fatalf("a correct draw did not pass on the draw: %+v", out)
	}
}

func TestGradeCheckpointFailsAWrongAnswerInTheDraw(t *testing.T) {
	h := drawHandler(&gradeTestStore{})
	out := postGrade(t, h, `{"checkpointId":"quest-1","answers":{"q1":"a","q2":"z"}}`)
	if out.Passed || out.Correct != 0 || out.Total != 2 {
		t.Fatalf("%+v", out)
	}
}

// Native posts the whole bank and is judged on all of it.
func TestGradeCheckpointStillJudgesTheWholeBankWhenAllIsAnswered(t *testing.T) {
	h := drawHandler(&gradeTestStore{})
	out := postGrade(t, h, `{"checkpointId":"quest-1","answers":{"q1":"a","q2":"a","q3":"a","q4":"a","q5":"a","q6":"z"}}`)
	if out.Passed || out.Correct != 0 || out.Total != 6 {
		t.Fatalf("%+v", out)
	}
}

// The draw is fixed by the content: any other subset is a partial attempt, which
// stays refused so a checkpoint cannot be walked one question at a time or
// passed on an easier set the caller picked.
func TestGradeCheckpointRefusesAnySubsetThatIsNotTheDrawOrTheBank(t *testing.T) {
	h := drawHandler(&gradeTestStore{})
	for _, body := range []string{
		`{"checkpointId":"quest-1","answers":{"q3":"a","q4":"a"}}`,
		`{"checkpointId":"quest-1","answers":{"q1":"a"}}`,
		`{"checkpointId":"quest-1","answers":{"q1":"a","q3":"a"}}`,
	} {
		if got := gradeStatus(h, body); got != http.StatusBadRequest {
			t.Errorf("%s -> %d, want 400", body, got)
		}
	}
}

func TestGradeCheckpointDrawAttemptsDoNotCountCreditOutsideTheDraw(t *testing.T) {
	store := &gradeTestStore{}
	h := drawHandler(store)
	postGrade(t, h, `{"checkpointId":"quest-1","answers":{"q1":"a","q2":"a","q3":"a","q4":"a","q5":"a","q6":"a"}}`)
	out := postGrade(t, h, `{"checkpointId":"quest-1","answers":{"q1":"a","q2":"z"}}`)
	if out.Total != 2 || out.Passed || len(store.rows) != 1 || len(store.rows[0].CorrectQuestionIds) != 1 {
		t.Fatalf("a draw attempt counted credit from outside the draw: %+v rows=%+v", out, store.rows)
	}
}
