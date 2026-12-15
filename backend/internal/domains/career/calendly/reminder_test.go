package calendly

import (
	"os"
	"strings"
	"testing"
	"time"
)

func TestReminderDue(t *testing.T) {
	start := time.Date(2026, 8, 1, 15, 0, 0, 0, time.UTC)
	bookedLongAgo := start.Add(-72 * time.Hour) // slot set 3 days before the meeting

	tests := []struct {
		name      string
		now       time.Time
		slotSetAt time.Time
		lead      int
		want      bool
	}{
		{"exactly at 60m fire", start.Add(-60 * time.Minute), bookedLongAgo, 60, true},
		{"5m after fire", start.Add(-55 * time.Minute), bookedLongAgo, 60, true},
		{"before fire time", start.Add(-90 * time.Minute), bookedLongAgo, 60, false},
		{"after meeting start", start.Add(1 * time.Minute), bookedLongAgo, 60, false},
		{"24h lead at fire", start.Add(-1440 * time.Minute), bookedLongAgo, 1440, true},
		// Catch-up: an outage swallowed the 24h fire time, but the reminder is
		// still owed and must be delivered late rather than dropped.
		{"owed 24h lead delivered late after outage", start.Add(-4 * time.Hour), bookedLongAgo, 1440, true},

		// Regressions: a lead that had already elapsed when the slot was set must
		// never fire, or same-day bookings get an instant bogus "24h" reminder.
		{"same-day booking does not fire the 24h lead", start.Add(-2 * time.Hour), start.Add(-2 * time.Hour), 1440, false},
		{"same-day booking still fires the 1h lead", start.Add(-60 * time.Minute), start.Add(-2 * time.Hour), 60, true},
		{"reschedule into the near future skips blown leads", start.Add(-30 * time.Minute), start.Add(-30 * time.Minute), 60, false},
	}
	for _, tc := range tests {
		if got := reminderDue(tc.now, start, tc.slotSetAt, tc.lead); got != tc.want {
			t.Errorf("%s: reminderDue=%v want %v", tc.name, got, tc.want)
		}
	}
}

func TestDueLeads_SameDayBookingOnlyOwesShortLead(t *testing.T) {
	start := time.Date(2026, 8, 1, 15, 0, 0, 0, time.UTC)
	// Booked 2h out: the 24h lead was already impossible, the 1h lead is live.
	bk := Booking{StartsAt: start, UpdatedAt: start.Add(-2 * time.Hour)}

	// Immediately after booking, nothing is owed yet.
	if got := dueLeads(start.Add(-2*time.Hour), bk, []int{1440, 60}); len(got) != 0 {
		t.Errorf("just-booked slot owes %v, want none (a 24h reminder here is spam)", got)
	}
	// An hour before, only the 60m lead comes due.
	got := dueLeads(start.Add(-60*time.Minute), bk, []int{1440, 60})
	if len(got) != 1 || got[0] != 60 {
		t.Errorf("dueLeads=%v want [60]", got)
	}
}

func TestReminderLeadsFromEnv(t *testing.T) {
	t.Setenv("CALENDLY_REMINDER_MINUTES", "")
	if got := reminderLeadsFromEnv(); len(got) != 2 || got[0] != 1440 || got[1] != 60 {
		t.Errorf("default leads = %v, want [1440 60]", got)
	}
	t.Setenv("CALENDLY_REMINDER_MINUTES", "120, 30, 30, oops, -5")
	got := reminderLeadsFromEnv()
	if len(got) != 2 || got[0] != 120 || got[1] != 30 {
		t.Errorf("parsed leads = %v, want [120 30] (dedup + drop invalid)", got)
	}
}

func TestDueLeads_SlotSetAtAndMetadataLinksPreserveOwedReminder(t *testing.T) {
	bookedAt := time.Date(2026, 8, 1, 12, 0, 0, 0, time.UTC)
	start := bookedAt.Add(24*time.Hour + time.Second)
	// Metadata update at T+2s advances UpdatedAt past fireAt (T+1s), while SlotSetAt stays T.
	bk := Booking{
		StartsAt:  start,
		CreatedAt: bookedAt,
		UpdatedAt: bookedAt.Add(2 * time.Second),
		SlotSetAt: bookedAt,
	}
	got := dueLeads(bookedAt.Add(time.Minute), bk, []int{1440, 60})
	if len(got) != 1 || got[0] != 1440 {
		t.Fatalf("dueLeads = %v, want [1440]", got)
	}

	outboxRaw, err := os.ReadFile("outbox.go")
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(outboxRaw), "set interview_session_id = $3::uuid, updated_at = now()") {
		t.Fatal("LinkProvisionedBookingInterview still bumps updated_at and drops owed reminders")
	}
}
