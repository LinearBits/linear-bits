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

const (
	alertAckPath   = "/api/admin/system/alerts/api.5xx/acknowledge"
	triagePath     = "/api/admin/client-errors/abc123/triage"
	triageGoodBody = `{"status":"muted","note":"Safari extension noise"}`
)

// Acknowledging an alert is a System write: owner only, like the reads. A
// granted admin holding manage on every module still gets 403.
func TestAlertAcknowledgeIsOwnerOnly(t *testing.T) {
	t.Parallel()
	every := map[string]string{}
	for _, id := range identitykit.AdminModuleIDs {
		every[id] = identitykit.GrantManage
	}
	for _, role := range []string{identitykit.RoleAdmin, identitykit.RoleSupport, identitykit.RoleEditor} {
		mux := accessMux(role, role+"@linearbits.com", every)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, alertAckPath, nil))
		if rec.Code != http.StatusForbidden {
			t.Errorf("POST %s as %s = %d, want 403", alertAckPath, role, rec.Code)
		}
	}
	owner := accessMux(identitykit.RoleOwner, "owner@linearbits.com")
	rec := httptest.NewRecorder()
	owner.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, alertAckPath, nil))
	if rec.Code != http.StatusInternalServerError {
		t.Errorf("POST %s as owner without db = %d, want 500", alertAckPath, rec.Code)
	}
}

// Triage follows the crash list's gate: Site Config manage. A view grant can
// read the inbox but not change it; anyone else is refused before the body
// is read.
func TestClientErrorTriageFollowsSiteConfigManage(t *testing.T) {
	t.Parallel()
	viewer := accessMux(identitykit.RoleAdmin, "staff@linearbits.com",
		map[string]string{identitykit.ModuleConfig: identitykit.GrantView})
	rec := httptest.NewRecorder()
	viewer.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, triagePath, strings.NewReader(triageGoodBody)))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("config:view = %d, want 403", rec.Code)
	}

	manager := accessMux(identitykit.RoleAdmin, "staff@linearbits.com",
		map[string]string{identitykit.ModuleConfig: identitykit.GrantManage})
	rec = httptest.NewRecorder()
	manager.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, triagePath, strings.NewReader(`{"status":"gone"}`)))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("unknown status = %d, want 400", rec.Code)
	}
	rec = httptest.NewRecorder()
	manager.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, triagePath, strings.NewReader(triageGoodBody)))
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("config:manage without db = %d, want 500 (the gate and validation cleared)", rec.Code)
	}
}

func TestParseClientErrorTriageInput(t *testing.T) {
	t.Parallel()
	long := strings.Repeat("x", clientErrorTriageNoteRunes+1)
	bad := []string{
		`{}`, `{"status":""}`, `{"status":"closed"}`, `{"status":"open","extra":1}`,
		`{"status":"open","note":"` + long + `"}`, `[]`,
	}
	for _, raw := range bad {
		if _, err := parseClientErrorTriageInput(json.RawMessage(raw)); err == nil {
			t.Errorf("%s accepted, want a validation error", raw)
		}
	}
	in, err := parseClientErrorTriageInput(json.RawMessage(`{"status":" Resolved ","note":"  fixed  "}`))
	if err != nil {
		t.Fatal(err)
	}
	if in.Status != "resolved" || in.Note != "fixed" {
		t.Fatalf("normalised input = %+v", in)
	}
}

func TestClientErrorTriageFilterDefaultsToOpen(t *testing.T) {
	t.Parallel()
	cases := map[string]struct {
		want string
		ok   bool
	}{
		"": {"open", true}, "open": {"open", true}, "RESOLVED": {"resolved", true},
		"muted": {"muted", true}, "all": {"all", true}, "closed": {"", false},
		"open' or 1=1": {"", false},
	}
	for input, want := range cases {
		r := httptest.NewRequest(http.MethodGet, "/x", nil)
		q := r.URL.Query()
		q.Set("status", input)
		r.URL.RawQuery = q.Encode()
		got, ok := clientErrorTriageFilter(r)
		if got != want.want || ok != want.ok {
			t.Errorf("status %q = (%q, %v), want (%q, %v)", input, got, ok, want.want, want.ok)
		}
	}
}

