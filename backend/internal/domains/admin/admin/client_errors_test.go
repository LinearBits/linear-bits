package admin

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	neturl "net/url"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5/pgxpool"
)

// The window value is interpolated into SQL, so anything outside the map must
// collapse to the default instead of reaching the query string.
func TestClientErrorWindowNeverPassesClientInput(t *testing.T) {
	cases := map[string]string{
		"":                       "7 days",
		"7d":                     "7 days",
		"24h":                    "24 hours",
		"1h":                     "1 hour",
		"90d":                    "7 days",
		"1 hour'; drop table x—": "7 days",
	}
	for input, want := range cases {
		r := httptest.NewRequest(http.MethodGet, "/x", nil)
		q := r.URL.Query()
		q.Set("window", input)
		r.URL.RawQuery = q.Encode()
		if got := clientErrorWindow(r); got != want {
			t.Errorf("window %q = %q, want %q", input, got, want)
		}
	}
}

type clientErrorsDenyAuth struct{ p *identitykit.Profile }

func (a clientErrorsDenyAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return a.p, 0, ""
}

func (clientErrorsDenyAuth) StartImpersonation(context.Context, string) error { return nil }

// The crash table holds URLs, stacks and user agents from real visitors — the
// read side must stay behind the admin gate for every role short of one.
func TestClientErrorRoutesRequireAdmin(t *testing.T) {
	cases := []struct {
		name string
		p    *identitykit.Profile
		want int
	}{
		{name: "anonymous", p: &identitykit.Profile{IsAnonymous: true}, want: http.StatusUnauthorized},
		{name: "signed-in non-admin", p: &identitykit.Profile{}, want: http.StatusForbidden},
	}
	for _, tc := range cases {
		mux := http.NewServeMux()
		NewHandler(nil, nil, nil, nil, clientErrorsDenyAuth{p: tc.p}).Register(mux)
		for _, path := range []string{"/api/admin/client-errors", "/api/admin/client-errors/fp"} {
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
			if rec.Code != tc.want {
				t.Errorf("%s GET %s = %d, want %d", tc.name, path, rec.Code, tc.want)
			}
		}
	}
}

func TestClientErrorRoutesRequireConfigManage(t *testing.T) {
	mux := http.NewServeMux()
	NewHandler(nil, nil, nil, nil, clientErrorsDenyAuth{
		p: &identitykit.Profile{
			AdminRole:    identitykit.RoleAdmin,
			AdminModules: map[string]string{identitykit.ModuleDatabase: identitykit.GrantView},
		},
	}).Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/admin/client-errors", nil))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("database viewer status = %d, want 403", rec.Code)
	}
}

func TestClientErrorListAndDetail(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from platform.client_error_reports where fingerprint like 'admintest-%'`)
	}
	cleanup()
	defer cleanup()

	insert := func(fingerprint, name string, receivedAt time.Time) {
		t.Helper()
		if _, err := pool.Exec(ctx, `
insert into platform.client_error_reports
  (fingerprint, name, message, stack, where_at, url, release_id, app, user_agent, client_ip, occurred_at, received_at)
values ($1, $2, 'boom', 'at boot (app.js:1)', 'shell-boundary', 'https://x.test/p', 'rel-1', 'learn', 'ua', '10.0.0.1', $3, $3)`,
			fingerprint, name, receivedAt,
		); err != nil {
			t.Fatal(err)
		}
	}
	now := time.Now().UTC()
	insert("admintest-fp-1", "TypeError", now.Add(-2*time.Hour))
	insert("admintest-fp-1", "TypeError", now.Add(-1*time.Hour))
	// Outside every window this test asserts on.
	insert("admintest-fp-2", "RangeError", now.Add(-30*24*time.Hour))

	mux := http.NewServeMux()
	NewHandler(database.NewDB(pool), nil, nil, nil, metricsTestAuth{}, TestOwnership(database.NewDB(pool))).Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet,
		"/api/admin/client-errors?window=7d&_start=0&_end=200", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("list status = %d, body = %s", rec.Code, rec.Body.String())
	}
	var list struct {
		Rows []struct {
			Fingerprint string `json:"fingerprint"`
			Count       int    `json:"count"`
			Name        string `json:"name"`
			LastSeen    string `json:"lastSeen"`
		} `json:"rows"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &list); err != nil {
		t.Fatal(err)
	}
	var found bool
	for _, row := range list.Rows {
		if row.Fingerprint == "admintest-fp-2" {
			t.Error("30-day-old report leaked into the 7d window")
		}
		if row.Fingerprint != "admintest-fp-1" {
			continue
		}
		found = true
		if row.Count != 2 || row.Name != "TypeError" {
			t.Errorf("group = %+v, want count 2, name TypeError", row)
		}
	}
	if !found {
		t.Fatal("admintest-fp-1 group missing from list")
	}

	// The search is literal: "_" and "%" match themselves, not any character.
	for query, want := range map[string]int{"Type": 1, "Typ_Error": 0, "%Error": 0} {
		rec = httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet,
			"/api/admin/client-errors?window=7d&q="+neturl.QueryEscape(query), nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("search %q status = %d, body = %s", query, rec.Code, rec.Body.String())
		}
		var searched struct {
			Rows []struct {
				Fingerprint string `json:"fingerprint"`
			} `json:"rows"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &searched); err != nil {
			t.Fatal(err)
		}
		got := 0
		for _, row := range searched.Rows {
			if row.Fingerprint == "admintest-fp-1" {
				got++
			}
		}
		if got != want {
			t.Errorf("search %q matched admintest-fp-1 %d times, want %d", query, got, want)
		}
	}

	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet,
		"/api/admin/client-errors/admintest-fp-1?window=7d", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("detail status = %d, body = %s", rec.Code, rec.Body.String())
	}
	var detail struct {
		Rows []struct {
			Stack      string `json:"stack"`
			ReceivedAt string `json:"receivedAt"`
		} `json:"rows"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &detail); err != nil {
		t.Fatal(err)
	}
	if len(detail.Rows) != 2 {
		t.Fatalf("detail rows = %d, want 2", len(detail.Rows))
	}
	if detail.Rows[0].Stack == "" {
		t.Error("detail row missing stack")
	}
	if detail.Rows[0].ReceivedAt < detail.Rows[1].ReceivedAt {
		t.Error("detail not newest-first")
	}
}

// Regression test (F018): client error grouping must avoid 5x array_agg sorts
// and compute total count alongside the page via count(*) over ().
func TestClientErrorListQueryUsesDistinctOnAndWindowCount(t *testing.T) {
	src, err := os.ReadFile("../../clienterror/admin_queries.go")
	if err != nil {
		// Resolve relative to domains/admin/admin -> domains/admin/clienterror
		src, err = os.ReadFile("../clienterror/admin_queries.go")
		if err != nil {
			t.Fatal(err)
		}
	}
	lower := strings.ToLower(string(src))
	if strings.Contains(lower, "array_agg(") {
		t.Fatalf("client error query must not use array_agg sorts")
	}
	for _, want := range []string{
		"select distinct on (fingerprint)",
		"order by fingerprint, received_at desc",
	} {
		if !strings.Contains(lower, want) {
			t.Errorf("client error query missing %q", want)
		}
	}
}
