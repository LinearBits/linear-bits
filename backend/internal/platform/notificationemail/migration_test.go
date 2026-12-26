package notificationemail

import (
	"strings"
	"testing"

	embeddeddb "github.com/LinearBits/linear-bits/db"
)

func TestNotificationEmailOutboxMigrationContract(t *testing.T) {
	body, err := embeddeddb.Migrations.ReadFile("migrations/jobs/001_jobs_schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	sql := strings.ToLower(string(body))
	required := []string{
		"create table jobs.notification_email_outbox",
		"notification_email_outbox_dedupe_uidx",
		"notification_email_outbox_pending_idx",
		"employer_message_id",
		"next_attempt_at",
		"lease_token",
		"lease_expires_at",
		"provider_id",
		"dead_lettered_at",
		"suppressed_at",
	}
	for _, contract := range required {
		if !strings.Contains(sql, contract) {
			t.Errorf("migration is missing contract %q", contract)
		}
	}
}

func TestLearnNotificationOutboxLivesInPlatform(t *testing.T) {
	body, err := embeddeddb.Migrations.ReadFile("migrations/platform/001_platform_schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	sql := strings.ToLower(string(body))
	for _, contract := range []string{
		"create table platform.notification_email_outbox",
		"create table platform.notification_preferences",
		"create table platform.notifications",
		"constraint notification_email_outbox_list_unsubscribe_url_check check",
		`("left"(list_unsubscribe_url, 8) = 'https://'::text)`,
		"length(list_unsubscribe_url) >= 12",
		"length(list_unsubscribe_url) <= 2048",
	} {
		if !strings.Contains(sql, contract) {
			t.Errorf("migration is missing contract %q", contract)
		}
	}
}
