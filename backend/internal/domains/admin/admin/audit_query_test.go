package admin

import (
	"net/http"
	"net/http/httptest"
	"net/url"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func mustAuditFilter(t *testing.T, raw string) auditFilter {
	t.Helper()
	q, err := url.ParseQuery(raw)
	if err != nil {
		t.Fatal(err)
	}
	f, err := parseAuditFilter(q)
	if err != nil {
		t.Fatalf("parseAuditFilter(%q): %v", raw, err)
	}
	return f
}

func TestAuditFilterEmptyIsTheWholeFeed(t *testing.T) {
	t.Parallel()
	sql, args := mustAuditFilter(t, "").where()
	if sql != "true" || len(args) != 0 {
		t.Fatalf("empty filter = %q %v, want bare true", sql, args)
	}
}

func TestAuditFilterBuildsEveryClauseInOrder(t *testing.T) {
	t.Parallel()
	f := mustAuditFilter(t, url.Values{
		"resource":         {"profiles"},
		"action":           {"delete"},
		"actor_profile_id": {"00000000-0000-0000-0000-000000000001"},
		"actor_email":      {"  Ops@LinearBits.com "},
		"record_id":        {"42"},
		"q":                {"50%_off"},
		"since":            {"2026-10-01"},
		"until":            {"2026-10-02"},
	}.Encode())
	sql, args := f.where()
	want := []string{
		"coalesce(resource, entity_type, entity_name, '') = $1",
		"action = $2",
		"actor_profile_id = $3::uuid",
		`lower(coalesce(actor_email, user_email, '')) like $4 escape '\'`,
		"coalesce(record_id, entity_id) = $5",
		`(coalesce(summary, '') ilike $6 escape '\' or coalesce(record_id, entity_id, '') ilike $6 escape '\' or coalesce(actor_email, user_email, '') ilike $6 escape '\')`,
		"created_at >= $7",
		"created_at < $8",
	}
	if got := strings.Join(want, " and "); sql != "true and "+got {
		t.Fatalf("where =\n  %s\nwant\n  true and %s", sql, got)
	}
	if len(args) != 8 {
		t.Fatalf("args = %d, want 8", len(args))
	}
	if args[3] != "ops@linearbits.com%" {
		t.Errorf("actor_email arg = %v, want lower-cased prefix", args[3])
	}
	if args[5] != `%50\%\_off%` {
		t.Errorf("q arg = %v, want escaped wildcards", args[5])
	}
	if got := args[6].(time.Time); !got.Equal(time.Date(2026, 10, 1, 0, 0, 0, 0, time.UTC)) {
		t.Errorf("since = %v", got)
	}
	// A bare until date means "through that day": exclusive start of the next.
	if got := args[7].(time.Time); !got.Equal(time.Date(2026, 10, 3, 0, 0, 0, 0, time.UTC)) {
		t.Errorf("until = %v, want start of 2026-10-03", got)
	}
}

func TestAuditFilterResourceList(t *testing.T) {
	t.Parallel()
	f := mustAuditFilter(t, "resource=feature_flags,+profiles,,feature_flags")
	if len(f.Resources) != 2 {
		t.Fatalf("resources = %v, want deduped pair", f.Resources)
	}
	sql, args := f.where()
	if sql != "true and coalesce(resource, entity_type, entity_name, '') = any($1::text[])" {
		t.Fatalf("where = %q", sql)
	}
	if got := args[0].([]string); len(got) != 2 || got[0] != "feature_flags" || got[1] != "profiles" {
		t.Fatalf("args = %v", args)
	}
}

func TestAuditFilterRFC3339UntilIsExact(t *testing.T) {
	t.Parallel()
	f := mustAuditFilter(t, url.Values{"until": {"2026-10-02T10:30:00Z"}}.Encode())
	if !f.Until.Equal(time.Date(2026, 10, 2, 10, 30, 0, 0, time.UTC)) {
		t.Fatalf("until = %v", f.Until)
	}
}

func TestAuditFilterRejectsBadInput(t *testing.T) {
	t.Parallel()
	for _, raw := range []string{
		"since=yesterday",
		"until=2026-13-01",
		"actor_profile_id=not-a-uuid",
		"since=2026-10-05&until=2026-10-01",
		"q=" + strings.Repeat("x", auditMaxQueryLen+1),
		"resource=" + manyAuditResources(auditMaxResources+1),
	} {
		q, _ := url.ParseQuery(raw)
		if _, err := parseAuditFilter(q); err == nil {
			t.Errorf("parseAuditFilter(%.60q) accepted bad input", raw)
		}
	}
}

func manyAuditResources(n int) string {
	parts := make([]string, n)
	for i := range parts {
		parts[i] = "r" + strconv.Itoa(i)
	}
	return strings.Join(parts, ",")
}

func auditGet(t *testing.T, mux *http.ServeMux, path string) int {
	t.Helper()
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	return rec.Code
}

// A list over several resources needs every one of them: the flags grant must
// not open the users history by being listed next to feature_flags.
func TestAuditResourceListNeedsEveryResource(t *testing.T) {
	t.Parallel()
	flagsOnly := auditMux(t, map[string]string{identitykit.ModuleFlags: identitykit.GrantManage})
	if code := auditGet(t, flagsOnly, "/api/admin/audit?resource=feature_flags,profiles"); code != http.StatusForbidden {
		t.Errorf("flags operator listing flags+profiles = %d, want 403", code)
	}
	// Bad input is only reported past the gate, so a malformed filter never
	// tells an unauthorized caller more than a 403.
	if code := auditGet(t, flagsOnly, "/api/admin/audit?since=bad"); code != http.StatusForbidden {
		t.Errorf("flags operator with bad since on the full feed = %d, want 403", code)
	}
	dba := auditOwnerMux(t)
	if code := auditGet(t, dba, "/api/admin/audit?since=bad"); code != http.StatusBadRequest {
		t.Errorf("database operator with bad since = %d, want 400", code)
	}
}

func TestAuditFacetsStayOnTheDatabaseModule(t *testing.T) {
	t.Parallel()
	flagsOnly := auditMux(t, map[string]string{identitykit.ModuleFlags: identitykit.GrantManage})
	if code := auditGet(t, flagsOnly, "/api/admin/audit/facets"); code != http.StatusForbidden {
		t.Errorf("flags operator reading facets = %d, want 403", code)
	}
	dba := auditOwnerMux(t)
	if code := auditGet(t, dba, "/api/admin/audit/facets"); code == http.StatusForbidden {
		t.Errorf("database operator reading facets = 403, want past the gate")
	}
}

func TestAuditDetailGate(t *testing.T) {
	t.Parallel()
	usersOnly := auditMux(t, map[string]string{identitykit.ModuleUsers: identitykit.GrantManage})
	if code := auditGet(t, usersOnly, "/api/admin/audit/7"); code != http.StatusForbidden {
		t.Errorf("operator with no audit resource reading a detail = %d, want 403", code)
	}
	flagsOnly := auditMux(t, map[string]string{identitykit.ModuleFlags: identitykit.GrantView})
	if code := auditGet(t, flagsOnly, "/api/admin/audit/7"); code == http.StatusForbidden {
		t.Errorf("flags operator reading a detail = 403, want past the pre-gate")
	}
	if code := auditGet(t, flagsOnly, "/api/admin/audit/abc"); code != http.StatusBadRequest {
		t.Errorf("non-numeric id = %d, want 400", code)
	}
}

// The detail route's post-load check is the same per-resource rule as the list.
func TestAuditDetailRowVisibility(t *testing.T) {
	t.Parallel()
	flags := &identitykit.Profile{AdminRole: identitykit.RoleAdmin, Email: "ops@linearbits.com",
		AdminModules: map[string]string{identitykit.ModuleFlags: identitykit.GrantView}}
	if !permAuditRead("feature_flags")(flags) {
		t.Error("flags operator cannot read a feature_flags row")
	}
	if permAuditRead("profiles")(flags) {
		t.Error("flags operator can read a profiles row")
	}
}

func TestAuditDetailKeepsAdminAccessSnapshotsOwnerOnly(t *testing.T) {
	t.Parallel()
	database := &identitykit.Profile{AdminRole: identitykit.RoleAdmin, Email: "ops@linearbits.com",
		AdminModules: map[string]string{identitykit.ModuleDatabase: identitykit.GrantManage}}
	owner := &identitykit.Profile{AdminRole: identitykit.RoleOwner}
	if canReadAuditDetail(database, "admin_access") {
		t.Error("a Database grant reached the allowed-domains snapshot")
	}
	if !canReadAuditDetail(owner, "admin_access") {
		t.Error("the owner cannot read an admin_access entry")
	}
	if canReadAuditDetail(database, "profiles") {
		t.Error("a Database grant reached an ordinary entry")
	}
}

func TestAuditVisibilityHidesAdminAccessAndERPFromUnauthorizedAdmins(t *testing.T) {
	t.Parallel()
	dbOnly := &identitykit.Profile{
		AdminRole:    identitykit.RoleAdmin,
		Email:        "db@linearbits.com",
		AdminModules: map[string]string{identitykit.ModuleDatabase: identitykit.GrantManage},
	}
	erpViewer := &identitykit.Profile{
		AdminRole: identitykit.RoleAdmin,
		Email:     "erp@linearbits.com",
		AdminModules: map[string]string{
			identitykit.ModuleDatabase:    identitykit.GrantView,
			identitykit.ModuleERPPlatform: identitykit.GrantView,
		},
	}
	owner := &identitykit.Profile{AdminRole: identitykit.RoleOwner}

	whereDB, _ := (auditFilter{}).whereForActor(dbOnly)
	if !strings.Contains(whereDB, "<> 'admin_access'") || !strings.Contains(whereDB, "<> 'erp'") {
		t.Fatalf("db-only admin filter should hide admin_access and erp: %s", whereDB)
	}
	whereERP, _ := (auditFilter{}).whereForActor(erpViewer)
	if !strings.Contains(whereERP, "<> 'admin_access'") || strings.Contains(whereERP, "<> 'erp'") {
		t.Fatalf("erp viewer filter should hide admin_access but allow erp: %s", whereERP)
	}
	whereOwner, _ := (auditFilter{}).whereForActor(owner)
	if strings.Contains(whereOwner, "<> 'admin_access'") || strings.Contains(whereOwner, "<> 'erp'") {
		t.Fatalf("owner filter should not hide admin_access or erp: %s", whereOwner)
	}

	if canReadAuditRow(dbOnly, "tenants", "erp") {
		t.Fatal("non-ERP admin must not read source_domain='erp' detail rows")
	}
	if !canReadAuditRow(owner, "tenants", "erp") {
		t.Fatal("owner should read source_domain='erp' detail rows")
	}
}

func TestConsoleExportAuditValidatesSurfaceAndFilters(t *testing.T) {
	t.Parallel()
	if _, _, err := normalizeConsoleExport(consoleExportAudit{Surface: "nope", Format: "csv", Rows: 1}); err == nil {
		t.Error("an unknown surface was accepted")
	}
	if _, _, err := normalizeConsoleExport(consoleExportAudit{Surface: "accounts", Format: "json", Rows: 1}); err == nil {
		t.Error("a non-CSV format was accepted")
	}
	got, surface, err := normalizeConsoleExport(consoleExportAudit{
		Surface: "comps", Format: "CSV", Rows: 12,
		Filters: map[string]string{"q": " ann ", "Bad Key": "x", "status": ""},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Filters) != 1 || got.Filters["q"] != "ann" {
		t.Errorf("filters = %v, want only q=ann", got.Filters)
	}
	if surface.can(&identitykit.Profile{AdminRole: identitykit.RoleAdmin,
		AdminModules: map[string]string{identitykit.ModuleBilling: identitykit.GrantManage}}) {
		t.Error("a billing grant may export the owner-only gift ledger")
	}
	if s := consoleExportSummary(got, surface.label); s != "Exported 12 free-access gifts as CSV (q=ann)" {
		t.Errorf("summary = %q", s)
	}
}
