package learning

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// A guest grading under the free-learning policy has no profile id, so the
// cooldown is keyed on the caller. Keying it on r.RemoteAddr included the
// ephemeral port: every new connection was a fresh key and the cooldown that
// stops the answer key being walked never applied.
func TestGuestGradeCooldownIgnoresTheSourcePort(t *testing.T) {
	h := NewHandler(&gradeTestStore{}, gradeTestAuth{})
	h.SetEntitlementEngine(freeLearningTestEngine())
	h.SetCheckpointGradeKeyLoader(gradeTestKeys{key: &CheckpointGradeKey{
		ID:                      "cp-1",
		PassPct:                 100,
		QuestionIDs:             []string{"q1"},
		CorrectChoiceByQuestion: map[string]string{"q1": "a"},
	}})
	grade := func(remoteAddr string) int {
		req := httptest.NewRequest(http.MethodPost, "/api/learning/grade-checkpoint",
			strings.NewReader(`{"checkpointId":"cp-1","answers":{"q1":"b"}}`))
		req.RemoteAddr = remoteAddr
		rec := httptest.NewRecorder()
		h.handleGradeCheckpoint(rec, req)
		return rec.Code
	}
	if code := grade("203.0.113.7:40001"); code != http.StatusOK {
		t.Fatalf("first guest attempt = %d, want 200", code)
	}
	if code := grade("203.0.113.7:40002"); code != http.StatusTooManyRequests {
		t.Fatalf("second guest attempt from a new port = %d, want 429", code)
	}
	if code := grade("198.51.100.9:40003"); code != http.StatusOK {
		t.Fatalf("another caller's attempt = %d, want 200", code)
	}
}
