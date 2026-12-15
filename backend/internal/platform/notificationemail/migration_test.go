package notificationemail

import (
	"strings"
	"testing"

	embeddeddb "github.com/LinearBits/linear-bits/db"
)

func TestNotificationEmailOutboxMigrationContract(t *testing.T) {
	body, err := embeddeddb.Migrations.ReadFile("migrations/006_jobs_and_resumes.sql")
	if err != nil {
		t.Fatal(err)
	}
	sql := strings.ToLower(string(body))
	required := []string{
		"create table linear_job.notification_email_outbox",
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

func TestLearnNotificationOutboxLivesInKernel(t *testing.T) {
	body, err := embeddeddb.Migrations.ReadFile("migrations/008_erp_unified_enterprise_pillars.sql")
	if err != nil {
		t.Fatal(err)
	}
	sql := strings.ToLower(string(body))
	for _, contract := range []string{
		"create table kernel.notification_email_outbox",
		"create table kernel.notification_preferences",
		"alter table kernel.notifications",
		"list_unsubscribe_url text constraint notification_email_outbox_list_unsubscribe_url_check check",
		"left(list_unsubscribe_url, 8) = 'https://'",
		"length(list_unsubscribe_url) between 12 and 2048",
		"list_unsubscribe_url not like '%' || chr(10) || '%'",
		"list_unsubscribe_url not like '%' || chr(13) || '%'",
	} {
		if !strings.Contains(sql, contract) {
			t.Errorf("migration is missing contract %q", contract)
		}
	}
}
