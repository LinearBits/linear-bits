package admin

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// captureQuery records the SQL a single-row read would run and finds nothing.
type captureQuery struct{ sql *string }

func (c captureQuery) QueryRow(_ context.Context, sql string, _ ...any) pgx.Row {
	*c.sql = sql
	return noRow{}
}

type noRow struct{}

func (noRow) Scan(...any) error { return pgx.ErrNoRows }

const interviewOpsSessionPath = "/api/admin/interview/sessions/11111111-1111-4111-8111-111111111111"

func interviewOpsStatus(t *testing.T, grants map[string]string, method, path, body string) int {
	t.Helper()
	mux := accessMux(identitykit.RoleAdmin, "staff@linearbits.com", grants)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(method, path, strings.NewReader(body)))
	return rec.Code
}

// The Interview module grant has to be enough to run the Interview Ops module:
// its own patch route answers to it, and neither raw-row database write nor a
// read-only interview grant is a substitute.
func TestInterviewSessionPatchAnswersToTheInterviewGrant(t *testing.T) {
	const body = `{"canvas_locked":true}`
	for name, tc := range map[string]struct {
		grants map[string]string
		want   int
	}{
		// 500: cleared the gate and the validation, failed against the closed database pool.
		"interview manage": {map[string]string{identitykit.ModuleInterview: identitykit.GrantManage}, http.StatusInternalServerError},
		"interview view":   {map[string]string{identitykit.ModuleInterview: identitykit.GrantView}, http.StatusForbidden},
		"database manage":  {map[string]string{identitykit.ModuleDatabase: identitykit.GrantManage}, http.StatusForbidden},
		"no grants":        {nil, http.StatusForbidden},
	} {
		if got := interviewOpsStatus(t, tc.grants, http.MethodPatch, interviewOpsSessionPath, body); got != tc.want {
			t.Errorf("%s: PATCH = %d, want %d", name, got, tc.want)
		}
	}
}

func TestInterviewResourcesAreReadableWithTheInterviewGrant(t *testing.T) {
	for _, name := range []string{"interview_sessions", "interview_participants"} {
		perm := adminResourceByName[name].Perm
		for label, tc := range map[string]struct {
			grants map[string]string
			want   bool
		}{
			"interview view": {map[string]string{identitykit.ModuleInterview: identitykit.GrantView}, true},
			"database view":  {map[string]string{identitykit.ModuleDatabase: identitykit.GrantView}, false},
			"content manage": {map[string]string{identitykit.ModuleContent: identitykit.GrantManage}, false},
		} {
			p := &identitykit.Profile{AdminRole: identitykit.RoleAdmin, AdminModules: tc.grants}
			if got := perm(p); got != tc.want {
				t.Errorf("%s read with %s = %v, want %v", name, label, got, tc.want)
			}
		}
	}
	// The generic write stays the Database module's: an interview manager must
	// not reach arbitrary session columns through it.
	got := interviewOpsStatus(t, map[string]string{identitykit.ModuleInterview: identitykit.GrantManage},
		http.MethodPatch, "/api/admin/resources/interview_sessions/11111111-1111-4111-8111-111111111111",
		`{"title":"x"}`)
	if got != http.StatusForbidden {
		t.Errorf("generic PATCH with interview:manage = %d, want 403", got)
	}
}

func TestParseInterviewSessionPatch(t *testing.T) {
	def := adminResourceByName["interview_sessions"]
	for name, tc := range map[string]struct {
		body    string
		wantErr string
	}{
		"review":                 {`{"notes":"Solid","recommendation":"hire"}`, ""},
		"notes precondition":     {`{"notes":"Solid","expected_notes":""}`, ""},
		"bare precondition":      {`{"recommendation":"hire","expected_notes":""}`, "expected_notes goes with a notes edit"},
		"cleared recommendation": {`{"recommendation":""}`, ""},
		"ops":                    {`{"guest_link_enabled":false,"canvas_locked":true}`, ""},
		"end":                    {`{"status":"ended"}`, ""},
		"empty":                  {`{}`, "no fields to update"},
		"null only":              {`{"notes":null}`, "no fields to update"},
		"arbitrary column":       {`{"title":"Renamed"}`, "only notes"},
		"owner reassignment":     {`{"notes":"x","owner_profile_id":"22222222-2222-4222-8222-222222222222"}`, "only notes"},
		"unknown recommendation": {`{"recommendation":"strong_no_hire"}`, "recommendation must be one of"},
		"unknown status":         {`{"status":"archived"}`, "status must be one of"},
		"wrong type":             {`{"canvas_locked":"yes"}`, "canvas_locked has the wrong type"},
		"oversized notes":        {`{"notes":"` + strings.Repeat("a", maxInterviewOpsNotes+1) + `"}`, "notes must be at most"},
		"not json":               {`{"notes":`, "invalid json"},
	} {
		_, err := parseInterviewSessionPatch(def, []byte(tc.body))
		switch {
		case tc.wantErr == "" && err != nil:
			t.Errorf("%s: unexpected error %v", name, err)
		case tc.wantErr != "" && (err == nil || !strings.Contains(err.Error(), tc.wantErr)):
			t.Errorf("%s: error = %v, want one containing %q", name, err, tc.wantErr)
		}
	}
}

