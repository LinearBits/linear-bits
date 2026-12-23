//go:build integration && jobs_embedded && !no_jobs

package app

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/enterprise/search"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile/profiletest"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/jackc/pgx/v5/pgxpool"
)

type mcpConsentSession struct{ member *jobcontract.Profile }

func (a mcpConsentSession) ProfileFromRequest(context.Context, *http.Request) (*jobcontract.Profile, int, string) {
	return a.member, 0, ""
}

// Real OAuth grants, profile resolution, Jobs, Learn and owner-scoped search.
// ERP is a port fixture here to avoid depending on a particular tenant seed.
func TestPlatformMCPEmbedded(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("TEST_DATABASE_URL unset")
	}
	ctx := context.Background()
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil || !strings.Contains(strings.ToLower(cfg.ConnConfig.Database), "test") {
		t.Fatal("requires a disposable test database")
	}
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal("test database unavailable")
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	db := database.NewDB(pool)
	member := profiletest.EngagementProfile(t, ctx, pool, "free", false)
	profiles := newJobsProfileStoreAdapter(profile.NewRepository(db, nil))
	p, err := profiles.ProfileByID(ctx, member)
	if err != nil || p == nil || p.EmailVerifiedAt == nil {
		t.Fatal("verified member lookup failed")
	}
	runtime, err := jobcontract.Open(jobcontract.Deps{Pool: pool, Profiles: profiles, Auth: mcpConsentSession{p}}, jobcontract.Config{})
	if err != nil {
		t.Fatal(err)
	}
	flags := featureflags.StaticGate{featureflags.Plans: true, featureflags.GlobalSearch: true, featureflags.Credentials: true, featureflags.JobsConnectors: true, featureflags.JobsCustomers: true, featureflags.Jobs: true}
	hub := newJobsBridge(runtime, flags)
	wireMCP(hub, platformMCP{flags: flags, search: search.NewRepository(db), learning: learning.NewRepository(db), credentials: credential.NewRepository(db), erp: &mcpSources{}})
	mux := http.NewServeMux()
	hub.Register(mux)
	const resource = "https://example.com/api/mcp"
	t.Setenv("API_PUBLIC_URL", "https://example.com")
	const callback = "http://127.0.0.1:32123/callback"
	post := func(path, contentType, body, token string, want int) []byte {
		t.Helper()
		r := httptest.NewRequest("POST", path, strings.NewReader(body))
		r.Header.Set("Content-Type", contentType)
		if token != "" {
			r.Header.Set("Authorization", "Bearer "+token)
		}
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("%s returned %d, want %d", path, w.Code, want)
		}
		return w.Body.Bytes()
	}
	const jsonType = "application/json"
	const formType = "application/x-www-form-urlencoded"
	var client struct {
		ID string `json:"client_id"`
	}
	raw := post("/api/oauth/register", jsonType, `{"client_name":"Platform test","redirect_uris":["`+callback+`"]}`, "", 201)
	if json.Unmarshal(raw, &client) != nil || client.ID == "" {
		t.Fatal("registration failed")
	}
	verifier := strings.Repeat("v", 48)
	hash := sha256.Sum256([]byte(verifier))
	authorize := func(scope, target string, status int) string {
		payload, _ := json.Marshal(map[string]string{"clientId": client.ID, "redirectUri": callback, "scope": scope,
			"resource": target, "codeChallengeMethod": "S256", "codeChallenge": base64.RawURLEncoding.EncodeToString(hash[:])})
		data := post("/api/jobs/oauth/authorize", jsonType, string(payload), "", status)
		if status != 200 {
			return ""
		}
		var result struct{ Redirect string }
		if json.Unmarshal(data, &result) != nil {
			t.Fatal("auth failed")
		}
		redirect, err := url.Parse(result.Redirect)
		if err != nil || redirect.Query().Get("code") == "" {
			t.Fatal("missing code")
		}
		return redirect.Query().Get("code")
	}
	authorize("learn:write", resource, 400)
	authorize("learn:read", "https://example.com/other", 400)
	grant := func(scope string) string {
		code := authorize(scope, resource, 200)
		values := url.Values{"client_id": {client.ID}, "redirect_uri": {callback}, "grant_type": {"authorization_code"}, "code": {code}, "code_verifier": {verifier}, "resource": {"https://example.com/other"}}
		post("/api/oauth/token", formType, values.Encode(), "", 400)
		values.Set("resource", resource)
		var issued struct {
			Token string `json:"access_token"`
			Scope string
		}
		data := post("/api/oauth/token", formType, values.Encode(), "", 200)
		if json.Unmarshal(data, &issued) != nil || issued.Token == "" || issued.Scope != scope {
			t.Fatal("grant differs from consent")
		}
		return issued.Token
	}
	const list = `{"jsonrpc":"2.0","id":1,"method":"tools/list"}`
	toolNames := func(token string) map[string]bool {
		t.Helper()
		var page struct {
			Result struct{ Tools []struct{ Name string } }
		}
		if err := json.Unmarshal(post("/api/mcp", jsonType, list, token, 200), &page); err != nil || len(page.Result.Tools) == 0 {
			t.Fatal("no tool catalog")
		}
		names := map[string]bool{}
		for _, tool := range page.Result.Tools {
			names[tool.Name] = true
		}
		return names
	}
	onlyLearn := grant("learn:read")
	tools := toolNames(onlyLearn)
	if !tools["search_learning"] || tools["search_jobs"] || tools["search_erp"] {
		t.Fatal("Learn grant crossed product boundaries")
	}
	all := grant("jobs:read learn:read workspace:read erp:read")
	tools = toolNames(all)
	for _, name := range []string{"search_learning", "search_workspace", "search_jobs", "list_erp_workspaces", "search_erp"} {
		if !tools[name] {
			t.Fatalf("missing tool %s", name)
		}
	}
	if tools["save_job"] {
		t.Fatal("read access exposed a write tool")
	}
	for name, args := range map[string]string{
		"get_learning_progress": "{}", "list_credentials": "{}", "list_applications": "{}", "list_erp_workspaces": "{}",
		"search_learning": `{"query":"data"}`, "search_workspace": `{"query":"example"}`, "search_erp": `{"query":"inv","tenantId":"` + testTenant + `"}`,
	} {
		body := `{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"` + name + `","arguments":` + args + `}}`
		result := string(post("/api/mcp", jsonType, body, all, 200))
		if !strings.Contains(result, `"structuredContent"`) {
			t.Errorf("%s failed: %s", name, result)
		}
	}
	other := profiletest.EngagementProfile(t, ctx, pool, "free", false)
	if _, err := pool.Exec(ctx, `insert into public.prep_plans(owner_profile_id, title, notes, origin)
		values ($1,'MCP owner plan','sensitive-note','template'), ($2,'MCP other plan','','template')`, member, other); err != nil {
		t.Fatal(err)
	}
	plans := func(query string) string {
		body := `{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"search_learning","arguments":{"kind":"plan","query":"` + query + `"}}}`
		return string(post("/api/mcp", jsonType, body, onlyLearn, 200))
	}
	if got := plans("MCP"); !strings.Contains(got, "MCP owner plan") || strings.Contains(got, "other plan") || strings.Contains(got, "sensitive-note") {
		t.Fatal("study plan isolation failed")
	}
	if !strings.Contains(plans("sensitive-note"), `"results":[]`) {
		t.Fatal("private notes affected the search")
	}
	flags[featureflags.JobsInbox] = false
	flags[featureflags.JobsAiApply] = false
	flags[featureflags.GlobalSearch] = false
	tools = toolNames(all)
	for _, name := range []string{"list_unread_mail", "list_matches", "search_workspace", "search_learning", "search_erp"} {
		if tools[name] {
			t.Errorf("disabled tool remained: %s", name)
		}
		body := `{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"` + name + `"}}`
		if result := string(post("/api/mcp", jsonType, body, all, 200)); !strings.Contains(result, "-32602") {
			t.Errorf("disabled tool reachable: %s", name)
		}
	}
}
