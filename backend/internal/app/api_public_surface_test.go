package app_test

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"os"
	"os/exec"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	httptransport "github.com/LinearBits/linear-bits/internal/transport/http"
	"github.com/LinearBits/linear-bits/realtime/hub"
)

// publicSurfaceServer boots the real composition root behind the real transport
// stack — CORS guard, rate limiter, session middleware and timeouts included —
// so these assertions are about the deployed request path, not a bare mux.
//
// Integration test — skipped unless DATABASE_URL is set.
func publicSurfaceServer(t *testing.T) *httptest.Server {
	t.Helper()
	url := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if url == "" {
		t.Skip("DATABASE_URL not set")
	}
	t.Setenv("DATABASE_URL", url)
	t.Setenv("RUN_MIGRATIONS", "true")
	// A configured allowlist is the deployed shape; without one the origin guard
	// is permissive and would prove nothing.
	t.Setenv("ALLOWED_ORIGINS", "https://learn.example")

	svc, err := app.Open(context.Background(), config.Load())
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	if svc == nil || !svc.Enabled() {
		t.Fatal("expected enabled service")
	}
	t.Cleanup(svc.Close)

	ts := httptest.NewServer(httptransport.Handler(hub.NewWithMaxRooms(16), svc, config.Load()))
	t.Cleanup(ts.Close)
	return ts
}

