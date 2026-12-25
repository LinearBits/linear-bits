package profile

import (
	"testing"

	"github.com/LinearBits/linear-bits/internal/app/privacyplan"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
	"github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

// The plan a test checks is the one internal/app registers: every domain's,
// with the Jobs plan this test binary was built with (-tags jobs_embedded
// registers linear-job's). Without one the Jobs block comes from the schema at
// erasure time, which only the integration tests can read.

func testPrivacyPlan(t testing.TB) *privacy.Registry {
	t.Helper()
	jobs, err := JobsPrivacyPlan()
	if err != nil {
		t.Fatalf("the registered Jobs plan is invalid: %v", err)
	}
	return testPrivacyPlanWith(t, jobs)
}

func testPrivacyPlanWith(t testing.TB, jobs privacy.Plan) *privacy.Registry {
	t.Helper()
	plan, err := privacyplan.Registry(PrivacyPlan(), jobs, ExtensionPrivacyPlans()...)
	if err != nil {
		t.Fatalf("the account-data plan is invalid: %v", err)
	}
	return plan
}

// testSchemaFallbackPlan is the plan of a binary built without Jobs.
func testSchemaFallbackPlan(t testing.TB) *privacy.Registry {
	return testPrivacyPlanWith(t, privacy.SchemaFallback(JobsPrivacyOwner, jobcontract.JobsSchema, accountsTable))
}

func requireJobsPlan(t *testing.T) *jobcontract.PrivacyPlan {
	t.Helper()
	plan := registeredJobsPlan()
	if plan == nil {
		t.Skip("Jobs is not compiled into this test binary (-tags jobs_embedded); linear-job/privacy tests its own plan")
	}
	return plan
}

func plannedErasureRulesForTest(t *testing.T) []privacy.ErasureRule {
	t.Helper()
	return testPrivacyPlan(t).DeclaredErasureRules()
}

func plannedExportQueriesForTest(t *testing.T) []privacy.ExportQuery {
	t.Helper()
	return testPrivacyPlan(t).ExportQueries()
}

func plannedExportExemptForTest(t *testing.T) map[string]string {
	t.Helper()
	return testPrivacyPlan(t).ExportExempt()
}

// jobsSchemaCovers reports whether the schema fallback classifies a column
// because no Jobs plan is registered: every foreign key from linear_job to
// profiles, and every uuid profile_id column there without one.
func jobsSchemaCovers(key tableColumn, foreignKey bool) bool {
	if registeredJobsPlan() != nil || !privacy.SchemaScope(jobcontract.JobsSchema).Table(key.table) {
		return false
	}
	return foreignKey || key.column == "profile_id" || len(key.column) > len("_profile_id") &&
		key.column[len(key.column)-len("_profile_id"):] == "_profile_id"
}

// erpPrivacyTables lists the ERP-only tables whose erasure rules are registered
// by github.com/LinearBits/linear-erp/erp when built with -tags erp_embedded.
var erpPrivacyTables = map[tableColumn]bool{
	{"erp.appointments", "booker_profile_id"}:        true,
	{"erp.appointments", "owner_profile_id"}:         true,
	{"erp.audit_logs", "actor_profile_id"}:           true,
	{"erp.audit_logs", "user_id"}:                    true,
	{"erp.audit_logs_archive", "actor_profile_id"}:   true,
	{"erp.audit_logs_archive", "user_id"}:            true,
	{"erp.auth_tokens", "user_id"}:                   true,
	{"erp.auth_totp_used_steps", "user_id"}:          true,
	{"erp.customers", "profile_id"}:                  true,
	{"erp.customers", "user_id"}:                     true,
	{"erp.dashboard_definitions", "user_id"}:         true,
	{"erp.document_versions", "author_profile_id"}:   true,
	{"erp.documents", "author_profile_id"}:           true,
	{"erp.employee_certifications", "profile_id"}:    true,
	{"erp.employees", "profile_id"}:                  true,
	{"erp.employees", "user_id"}:                     true,
	{"erp.notifications", "profile_id"}:              true,
	{"erp.pos_user_activity", "user_id"}:             true,
	{"erp.tenants", "owner_profile_id"}:              true,
	{"erp.ticket_comments", "author_profile_id"}:     true,
	{"erp.tickets", "assignee_profile_id"}:           true,
	{"erp.tickets", "reporter_profile_id"}:           true,
	{"erp.tickets", "resolved_by_profile_id"}:        true,
	{"erp.user_preferences", "user_id"}:              true,
	{"erp.user_roles", "user_id"}:                    true,
	{"erp.user_sessions", "user_id"}:                 true,
	{"erp.workflow_collaborators", "user_id"}:        true,
	{"erp.workflow_feedback", "user_id"}:             true,
	{"erp.workspace_members", "user_id"}:             true,
}

func erpCovers(key tableColumn) bool {
	if _, ok := erpcontract.RegisteredPrivacyPlan(); ok {
		return false
	}
	return erpPrivacyTables[key]
}