// ended_at is derived from status exactly as the product's own End / Reopen
// queries stamp it, and is never a caller-supplied value.
func TestInterviewSessionPatchStampsEndedAt(t *testing.T) {
	ended, active := "ended", "active"
	notes := "n"
	for name, tc := range map[string]struct {
		patch interviewSessionPatch
		want  string
		args  int
	}{
		"end":    {interviewSessionPatch{Status: &ended}, `"status" = $1, ended_at = coalesce(ended_at, now()), updated_at = now()`, 1},
		"reopen": {interviewSessionPatch{Status: &active}, `"status" = $1, ended_at = null, updated_at = now()`, 1},
		"notes":  {interviewSessionPatch{Notes: &notes}, `"notes" = $1, updated_at = now()`, 1},
		// Reopening an ended session mints a fresh invite, as the product does.
		"reopen ended": {interviewSessionPatch{Status: &active, reopenToken: "fresh"},
			`"status" = $1, ended_at = null, "guest_token" = $2, updated_at = now()`, 2},
	} {
		args := []any{}
		sets, _ := tc.patch.sets(&args)
		if got := strings.Join(sets, ", "); got != tc.want || len(args) != tc.args {
			t.Errorf("%s: sets = %q (%d args), want %q (%d args)", name, got, len(args), tc.want, tc.args)
		}
	}
}

// Catalog tables refuse generic writes even for the platform owner.
func TestBillingCatalogTablesRefuseGenericWrites(t *testing.T) {
	for _, name := range []string{"plan_catalog", "credit_pack_catalog"} {
		def := adminResourceByName[name]
		if def.MutationMode != mutationDomainOnly || def.ManagedBy == "" || def.allowsGenericMutation() {
			t.Errorf("%s: mode=%q managedBy=%q, want a domain-managed resource", name, def.MutationMode, def.ManagedBy)
		}
		for _, req := range []struct{ method, path, body string }{
			{http.MethodPatch, "/api/admin/resources/" + name + "/pro", `{"price_cents":1}`},
			{http.MethodPost, "/api/admin/resources/" + name, `{"id":"x","name":"X","price_cents":1}`},
			{http.MethodDelete, "/api/admin/resources/" + name + "/pro", ``},
			{http.MethodPost, "/api/admin/resources/" + name + "/bulk", `{"op":"delete","ids":["pro"]}`},
		} {
			mux := accessMux(identitykit.RoleOwner, "admin@linearbits.com")
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(req.method, req.path, strings.NewReader(req.body)))
			if rec.Code != http.StatusMethodNotAllowed {
				t.Errorf("%s %s as owner = %d, want 405", req.method, req.path, rec.Code)
			}
		}
	}
}

// The admin-domain allow-list is owner-only at GET /api/admin/access; the raw
// site_config resource must not hand the same row to database:view.
func TestSiteConfigResourceHidesTheAdminAccessRow(t *testing.T) {
	def := adminResourceByName["site_config"]
	const scope = `("key" <> 'adminAccess')`
	if got := def.rowScope(); got != scope {
		t.Fatalf("site_config row scope = %q, want %q", got, scope)
	}
	args := []any{}
	list := def.buildWhere(httptest.NewRequest(http.MethodGet, "/api/admin/resources/site_config?q=admin&key=adminAccess", nil), &args)
	if !strings.HasSuffix(list, " and "+scope) {
		t.Errorf("list predicate %q does not end with the row scope", list)
	}
	if bare := def.buildWhere(httptest.NewRequest(http.MethodGet, "/api/admin/resources/site_config", nil), &args); bare != scope {
		t.Errorf("unfiltered list predicate = %q, want %q", bare, scope)
	}
	var seen string
	_, _ = getOneRawWith(t.Context(), captureQuery{&seen}, def, siteConfigAdminAccessKey)
	if !strings.Contains(seen, " and "+scope) {
		t.Errorf("single-row query %q is not scoped", seen)
	}
	// A resource with no filter is unchanged.
	if got := adminResourceByName["courses"].rowScope(); got != "true" {
		t.Errorf("courses row scope = %q, want true", got)
	}
}

func TestFreeSetReadAdmitsContentStudio(t *testing.T) {
	for name, tc := range map[string]struct {
		grants           map[string]string
		wantGet, wantPut int
	}{
		// 503 is the unwired service, reached only after the gate.
		"content view":  {map[string]string{identitykit.ModuleContent: identitykit.GrantView}, http.StatusServiceUnavailable, http.StatusForbidden},
		"config manage": {map[string]string{identitykit.ModuleConfig: identitykit.GrantManage}, http.StatusServiceUnavailable, http.StatusServiceUnavailable},
		"config view":   {map[string]string{identitykit.ModuleConfig: identitykit.GrantView}, http.StatusForbidden, http.StatusForbidden},
		"pages manage":  {map[string]string{identitykit.ModulePages: identitykit.GrantManage}, http.StatusForbidden, http.StatusForbidden},
	} {
		if got := interviewOpsStatus(t, tc.grants, http.MethodGet, "/api/admin/learn/free-set", ""); got != tc.wantGet {
			t.Errorf("%s: GET = %d, want %d", name, got, tc.wantGet)
		}
		if got := interviewOpsStatus(t, tc.grants, http.MethodPut, "/api/admin/learn/free-set", "{}"); got != tc.wantPut {
			t.Errorf("%s: PUT = %d, want %d", name, got, tc.wantPut)
		}
	}
}