// A zero triage row (nobody touched the fingerprint) still carries every key
// the console reads, and the list group carries the two it joins in.
func TestTriageShapesAlwaysCarryTheirKeys(t *testing.T) {
	t.Parallel()
	requiredJSONKeys(t, openTriage("f"), "fingerprint", "status", "note", "updatedBy", "updatedAt")
	requiredJSONKeys(t, clientErrorGroup{}, "status", "note")
	requiredJSONKeys(t, systemAlertRow{}, "acknowledgedAt", "acknowledgedBy")
}

// Against a migrated database: acknowledging stamps the key and drops it from
// the unacknowledged filter; triage moves a crash group out of the open inbox
// and into its status filter; both leave an audit row.
func TestAlertAcknowledgeAndTriagePersist(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from platform.ops_alert_events where key like 'admintest-%'`)
		_, _ = pool.Exec(ctx, `delete from platform.client_error_triage where fingerprint like 'admintest-%'`)
		_, _ = pool.Exec(ctx, `delete from platform.client_error_reports where fingerprint like 'admintest-%'`)
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id = $1`, learningActorID)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id = $1`, learningActorID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = $1`, learningActorID)
	}
	cleanup()
	t.Cleanup(cleanup)
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, sql, args...); err != nil {
			t.Fatalf("%s: %v", sql, err)
		}
	}
	ownerEmail := identitykit.ConfiguredPlatformAdminEmail()
	if ownerEmail == "" {
		ownerEmail = identitykit.PlatformAdminEmail
	}
	exec(`insert into identity.users (id, email, display_name, is_anonymous, email_verified_at, account_status)
values ($1, $2, 'Owner', false, now(), 'active')`, learningActorID, ownerEmail)
	exec(`insert into identity.user_roles (user_id, role) values ($1, 'owner')`, learningActorID)
	exec(`insert into platform.ops_alert_events (key, last_message) values ('admintest-api-5xx', 'API answering 5xx')`)
	exec(`insert into platform.client_error_reports
  (fingerprint, name, message, stack, where_at, url, release_id, app, user_agent, client_ip, occurred_at, received_at)
values ('admintest-triage-1', 'TypeError', 'boom', 'at boot', 'shell', 'https://x.test/p', 'rel-1', 'learn', 'ua', '10.0.0.1', now(), now())`)

	mux := http.NewServeMux()
	NewHandler(database.NewDB(pool), nil, nil, nil, roleAuth{role: identitykit.RoleOwner, email: ownerEmail}, TestOwnership(database.NewDB(pool))).Register(mux)
	call := func(method, path, body string) *httptest.ResponseRecorder {
		t.Helper()
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		mux.ServeHTTP(rec, req)
		return rec
	}
	decode := func(rec *httptest.ResponseRecorder, into any) {
		t.Helper()
		if err := json.Unmarshal(rec.Body.Bytes(), into); err != nil {
			t.Fatalf("decode %s: %v", rec.Body.String(), err)
		}
	}

	// Alerts.
	if rec := call(http.MethodPost, "/api/admin/system/alerts/admintest-missing/acknowledge", ""); rec.Code != http.StatusNotFound {
		t.Fatalf("unknown key = %d, want 404", rec.Code)
	}
	rec := call(http.MethodPost, "/api/admin/system/alerts/admintest-api-5xx/acknowledge", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("acknowledge = %d, body = %s", rec.Code, rec.Body.String())
	}
	var acked struct {
		Row struct {
			AcknowledgedAt *string `json:"acknowledgedAt"`
			AcknowledgedBy *string `json:"acknowledgedBy"`
		} `json:"row"`
	}
	decode(rec, &acked)
	if acked.Row.AcknowledgedAt == nil || acked.Row.AcknowledgedBy == nil || *acked.Row.AcknowledgedBy != learningActorID {
		t.Fatalf("acknowledged row = %s", rec.Body.String())
	}
	var list struct {
		Rows []struct {
			Key            string  `json:"key"`
			AcknowledgedAt *string `json:"acknowledgedAt"`
		} `json:"rows"`
		Acknowledgements bool `json:"acknowledgements"`
	}
	decode(call(http.MethodGet, "/api/admin/system/alerts?q=admintest-api", ""), &list)
	if len(list.Rows) != 1 || list.Rows[0].AcknowledgedAt == nil || !list.Acknowledgements {
		t.Fatalf("alert list after acknowledge = %+v acknowledgements = %v", list.Rows, list.Acknowledgements)
	}
	decode(call(http.MethodGet, "/api/admin/system/alerts?q=admintest-api&unacknowledged=1", ""), &list)
	if len(list.Rows) != 0 {
		t.Fatalf("unacknowledged filter still lists the acknowledged key: %+v", list.Rows)
	}

	// Crash triage: only a fingerprint the beacon has reported can be triaged.
	if rec := call(http.MethodPost, "/api/admin/client-errors/admintest-never-seen/triage", triageGoodBody); rec.Code != http.StatusNotFound {
		t.Fatalf("unknown fingerprint = %d, want 404", rec.Code)
	}
	var strays int
	if err := pool.QueryRow(ctx, `select count(*) from platform.client_error_triage where fingerprint = 'admintest-never-seen'`).Scan(&strays); err != nil || strays != 0 {
		t.Fatalf("a 404 must not leave a triage row behind: %d err = %v", strays, err)
	}
	rec = call(http.MethodPost, "/api/admin/client-errors/admintest-triage-1/triage", `{"status":"muted","note":"extension noise"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("triage = %d, body = %s", rec.Code, rec.Body.String())
	}
	var groups struct {
		Rows []struct {
			Fingerprint string `json:"fingerprint"`
			Status      string `json:"status"`
			Note        string `json:"note"`
		} `json:"rows"`
		Total int `json:"total"`
	}
	inbox := func(query string) []string {
		t.Helper()
		decode(call(http.MethodGet, "/api/admin/client-errors"+query, ""), &groups)
		out := []string{}
		for _, g := range groups.Rows {
			if strings.HasPrefix(g.Fingerprint, "admintest-") {
				out = append(out, g.Fingerprint+":"+g.Status+":"+g.Note)
			}
		}
		return out
	}
	if got := inbox(""); len(got) != 0 {
		t.Fatalf("open inbox still lists the muted group: %v", got)
	}
	if got := inbox("?status=muted"); len(got) != 1 || got[0] != "admintest-triage-1:muted:extension noise" {
		t.Fatalf("muted filter = %v", got)
	}
	if got := inbox("?status=all"); len(got) != 1 {
		t.Fatalf("all filter = %v", got)
	}
	if rec := call(http.MethodGet, "/api/admin/client-errors?status=closed", ""); rec.Code != http.StatusBadRequest {
		t.Fatalf("bad status filter = %d, want 400", rec.Code)
	}
	var detail struct {
		Triage struct {
			Status    string  `json:"status"`
			UpdatedBy *string `json:"updatedBy"`
		} `json:"triage"`
	}
	decode(call(http.MethodGet, "/api/admin/client-errors/admintest-triage-1", ""), &detail)
	if detail.Triage.Status != "muted" || detail.Triage.UpdatedBy == nil {
		t.Fatalf("detail triage = %+v", detail.Triage)
	}
	// Reopening upserts rather than inserting a second row.
	if rec := call(http.MethodPost, "/api/admin/client-errors/admintest-triage-1/triage", `{"status":"open"}`); rec.Code != http.StatusOK {
		t.Fatalf("reopen = %d", rec.Code)
	}
	if got := inbox(""); len(got) != 1 || got[0] != "admintest-triage-1:open:" {
		t.Fatalf("reopened inbox = %v", got)
	}

	var audits int
	if err := pool.QueryRow(ctx, `select count(*) from platform.audit_logs
where actor_profile_id = $1 and resource in ('ops_alert_events', 'client_error_triage')`, learningActorID).Scan(&audits); err != nil {
		t.Fatal(err)
	}
	if audits != 3 {
		t.Fatalf("audit rows = %d, want 3 (one acknowledge, two triage writes)", audits)
	}
}
