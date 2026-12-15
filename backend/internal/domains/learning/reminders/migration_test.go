package reminders

import (
	"strings"
	"testing"

	embeddeddb "github.com/LinearBits/linear-bits/db"
)

func TestLearningReviewReminderMigrationContract(t *testing.T) {
	body, err := embeddeddb.Migrations.ReadFile("migrations/004_learning_and_content.sql")
	if err != nil {
		t.Fatal(err)
	}
	sql := strings.ToLower(string(body))
	required := []string{
		"create table public.learning_reminder_preferences",
		"create table public.learning_reminder_digests",
		"unsubscribe_token",
		"learning_reminder_preferences_token_uidx",
		// The composite primary key is the multi-instance idempotency guard.
		"primary key (profile_id, local_date)",
	}
	for _, contract := range required {
		if !strings.Contains(sql, contract) {
			t.Errorf("migration is missing contract %q", contract)
		}
	}
	// Reminders are opt-in. A default of true here would mail every existing
	// account the moment the worker starts.
	if !strings.Contains(sql, "opted_in boolean default false not null") {
		t.Error("opted_in must default to false: reminders are opt-in, never opt-out")
	}
}