// The unsubscribe link in a review-reminder digest opens a page served by this
// API, whose form then posts back to the API's own origin — an origin that is
// not on the frontend allowlist. Both halves must work, or the only opt-out a
// reminder email offers is a dead link.
func TestReminderUnsubscribePageAndPostAreReachable(t *testing.T) {
	// A configured mail service is what makes the reminder routes exist at all.
	t.Setenv("SMTP_HOST", "smtp.invalid")
	t.Setenv("SMTP_FROM", "reminders@learn.example")
	ts := publicSurfaceServer(t)

	res, err := http.Get(ts.URL + "/api/learning-reminders/unsubscribe?token=not-a-real-token")
	if err != nil {
		t.Fatalf("get page: %v", err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("unsubscribe page returned %d, want 200", res.StatusCode)
	}
	if ct := res.Header.Get("Content-Type"); !strings.HasPrefix(ct, "text/html") {
		t.Fatalf("unsubscribe page Content-Type = %q, want text/html", ct)
	}

	form := strings.NewReader("token=not-a-real-token")
	req, err := http.NewRequest(http.MethodPost,
		ts.URL+"/api/learning-reminders/unsubscribe", form)
	if err != nil {
		t.Fatalf("new request: %v", err)
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	// What a browser sends when submitting the form on the page above.
	req.Header.Set("Origin", ts.URL)
	post, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("post: %v", err)
	}
	defer post.Body.Close()
	if post.StatusCode != http.StatusOK {
		t.Fatalf("unsubscribe post returned %d, want 200", post.StatusCode)
	}
}

// The onboarding mail's unsubscribe link is opened from an inbox, so the form it
// renders posts back from the API's own origin, which ALLOWED_ORIGINS does not
// list. It has to be exempt from the origin check like the reminder route.
func TestDripUnsubscribePageAndPostAreReachable(t *testing.T) {
	t.Setenv("SMTP_HOST", "smtp.invalid")
	t.Setenv("SMTP_FROM", "reminders@learn.example")
	t.Setenv("API_PUBLIC_URL", "https://api.example")
	ts := publicSurfaceServer(t)

	res, err := http.Get(ts.URL + "/api/learning-drip/unsubscribe?token=not-a-real-token")
	if err != nil {
		t.Fatalf("get page: %v", err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("unsubscribe page returned %d, want 200", res.StatusCode)
	}

	req, err := http.NewRequest(http.MethodPost, ts.URL+"/api/learning-drip/unsubscribe",
		strings.NewReader("token=not-a-real-token"))
	if err != nil {
		t.Fatalf("new request: %v", err)
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("Origin", ts.URL)
	post, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("post: %v", err)
	}
	defer post.Body.Close()
	if post.StatusCode != http.StatusOK {
		t.Fatalf("unsubscribe post returned %d, want 200", post.StatusCode)
	}
}

// The crash beacon is the one endpoint that must answer a visitor who is not
// signed in and whose page is already broken. A 401/403 here means crashes from
// logged-out visitors are never reported.
func TestClientErrorBeaconAcceptsLoggedOutReport(t *testing.T) {
	ts := publicSurfaceServer(t)

	body := `{"name":"TypeError","message":"x is not a function","where":"/learn","app":"learn"}`
	req, err := http.NewRequest(http.MethodPost, ts.URL+"/api/client-errors", strings.NewReader(body))
	if err != nil {
		t.Fatalf("new request: %v", err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Origin", "https://learn.example")

	// No cookie jar: this client has no session of any kind.
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("post: %v", err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusAccepted {
		t.Fatalf("beacon returned %d, want 202", res.StatusCode)
	}
	var out map[string]bool
	if err := json.NewDecoder(res.Body).Decode(&out); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if !out["ok"] {
		t.Fatal("beacon accepted the report but did not store it")
	}
}

// Acceptance rate is a community signal shown on catalog cards, including to
// visitors who have never signed in.
func TestProblemStatsReadIsAnonymous(t *testing.T) {
	ts := publicSurfaceServer(t)

	req, err := http.NewRequest(http.MethodGet,
		ts.URL+"/api/learning/problem-stats?problemId=two-sum", nil)
	if err != nil {
		t.Fatalf("new request: %v", err)
	}
	req.Header.Set("Origin", "https://learn.example")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("get: %v", err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("problem stats returned %d, want 200", res.StatusCode)
	}
	var out struct {
		Stats []struct {
			ProblemID      string `json:"problemId"`
			SampleTooSmall bool   `json:"sampleTooSmall"`
			AcceptanceRate *any   `json:"acceptanceRate"`
		} `json:"stats"`
	}
	if err := json.NewDecoder(res.Body).Decode(&out); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if len(out.Stats) != 1 || out.Stats[0].ProblemID != "two-sum" {
		t.Fatalf("stats = %+v, want one entry for the requested problem", out.Stats)
	}
	// An empty database has no sample, and the suppressed shape must carry no
	// numbers at all rather than a 0% acceptance rate.
	if !out.Stats[0].SampleTooSmall || out.Stats[0].AcceptanceRate != nil {
		t.Fatalf("empty aggregate leaked numbers: %+v", out.Stats[0])
	}
}

// The learner-facing routes added in waves 2-3 must reject an unauthenticated
// caller with 401 rather than 404: a 404 would mean the route is not mounted at
// all, which is the failure this wiring pass exists to prevent.
func TestLearnerRoutesAreMountedAndRequireASession(t *testing.T) {
	ts := publicSurfaceServer(t)

	for _, path := range []string{
		"/api/learning/rewards",
		"/api/learning/submissions",
		"/api/learning/submissions/missing/percentile",
		// A token balance is per-account, so an anonymous read must be a 401.
		// Answering it at all would either invent an allowance or leak one.
		"/api/learning/tokens",
	} {
		req, err := http.NewRequest(http.MethodGet, ts.URL+path, nil)
		if err != nil {
			t.Fatalf("new request: %v", err)
		}
		req.Header.Set("Origin", "https://learn.example")
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatalf("get %s: %v", path, err)
		}
		res.Body.Close()
		if res.StatusCode == http.StatusNotFound {
			t.Fatalf("%s is not mounted (404)", path)
		}
		if res.StatusCode != http.StatusUnauthorized {
			t.Fatalf("%s returned %d, want 401 for an anonymous caller", path, res.StatusCode)
		}
	}
	res, err := http.Get(ts.URL + "/api/learning/daily")
	if err != nil {
		t.Fatal(err)
	}
	res.Body.Close()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("public daily learning status: %d (want 200)", res.StatusCode)
	}
}

// The CLI probes CORS in addition to discovery and authenticated calls. Exercise
// the production transport so the preflight reaches the same middleware.
func TestLiveCLIInteropAgainstGoServer(t *testing.T) {
	cliPath := strings.TrimSpace(os.Getenv("LINEAR_MCP_CLI"))
	if cliPath == "" {
		t.Skip("set LINEAR_MCP_CLI=/path/to/linear-mcp/bin/linearbits-mcp.js to run cross-repo CLI E2E")
	}
	t.Setenv("APP_URL", "https://learn.example")
	t.Setenv("API_PUBLIC_URL", "https://learn.example")
	t.Setenv("RUN_CONTENT_SEED", "true")
	ts := publicSurfaceServer(t)
	jar, err := cookiejar.New(nil)
	if err != nil {
		t.Fatal(err)
	}
	client := &http.Client{Jar: jar, Timeout: 10 * time.Second}
	post := func(path, body string, want int) *http.Response {
		t.Helper()
		req, err := http.NewRequestWithContext(t.Context(), http.MethodPost, ts.URL+path, strings.NewReader(body))
		if err != nil {
			t.Fatal(err)
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Origin", "https://learn.example")
		res, err := client.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { res.Body.Close() })
		if res.StatusCode != want {
			t.Fatalf("%s returned %d, want %d", path, res.StatusCode, want)
		}
		return res
	}
	email := fmt.Sprintf("cli-e2e-%d@example.test", time.Now().UnixNano())
	post("/api/auth/signup", fmt.Sprintf(`{"email":%q,"password":"testpassword123","display_name":"CLI E2E","accept_terms":true}`, email), http.StatusOK)
	pat := post("/api/mcp/tokens", `{"name":"CLI E2E","scopes":["learn:read"],"expiresInDays":7}`, http.StatusCreated)
	var token struct {
		Plaintext string `json:"plaintext"`
	}
	if err := json.NewDecoder(pat.Body).Decode(&token); err != nil || token.Plaintext == "" {
		t.Fatal("missing CLI test token")
	}
	run := func(command, input string) string {
		t.Helper()
		ctx, cancel := context.WithTimeout(t.Context(), 30*time.Second)
		defer cancel()
		args := []string{cliPath, command, "--url", ts.URL + "/api/mcp"}
		if command == "doctor" {
			args = append(args, "--json")
		}
		cmd := exec.CommandContext(ctx, "node", args...)
		cmd.Env = append(cmd.Environ(), "LINEARBITS_MCP_TOKEN="+token.Plaintext)
		cmd.Stdin = strings.NewReader(input)
		out, err := cmd.CombinedOutput()
		if err != nil {
			t.Fatalf("%s failed: %v\n%s", command, err, strings.ReplaceAll(string(out), token.Plaintext, "[redacted]"))
		}
		return string(out)
	}
	run("doctor", "")
	out := run("serve",
		`{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25"}}`+"\n"+
			`{"jsonrpc":"2.0","method":"notifications/initialized"}`+"\n"+
			`{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"search","arguments":{"query":"strings"}}}`+"\n")
	if !strings.Contains(out, `"websiteUrl":"https://learn.example"`) || !strings.Contains(out, `"url":"https://learn.example/learn/course/strings"`) {
		t.Fatalf("unexpected CLI bridge output: %s", out)
	}
}
