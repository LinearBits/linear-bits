package auth

import (
	"strings"
	"testing"
)

func TestHashPasswordResetToken(t *testing.T) {
	a := hashPasswordResetToken("abc")
	b := hashPasswordResetToken("abc")
	c := hashPasswordResetToken("abd")
	if a != b {
		t.Fatalf("expected deterministic hash")
	}
	if a == c {
		t.Fatalf("expected different hashes for different tokens")
	}
	if len(a) != 64 {
		t.Fatalf("expected sha256 hex length 64, got %d", len(a))
	}
}

func TestWelcomeNotificationSetsAccurateExpectationAndLearnValue(t *testing.T) {
	data := welcomeNotificationData(" Ada ")
	if data.Title != "Welcome to LinearBits" {
		t.Fatalf("title = %q", data.Title)
	}
	// The welcome is laid out in blocks — message, checklist, callout — so
	// the claims are checked across all of them.
	text := data.Message + "\n" + strings.Join(data.Highlights, "\n") + "\n" + data.CalloutTitle + "\n" + data.CalloutBody
	for _, want := range []string{
		"Hi Ada,", "account has been created", "sign-in or verification step",
		"technical interview", "replay algorithms visually", "write code in your browser",
		"Linear Job", "Interview Studio", "Resume Tooling", "Prep Plans", "Booking & Calls",
		// Authored learning is free since migration 464; Pro saves it to the
		// account (20261122070000) and funds hosted runs and AI.
		"Every problem, lesson, and Python solution is free", "saves in your browser",
		"Pro saves your progress to your account",
	} {
		if !strings.Contains(text, want) {
			t.Errorf("welcome missing %q: %q", want, text)
		}
	}
	for _, retired := range []string{"some content requires Pro", "Pro opens the full library", "20 core problems"} {
		if strings.Contains(text, retired) {
			t.Fatalf("welcome still carries the retired claim %q: %q", retired, text)
		}
	}
	if strings.Contains(strings.ToLower(text), "account is ready") {
		t.Fatalf("welcome implies activation is complete: %q", text)
	}
}

func TestWelcomeNotificationOmitsEmptyGreeting(t *testing.T) {
	data := welcomeNotificationData("   ")
	if strings.HasPrefix(data.Message, "Hi ") {
		t.Fatalf("blank display name produced a greeting: %q", data.Message)
	}
}
