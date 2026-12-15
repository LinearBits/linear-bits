package database

import (
	"strings"
	"testing"

	embeddeddb "github.com/LinearBits/linear-bits/db"
)

// TestEnterpriseSchemaContracts pins the durable cross-domain invariants across
// the 9-file greenfield enterprise migration tree (001..009).
func TestEnterpriseSchemaContracts(t *testing.T) {
	read := func(name string) string {
		t.Helper()
		b, err := embeddeddb.Migrations.ReadFile("migrations/" + name)
		if err != nil {
			t.Fatalf("read %s: %v", name, err)
		}
		return strings.ToLower(string(b))
	}

	t.Run("001 extensions and schemas", func(t *testing.T) {
		sql := read("001_platform_extensions_and_schemas.sql")
		for _, want := range []string{
			"create schema if not exists kernel",
			"create schema if not exists billing",
			"create schema if not exists linear_job",
			"create schema if not exists crm_ops",
			"create schema if not exists people",
			"kernel.system_tenant_id()",
			"kernel.system_company_id()",
		} {
			if !strings.Contains(sql, want) {
				t.Errorf("001 missing %q", want)
			}
		}
	})

	t.Run("002 erp enterprise schema", func(t *testing.T) {
		sql := read("002_erp_enterprise_schema.sql")
		for _, want := range []string{
			"create table kernel.tenants",
			"tenant_type",
			"owner_profile_id",
			"kernel.system_tenant_id()",
		} {
			if !strings.Contains(sql, want) {
				t.Errorf("002 missing %q", want)
			}
		}
		if strings.Contains(sql, "create table kernel.erp_stripe_webhook_events") {
			t.Error("002 must not recreate retired duplicate kernel.erp_stripe_webhook_events")
		}
	})

	t.Run("003 identity and personal tenant auto-provisioning", func(t *testing.T) {
		sql := read("003_identity_and_access.sql")
		for _, want := range []string{
			"create table public.profiles",
			"personal_tenant_id",
			"profiles_one_platform_owner_idx",
			"trg_profiles_provision_personal_tenant_before",
			"trg_profiles_provision_personal_tenant_after",
			"trg_profiles_sync_erp_users",
		} {
			if !strings.Contains(sql, want) {
				t.Errorf("003 missing %q", want)
			}
		}
	})

	t.Run("005 unified billing and revenue ledger", func(t *testing.T) {
		sql := read("005_billing_and_revenue.sql")
		for _, want := range []string{
			"create table billing.stripe_webhook_events",
			"create table billing.checkout_starts",
			"create table billing.refunds",
			"create table billing.subscription_events",
			"create or replace view billing.unified_revenue_ledger",
		} {
			if !strings.Contains(sql, want) {
				t.Errorf("005 missing %q", want)
			}
		}
	})

	t.Run("006 jobs, employer ATS, and resume ingestion", func(t *testing.T) {
		sql := read("006_jobs_and_resumes.sql")
		for _, want := range []string{
			"create table linear_job.employer_organizations",
			"create table linear_job.employer_job_postings",
			"create table linear_job.employer_application_submissions",
			"create table linear_job.employer_messages",
			"create table linear_job.resumes",
			"create table linear_job.resume_chunks",
			"create table linear_job.resume_parse_runs",
			"26214400", // 25 MiB resume source cap
			"parse_diagnostics",
			"erp_job_application_id",
			"interview_session_id",
		} {
			if !strings.Contains(sql, want) {
				t.Errorf("006 missing %q", want)
			}
		}
	})

	t.Run("008 unified enterprise pillars", func(t *testing.T) {
		sql := read("008_erp_unified_enterprise_pillars.sql")
		for _, want := range []string{
			"alter table kernel.audit_logs",
			"alter table kernel.notifications",
			"create table kernel.notification_email_outbox",
			"create table kernel.notification_preferences",
			"alter table crm_ops.appointments",
			"alter table crm_ops.tickets",
			"alter table crm_ops.ticket_comments",
			"alter table crm_ops.documents",
			"alter table crm_ops.document_versions",
			"create table crm_ops.collab_boards",
			"create table people.employee_certifications",
			"on delete set null",
		} {
			if !strings.Contains(sql, want) {
				t.Errorf("008 missing %q", want)
			}
		}
	})
}
