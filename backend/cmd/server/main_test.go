package main

import (
	"bytes"
	"context"
	"errors"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

// bootEnvNames are the variables these tests decide; anything the developer's
// shell exports is blanked first so it cannot pass or fail a case.
var bootEnvNames = []string{
	"APP_ENV", "GO_ENV", "ENVIRONMENT", "RAILWAY_ENVIRONMENT_ID", "RAILWAY_ENVIRONMENT_NAME",
	"RAILWAY_SERVICE_NAME", "SINGLE_UNIT", "DATABASE_URL", "RLS_BYPASS_DATABASE_URL", "ALLOWED_ORIGINS",
	"RUN_MIGRATIONS", "TRUST_PROXY_HEADERS", "EDGE_PROXY_SECRET", "SENTRY_DSN", "SENTRY_REQUIRED",
	"SEED_TEST_USER_PASSWORD", "SECRETS_ENCRYPTION_KEY", "CREDENTIAL_SIGNING_KEY", "HOCUSPOCUS_AUTH_SECRET",
	"RUN_CHALLENGE_SIGNING_KEY", "RUN_CHALLENGE_SIGNING_KID", "RUN_RESULT_VERIFY_KEYS", "CODE_RUNNER_DISABLED",
	"PLATFORM_ADMIN_EMAIL", "PLATFORM_ADMIN_DOMAIN",
}

func setBootEnv(t *testing.T, vars map[string]string) {
	t.Helper()
	for _, name := range bootEnvNames {
		t.Setenv(name, "")
	}
	for name, value := range vars {
		t.Setenv(name, value)
	}
}

func productionBootEnv() map[string]string {
	return map[string]string{
		"APP_ENV":                   "production",
		"RAILWAY_ENVIRONMENT_ID":    "railway-test",
		"DATABASE_URL":              "postgres://example.invalid/linear_pad",
		"RLS_BYPASS_DATABASE_URL":   "postgres://bypass@example.invalid/linear_pad",
		"ALLOWED_ORIGINS":           "https://linearpad.linearbits.com",
		"RUN_MIGRATIONS":            "true",
		"TRUST_PROXY_HEADERS":       "true",
		"EDGE_PROXY_SECRET":         "edge-secret",
		"SENTRY_DSN":                "https://public@example.invalid/1",
		"SECRETS_ENCRYPTION_KEY":    "secrets-key",
		"CREDENTIAL_SIGNING_KEY":    "credential-seed",
		"HOCUSPOCUS_AUTH_SECRET":    "collab-secret",
		"RUN_CHALLENGE_SIGNING_KEY": "challenge-seed",
		"RUN_CHALLENGE_SIGNING_KID": "pad-api-2026-12",
		"RUN_RESULT_VERIFY_KEYS":    "judge:public",
	}
}

// config.Validate holds the case-by-case production rules; these pin that the
// binary applies them, once, before anything else starts.
func TestBootConfigAppliesProductionValidation(t *testing.T) {
	setBootEnv(t, productionBootEnv())
	if _, err := bootConfig(); err != nil {
		t.Fatalf("valid production config: %v", err)
	}

	for _, name := range []string{"DATABASE_URL", "RLS_BYPASS_DATABASE_URL", "ALLOWED_ORIGINS", "TRUST_PROXY_HEADERS", "SENTRY_DSN", "SECRETS_ENCRYPTION_KEY"} {
		t.Run(name, func(t *testing.T) {
			env := productionBootEnv()
			delete(env, name)
			setBootEnv(t, env)
			_, err := bootConfig()
			if err == nil || !strings.Contains(err.Error(), name) {
				t.Fatalf("production boot without %s: %v", name, err)
			}
		})
	}

	env := productionBootEnv()
	env["SEED_TEST_USER_PASSWORD"] = "correct-horse-battery"
	setBootEnv(t, env)
	if _, err := bootConfig(); err == nil {
		t.Fatal("expected SEED_TEST_USER_PASSWORD to fail production boot")
	}
}

func TestBootConfigSelfHostedProductionUsesFirstPartyErrorReporting(t *testing.T) {
	env := productionBootEnv()
	delete(env, "RAILWAY_ENVIRONMENT_ID")
	delete(env, "SENTRY_DSN")
	setBootEnv(t, env)
	if _, err := bootConfig(); err != nil {
		t.Fatalf("self-hosted production configuration: %v", err)
	}
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "railway-test")
	t.Setenv("SENTRY_REQUIRED", "false")
	if _, err := bootConfig(); err != nil {
		t.Fatalf("first-party reporting on Railway: %v", err)
	}
	t.Setenv("SENTRY_REQUIRED", "fales")
	if _, err := bootConfig(); err == nil {
		t.Fatal("expected an invalid reporting requirement to fail configuration")
	}
}

