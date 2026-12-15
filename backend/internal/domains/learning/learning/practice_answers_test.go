package learning

import (
	"testing"

	"github.com/google/uuid"
)

func TestPracticeAnswerAttemptIDIsAlwaysAUUID(t *testing.T) {
	const profile = "11111111-1111-4111-8111-111111111111"
	given := "5b0e6c1a-2f3d-4c5e-9a7b-1c2d3e4f5a6b"
	if got, err := practiceAnswerAttemptID(profile, given); err != nil || got != given {
		t.Fatalf("uuid id = %q err=%v, want it kept", got, err)
	}
	first, err := practiceAnswerAttemptID(profile, "quiz-attempt-integration-1")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := uuid.Parse(first); err != nil {
		t.Fatalf("derived id %q is not a uuid", first)
	}
	if again, _ := practiceAnswerAttemptID(profile, "quiz-attempt-integration-1"); again != first {
		t.Fatalf("retry derived %q, want %q", again, first)
	}
	if other, _ := practiceAnswerAttemptID("22222222-2222-4222-8222-222222222222", "quiz-attempt-integration-1"); other == first {
		t.Fatal("two learners' attempt ids collided")
	}
	fresh, err := practiceAnswerAttemptID(profile, "")
	if _, perr := uuid.Parse(fresh); err != nil || perr != nil {
		t.Fatalf("empty id gave %q err=%v", fresh, err)
	}
}
