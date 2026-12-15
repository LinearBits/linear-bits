package identitykit

import "testing"

func TestProfileIsSuspended(t *testing.T) {
	t.Parallel()
	if !(&Profile{AccountStatus: "suspended"}).IsSuspended() {
		t.Fatal("suspended status should deny account access")
	}
	for _, status := range []string{"", "active", "unknown"} {
		if (&Profile{AccountStatus: status}).IsSuspended() {
			t.Fatalf("status %q unexpectedly suspended", status)
		}
	}
}