func TestBootConfigAllowsLocalRealtimeOnlyMode(t *testing.T) {
	setBootEnv(t, nil)
	if _, err := bootConfig(); err != nil {
		t.Fatalf("local realtime-only mode: %v", err)
	}
}

func TestBootConfigRefusesAnOwnerOutsideTheStaffDomain(t *testing.T) {
	setBootEnv(t, map[string]string{"PLATFORM_ADMIN_DOMAIN": "example.com", "PLATFORM_ADMIN_EMAIL": "owner@elsewhere.com"})
	if _, err := bootConfig(); err == nil || !strings.Contains(err.Error(), "PLATFORM_ADMIN_EMAIL") {
		t.Fatalf("owner outside the staff domain: %v", err)
	}
	t.Setenv("PLATFORM_ADMIN_EMAIL", "owner@example.com")
	if _, err := bootConfig(); err != nil {
		t.Fatalf("owner on the staff domain: %v", err)
	}
}

func TestNewHTTPServer(t *testing.T) {
	t.Parallel()

	const addr = "127.0.0.1:8070"
	handler := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})
	srv := newHTTPServer(addr, handler)

	if srv.Addr != addr {
		t.Fatalf("Addr = %q, want %q", srv.Addr, addr)
	}
	if srv.ReadHeaderTimeout != 10*time.Second {
		t.Errorf("ReadHeaderTimeout = %s, want 10s", srv.ReadHeaderTimeout)
	}
	// 60s, not 5m: upload routes extend their own read deadline, so the
	// server-wide bound only has to fit an ordinary 2 MB body (see newHTTPServer).
	if srv.ReadTimeout != 60*time.Second {
		t.Errorf("ReadTimeout = %s, want 60s", srv.ReadTimeout)
	}
	if srv.WriteTimeout != 5*time.Minute {
		t.Errorf("WriteTimeout = %s, want 5m", srv.WriteTimeout)
	}
	if srv.IdleTimeout != 120*time.Second {
		t.Errorf("IdleTimeout = %s, want 2m", srv.IdleTimeout)
	}
	if srv.Handler == nil {
		t.Fatal("Handler is nil")
	}
	recorder := httptest.NewRecorder()
	srv.Handler.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/", nil))
	if recorder.Code != http.StatusNoContent {
		t.Errorf("handler status = %d, want %d", recorder.Code, http.StatusNoContent)
	}
}

func TestServeReturnsUnexpectedListenError(t *testing.T) {
	t.Parallel()

	want := errors.New("listen failed")
	err := serve(context.Background(), context.Background, &http.Server{}, func() error { return want })
	if !errors.Is(err, want) {
		t.Fatalf("serve() error = %v, want %v", err, want)
	}
}

func TestServeTreatsClosedServerAsClean(t *testing.T) {
	t.Parallel()

	err := serve(context.Background(), context.Background, &http.Server{}, func() error { return http.ErrServerClosed })
	if err != nil {
		t.Fatalf("serve() error = %v, want nil", err)
	}
}

