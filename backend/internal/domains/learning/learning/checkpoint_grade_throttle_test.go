package learning

import (
	"testing"
	"time"
)

// B11: the cooldown holds at the base for the first failures, then doubles,
// capped.
func TestCheckpointGradeCooldownBacksOffAfterFailures(t *testing.T) {
	base := 5 * time.Second
	for failures, want := range map[int]time.Duration{
		0: base, 1: base, 2: base, 3: 10 * time.Second, 4: 20 * time.Second,
		8: 320 * time.Second, 9: 640 * time.Second, 10: checkpointGradeMaxCooldown,
		checkpointGradeMaxFailures: checkpointGradeMaxCooldown,
	} {
		if got := checkpointGradeCooldown(base, failures); got != want {
			t.Errorf("failures=%d cooldown=%s want %s", failures, got, want)
		}
	}
	if got := checkpointGradeCooldown(0, 5); got != 0 {
		t.Fatalf("disabled cooldown=%s", got)
	}
}

// B11: an attempt reveals pass or fail, never how many answers were right.
func TestPassFailScoreRevealsOnlyTheOutcome(t *testing.T) {
	if correct, pct := passFailScore(true, 7); correct != 7 || pct != 100 {
		t.Fatalf("pass = %d/%d%%", correct, pct)
	}
	if correct, pct := passFailScore(false, 7); correct != 0 || pct != 0 {
		t.Fatalf("fail = %d/%d%%", correct, pct)
	}
}

// B11: a guest (unsaved) attempt with all but one answer right reports a bare
// fail too.
func TestGuestGradeRevealsNoScore(t *testing.T) {
	h := gradeCheckpointHandler(&gradeTestStore{})
	h.auth = gradeTestAuth{}
	h.applyEntitlementEngine(freeLearningTestEngine())
	h.gradeCooldown = 0
	got := postGrade(t, h, `{"checkpointId": "cp-1", "answers": {"q1": "a", "q2": "a", "q3": "a", "q4": "z"}}`)
	if got.Saved || got.Passed || got.Correct != 0 || got.Pct != 0 || got.BestPct != 0 || got.Scoring != checkpointScoringPassFail {
		t.Fatalf("near-miss attempt revealed a score: %+v", got)
	}
}
