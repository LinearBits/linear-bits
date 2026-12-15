package admin

import (
	"testing"
	"time"
)

// A gift must not shorten Pro an owner set with no end date: rewriting it as a
// dated comp ended the member's access when the gift's week ran out.
func TestCompAccessIsOpenEnded(t *testing.T) {
	t.Parallel()
	now := time.Date(2026, 11, 26, 12, 0, 0, 0, time.UTC)
	future, past := now.Add(48*time.Hour), now.Add(-time.Hour)
	for _, tc := range []struct {
		plan, status string
		end          *time.Time
		want         bool
	}{
		{"pro", "active", nil, true},
		{"pro", "trialing", nil, true},
		{"pro", "comp", nil, true},
		{"pro", "comp", &future, false},
		{"pro", "comp", &past, false},
		{"pro", "canceled", nil, false},
		{"free", "active", nil, false},
		{"pro", "past_due", &future, false},
	} {
		if got := compAccessIsOpenEnded(tc.plan, tc.status, tc.end, now); got != tc.want {
			t.Fatalf("%s/%s end=%v: got %v, want %v", tc.plan, tc.status, tc.end, got, tc.want)
		}
	}
}
