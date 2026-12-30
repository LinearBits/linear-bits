//go:build integration

package admin

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestExportAuditKeepsOnlyFiltersTheListApplies(t *testing.T) {
	t.Parallel()
	def := adminResourceByName["profiles"]
	got, err := def.normalizeExportAudit(resourceExportAudit{
		Format: " CSV ", Rows: 120, Q: "  alice ", Sort: "created_at", Order: "DESC",
		Filters: map[string]string{
			"account_status":      "active",
			"created_at_gte":      "2026-01-01",
			"bogus_column":        "1;DROP",
			"email_like":          "",
			"_start":              "0",
			"suspended_at_isnull": "true",
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	if got.Format != "csv" || got.Rows != 120 || got.Q != "alice" || got.Order != "desc" || got.Sort != "created_at" {
		t.Fatalf("normalized = %+v", got)
	}
	want := map[string]string{
		"account_status": "active", "created_at_gte": "2026-01-01", "suspended_at_isnull": "true",
	}
	if len(got.Filters) != len(want) {
		t.Fatalf("filters = %v, want %v", got.Filters, want)
	}
	for k, v := range want {
		if got.Filters[k] != v {
			t.Errorf("filter %s = %q, want %q", k, got.Filters[k], v)
		}
	}
	summary := def.exportAuditSummary(got)
	if !strings.HasPrefix(summary, "Exported 120 ") || !strings.Contains(summary, "as CSV") ||
		!strings.Contains(summary, "account_status=active") || !strings.Contains(summary, `search "alice"`) {
		t.Errorf("summary = %q", summary)
	}
}

func TestExportAuditRejectsAnUnboundedOrUnknownExport(t *testing.T) {
	t.Parallel()
	def := adminResourceByName["profiles"]
	for name, in := range map[string]resourceExportAudit{
		"format": {Format: "xlsx", Rows: 1},
		"zero":   {Format: "csv", Rows: 0},
		"over":   {Format: "json", Rows: exportAuditMaxRows + 1},
	} {
		if _, err := def.normalizeExportAudit(in); err == nil {
			t.Errorf("%s: accepted %+v", name, in)
		}
	}
}

// The console produces the file only after a 2xx. An audit write that fails
// must therefore answer an error, never a success the export would act on.
func TestExportAuditFailsClosedWhenTheRowCannotBeWritten(t *testing.T) {
	t.Parallel()
	mux := auditOwnerMux(t)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/admin/resources/games/exports",
		strings.NewReader(`{"format":"csv","rows":10}`)))
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500; body=%s", rec.Code, rec.Body.String())
	}
}

func TestExportAuditIsRefusedWithoutReadAccess(t *testing.T) {
	t.Parallel()
	mux := auditMux(t, map[string]string{identitykit.ModuleFlags: identitykit.GrantManage})
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/admin/resources/games/exports",
		strings.NewReader(`{"format":"csv","rows":10}`)))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want 403", rec.Code)
	}
}

// The event-types export is gated exactly like the event-types list
// (canReadAdminScheduling in internal/calendly): Interview Ops view or Site
// Config manage get through, a grant on anything else does not.
func TestInterviewEventTypesExportFollowsTheSchedulingRead(t *testing.T) {
	t.Parallel()
	post := func(grants map[string]string) int {
		mux := accessMux(identitykit.RoleAdmin, "staff@linearbits.com", grants)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/admin/exports",
			strings.NewReader(`{"surface":"interview_event_types","format":"csv","rows":1}`)))
		return rec.Code
	}
	for name, grants := range map[string]map[string]string{
		"interview:view": {identitykit.ModuleInterview: identitykit.GrantView},
		"config:manage":  {identitykit.ModuleConfig: identitykit.GrantManage},
	} {
		if code := post(grants); code != http.StatusInternalServerError {
			t.Errorf("%s = %d, want 500 (past the gate, no database)", name, code)
		}
	}
	for name, grants := range map[string]map[string]string{
		"config:view":  {identitykit.ModuleConfig: identitykit.GrantView},
		"flags:manage": {identitykit.ModuleFlags: identitykit.GrantManage},
	} {
		if code := post(grants); code != http.StatusForbidden {
			t.Errorf("%s = %d, want 403", name, code)
		}
	}
}

func TestExportAuditWritesOneRow(t *testing.T) {
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	const actorID = "52000000-0000-4000-8000-000000000261"
	actorEmail := identitykit.ConfiguredPlatformAdminEmail()
	if actorEmail == "" {
		actorEmail = identitykit.PlatformAdminEmail
	}
	defer func() {
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id = $1`, actorID)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id = $1`, actorID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = $1`, actorID)
	}()
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous, email_verified_at)
values ($1, $2, 'Export Auditor', false, now())`, actorID, actorEmail); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into identity.user_roles (user_id, role) values ($1, 'owner')`, actorID); err != nil {
		t.Fatal(err)
	}
	actor := &identitykit.Profile{ID: actorID, Email: actorEmail, IsAdmin: true, AdminRole: identitykit.RoleOwner}
	mux := http.NewServeMux()
	NewHandler(database.NewDB(pool), nil, nil, nil, accessTestAuth{actor: actor}, TestOwnership(database.NewDB(pool))).Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/admin/resources/games/exports",
		strings.NewReader(`{"format":"json","rows":42,"filters":{"title":"Snake","bogus":"x"}}`)))
	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	var action, resource, summary string
	var after []byte
	if err := pool.QueryRow(ctx, `
select action, resource, coalesce(summary, ''), after_json from platform.audit_logs
where actor_profile_id = $1`, actorID).Scan(&action, &resource, &summary, &after); err != nil {
		t.Fatal(err)
	}
	if action != auditExport || resource != "games" || !strings.Contains(summary, "Exported 42") {
		t.Fatalf("audit row action=%q resource=%q summary=%q", action, resource, summary)
	}
	var recorded resourceExportAudit
	if err := json.Unmarshal(after, &recorded); err != nil {
		t.Fatal(err)
	}
	if recorded.Format != "json" || recorded.Rows != 42 || recorded.Filters["title"] != "Snake" ||
		recorded.Filters["bogus"] != "" {
		t.Fatalf("recorded = %+v", recorded)
	}
}
