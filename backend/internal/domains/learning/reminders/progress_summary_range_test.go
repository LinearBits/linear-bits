package reminders

import (
	"testing"
	"time"
)

// The summary sent on Monday 2026-11-16 counts 11-09 through 11-15; the mail
// said "2026-11-09 to 2026-11-16", naming the send day it never counted.
func TestProgressSummaryRangeEndsOnTheLastCountedDay(t *testing.T) {
	weekEnd := time.Date(2026, time.November, 16, 0, 0, 0, 0, time.UTC)
	weekStart := weekEnd.AddDate(0, 0, -7)
	if got, want := progressSummaryRange(weekStart, weekEnd), "2026-11-09 to 2026-11-15"; got != want {
		t.Fatalf("range = %q, want %q", got, want)
	}
}
