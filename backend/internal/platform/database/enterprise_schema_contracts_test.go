package database

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	embeddeddb "github.com/LinearBits/linear-bits/db"
)

// TestEnterpriseSchemaContracts pins the durable cross-domain invariants across
// the modular per-business migration tree (core in backend/db/migrations plus
// co-located erp/ and jobs/ sibling migration trees when checked out).
func TestEnterpriseSchemaContracts(t *testing.T) {
	read := func(t *testing.T, name string) string {
		t.Helper()
		b, err := embeddeddb.Migrations.ReadFile("migrations/" + name)
		if err != nil {
			var external string
			switch {
			case strings.HasPrefix(name, "erp/"):
				external = filepath.Join("..", "..", "..", "..", "..", "linear-erp", "backend", "db", "migrations", name)
			case strings.HasPrefix(name, "jobs/"):
				external = filepath.Join("..", "..", "..", "..", "..", "linear-job", "backend", "db", "migrations", name)
			}
			if external != "" {
				var extErr error
				b, extErr = os.ReadFile(external)
				if os.IsNotExist(extErr) {
					t.Skipf("sibling migration %s not present", external)
				}
				if extErr != nil {
					t.Fatalf("read %s: %v", external, extErr)
				}
				return strings.ToLower(string(b))
			}
			t.Fatalf("read %s: %v", name, err)
		}
		return strings.ToLower(string(b))
	}

	t.Run("base extensions and functions", func(t *testing.T) {
		sql := read(t, "base/001_extensions_and_ledger.sql")
		for _, want := range []string{
			"create extension if not exists",
			"public.schema_migrations",
		} {
			if !strings.Contains(sql, want) {
				t.Errorf("base/001_extensions_and_ledger.sql missing %q", want)
			}
		}
	})

	t.Run("identity unified human account and roles", func(t *testing.T) {
		sql := read(t, "identity/001_identity_schema.sql")
		for _, want := range []string{
			"create schema if not exists identity",
			"create table identity.users",
			"create table identity.user_roles",
			"create table identity.platform_owner_policy",
			"user_roles_one_platform_owner_idx",
		} {
			if !strings.Contains(sql, want) {
				t.Errorf("identity/001_identity_schema.sql missing %q", want)
			}
		}
		for _, retired := range []string{
			"personal_tenant_id",
			"trg_profiles_provision_personal_tenant",
			"trg_profiles_sync_erp_users",
		} {
			if strings.Contains(sql, retired) {
				t.Errorf("identity/001_identity_schema.sql must not contain retired %q", retired)
			}
		}
	})

	t.Run("erp single schema and workspace identity", func(t *testing.T) {
		sql := read(t, "erp/001_erp_schema.sql")
		for _, want := range []string{
			"create schema if not exists erp",
			"create table erp.tenants",
			"tenant_type",
			"owner_profile_id",
			"erp.system_tenant_id()",
			"create table erp.workspace_members",
			"create table erp.user_roles",
			"create table erp.ml_predictions",
			"create table erp.audit_logs",
			"create table erp.notifications",
		} {
			if !strings.Contains(sql, want) {
				t.Errorf("erp/001_erp_schema.sql missing %q", want)
			}
		}
		for _, retired := range []string{
			"create table kernel.",
			"create table erp.erp_stripe_webhook_events",
			"create table erp.suite_fk_archive",
		} {
			if strings.Contains(sql, retired) {
				t.Errorf("erp/001_erp_schema.sql must not contain retired %q", retired)
			}
		}
	})

	t.Run("platform control plane and notification outbox", func(t *testing.T) {
		sql := read(t, "platform/001_platform_schema.sql")
		for _, want := range []string{
			"create schema if not exists platform",
			"create table platform.audit_logs",
			"create table platform.notifications",
			"create table platform.notification_email_outbox",
			"create table platform.notification_preferences",
			"create table platform.feedback_tickets",
			"create table platform.feedback_ticket_comments",
			"create table platform.site_config",
			"create table platform.pages",
		} {
			if !strings.Contains(sql, want) {
				t.Errorf("platform/001_platform_schema.sql missing %q", want)
			}
		}
	})

	t.Run("billing unified ledger", func(t *testing.T) {
		sql := read(t, "billing/001_billing_schema.sql")
		for _, want := range []string{
			"create schema if not exists billing",
			"create table billing.accounts",
			"create table billing.stripe_webhook_events",
			"create table billing.checkout_starts",
			"create table billing.refunds",
			"create table billing.subscription_events",
			"create view billing.unified_revenue_ledger",
		} {
			if !strings.Contains(sql, want) {
				t.Errorf("billing/001_billing_schema.sql missing %q", want)
			}
		}
	})

	t.Run("jobs schema and resume ingestion", func(t *testing.T) {
		sql := read(t, "jobs/001_jobs_schema.sql")
		for _, want := range []string{
			"create schema if not exists jobs",
			"create table jobs.employer_organizations",
			"create table jobs.employer_job_postings",
			"create table jobs.employer_application_submissions",
			"create table jobs.employer_messages",
			"create table jobs.resumes",
			"create table jobs.resume_chunks",
			"create table jobs.resume_variants",
			"26214400", // 25 MiB resume source cap
			"parse_diagnostics",
			"erp_job_application_id",
			"interview_session_id",
		} {
			if !strings.Contains(sql, want) {
				t.Errorf("jobs/001_jobs_schema.sql missing %q", want)
			}
		}
	})

	t.Run("collab and video schemas", func(t *testing.T) {
		collabSQL := read(t, "collab/001_collab_schema.sql")
		for _, want := range []string{
			"create schema if not exists collab",
			"create table collab.appointments",
			"create table collab.collab_boards",
			"create table collab.collab_profiles",
			"create table collab.interview_sessions",
		} {
			if !strings.Contains(collabSQL, want) {
				t.Errorf("collab/001_collab_schema.sql missing %q", want)
			}
		}
		videoSQL := read(t, "video/001_video_schema.sql")
		for _, want := range []string{
			"create schema if not exists video",
			"create table video.youtube_scripts",
			"create table video.voice_profiles",
			"create table video.videos",
			"create table video.voice_takes",
		} {
			if !strings.Contains(videoSQL, want) {
				t.Errorf("video/001_video_schema.sql missing %q", want)
			}
		}
	})
}