func TestServeGracefullyShutsDownAfterCancellation(t *testing.T) {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen: %v", err)
	}
	t.Cleanup(func() { _ = listener.Close() })

	requestStarted := make(chan struct{})
	releaseRequest := make(chan struct{})
	srv := newHTTPServer(listener.Addr().String(), http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		close(requestStarted)
		<-releaseRequest
		_, _ = io.WriteString(w, "ok")
	}))

	ctx, cancel := context.WithCancel(context.Background())
	serveErr := make(chan error, 1)
	go func() {
		serveErr <- serve(ctx, context.Background, srv, func() error { return srv.Serve(listener) })
	}()

	responseErr := make(chan error, 1)
	go func() {
		resp, err := http.Get("http://" + listener.Addr().String())
		if err != nil {
			responseErr <- err
			return
		}
		defer resp.Body.Close()
		body, err := io.ReadAll(resp.Body)
		if err == nil && string(body) != "ok" {
			err = errors.New("unexpected response body")
		}
		responseErr <- err
	}()

	select {
	case <-requestStarted:
	case <-time.After(2 * time.Second):
		t.Fatal("request did not reach handler")
	}
	cancel()
	close(releaseRequest)

	select {
	case err := <-responseErr:
		if err != nil {
			t.Fatalf("request error: %v", err)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("request did not finish during graceful shutdown")
	}

	select {
	case err := <-serveErr:
		if err != nil {
			t.Fatalf("serve() error = %v, want nil", err)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("serve did not return after graceful shutdown")
	}
}

// Without the edge secret the client-IP resolver trusts neither CF-Connecting-IP
// nor X-Forwarded-For, so every request resolves to the proxy's own address and
// every IP-keyed rate limit collapses into one site-wide bucket. That is silent
// until sign-in starts returning 429 to everyone, so production says so once, at
// boot, where the deploy log and error monitoring will carry it.
func TestStartupWarnsOnceWhenProductionLacksTheEdgeSecret(t *testing.T) {
	var logs bytes.Buffer
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewTextHandler(&logs, &slog.HandlerOptions{Level: slog.LevelDebug})))
	t.Cleanup(func() { slog.SetDefault(previous) })

	t.Setenv("APP_ENV", "production")
	t.Setenv("TRUST_PROXY_HEADERS", "true")
	t.Setenv("EDGE_PROXY_SECRET", "")
	warnOnIncompleteEdgeTrust(config.Load())

	out := logs.String()
	if strings.Count(out, "level=WARN") != 1 {
		t.Fatalf("want exactly one WARN, got: %q", out)
	}
	for _, want := range []string{"EDGE_PROXY_SECRET", "one bucket", "rate limit"} {
		if !strings.Contains(out, want) {
			t.Errorf("the warning does not mention %q: %q", want, out)
		}
	}

	logs.Reset()
	t.Setenv("EDGE_PROXY_SECRET", "edge-secret")
	warnOnIncompleteEdgeTrust(config.Load())
	if logs.Len() != 0 {
		t.Fatalf("a fully configured production logged: %q", logs.String())
	}

	logs.Reset()
	t.Setenv("APP_ENV", "")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
	t.Setenv("EDGE_PROXY_SECRET", "")
	warnOnIncompleteEdgeTrust(config.Load())
	if logs.Len() != 0 {
		t.Fatalf("a development run logged: %q", logs.String())
	}
}

// The warning is deliberately not a boot failure: the variable is set outside
// this repository, and a deploy that crash-loops the API over a missing one is
// a worse outage than shared rate-limit buckets.
func TestMissingEdgeSecretDoesNotStopProductionBoot(t *testing.T) {
	env := productionBootEnv()
	delete(env, "EDGE_PROXY_SECRET")
	setBootEnv(t, env)
	if _, err := bootConfig(); err != nil {
		t.Fatalf("a missing EDGE_PROXY_SECRET must warn, not fail the boot: %v", err)
	}
}

func TestListenPortFollowsTheAddrFlag(t *testing.T) {
	cases := []struct{ addr, fallback, want string }{
		{":8070", "8070", "8070"},
		{":9000", "8070", "9000"},
		{"127.0.0.1:9100", "8070", "9100"},
		{"[::1]:9200", "8070", "9200"},
		{"bogus", "8070", "8070"},
	}
	for _, c := range cases {
		if got := listenPort(c.addr, c.fallback); got != c.want {
			t.Errorf("listenPort(%q, %q) = %q, want %q", c.addr, c.fallback, got, c.want)
		}
	}
}

// The release step is chosen before the serving flags are parsed, so the
// pre-deploy command never reaches the listener or its production checks.
func TestMigrateOnlyIsRecognisedInEitherFlagSpelling(t *testing.T) {
	for _, args := range [][]string{{"--migrate-only"}, {"-migrate-only"}, {"-addr", ":1", "--migrate-only"}} {
		if !migrateOnlyRequested(args) {
			t.Errorf("%v not recognised", args)
		}
	}
	for _, args := range [][]string{nil, {"-addr", ":8070"}, {"--migrate"}} {
		if migrateOnlyRequested(args) {
			t.Errorf("%v taken as --migrate-only", args)
		}
	}
}

func TestMigrateOnlyRefusesWithoutADatabase(t *testing.T) {
	env := productionBootEnv()
	delete(env, "DATABASE_URL")
	setBootEnv(t, env)
	if err := runMigrateOnly(); err == nil || !strings.Contains(err.Error(), "DATABASE_URL") {
		t.Fatalf("runMigrateOnly without DATABASE_URL: %v", err)
	}
}
