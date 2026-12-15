package auth

import (
	"strings"
	"testing"
)

// The console's locked replace must take the same advisory lock as the public
// forgot-password path (profile.authAdvisoryLockKey("password-reset", id)).
func TestPasswordResetLockKeyMatchesTheRepositoryEncoding(t *testing.T) {
	id := "11111111-1111-4111-8111-111111111111"
	if got, want := passwordResetLockKey(id), "14:password-reset36:"+id; got != want {
		t.Fatalf("lock key = %q, want %q", got, want)
	}
}

func TestClipAdminResetUAMarksConsoleTokens(t *testing.T) {
	if got := clipAdminResetUA(""); got != adminResetUAPrefix {
		t.Fatalf("empty UA = %q", got)
	}
	got := clipAdminResetUA("Mozilla/5.0 " + strings.Repeat("x", 400))
	if !strings.HasPrefix(got, adminResetUAPrefix+" Mozilla") || len(got) > 256 {
		t.Fatalf("clipped UA = %q (%d bytes)", got[:40], len(got))
	}
}
