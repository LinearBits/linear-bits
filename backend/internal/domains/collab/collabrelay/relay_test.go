package collabrelay

import (
	"context"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/coder/websocket"
)

func TestChildEnvIsolatesTheRelayPort(t *testing.T) {
	t.Setenv("PORT", "8080")
	t.Setenv("HOCUSPOCUS_PORT", "1234")
	t.Setenv("HOCUSPOCUS_AUTHZ_URL", "https://api.example/api/collab/authz")
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "test-secret")
	t.Setenv("ALLOWED_ORIGINS", "http://localhost:4321")
	t.Setenv("HOCUSPOCUS_ALLOWED_ORIGINS", "")
	t.Setenv("APP_ENV", "")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")

	env := envMap(childEnv("8070", "43123"))
	if env["PORT"] != "43123" || env["HOCUSPOCUS_PORT"] != "43123" {
		t.Fatalf("relay port = PORT %q HOCUSPOCUS_PORT %q, want 43123", env["PORT"], env["HOCUSPOCUS_PORT"])
	}
	if env["HOCUSPOCUS_BIND"] != "127.0.0.1" {
		t.Fatalf("bind = %q", env["HOCUSPOCUS_BIND"])
	}
	if env["HOCUSPOCUS_AUTHZ_URL"] != "http://127.0.0.1:8070/api/collab/authz" {
		t.Fatalf("authz url = %q", env["HOCUSPOCUS_AUTHZ_URL"])
	}
	if env["HOCUSPOCUS_ALLOWED_ORIGINS"] != "http://localhost:4321" {
		t.Fatalf("origins = %q", env["HOCUSPOCUS_ALLOWED_ORIGINS"])
	}
	if env["HOCUSPOCUS_ALLOW_INSECURE"] == "true" {
		t.Fatal("a configured secret must not turn on insecure mode")
	}
}

func TestChildEnvKeepsTheAPISecretsOut(t *testing.T) {
	t.Setenv("STRIPE_SECRET_KEY", "sk_test_x")
	t.Setenv("SESSION_SECRET", "session-x")
	t.Setenv("GOOGLE_CLIENT_SECRET", "oauth-x")
	t.Setenv("DATABASE_URL", "postgres://relay")
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "test-secret")
	t.Setenv("NODE_OPTIONS", "--max-old-space-size=256")

	env := envMap(childEnv("8070", "43123"))
	for _, key := range []string{"STRIPE_SECRET_KEY", "SESSION_SECRET", "GOOGLE_CLIENT_SECRET"} {
		if _, ok := env[key]; ok {
			t.Fatalf("%s reached the relay child", key)
		}
	}
	for _, key := range []string{"DATABASE_URL", "HOCUSPOCUS_AUTH_SECRET", "NODE_OPTIONS", "PATH"} {
		if env[key] == "" {
			t.Fatalf("%s is missing from the relay child", key)
		}
	}
}

func TestChildEnvUsesDedicatedRelayDatabaseRole(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://api")
	t.Setenv("OWNER_DATABASE_URL", "postgres://owner")
	t.Setenv("HOCUSPOCUS_DATABASE_URL", "postgres://relay?sslmode=require&uselibpqcompat=true")
	env := envMap(childEnv("8070", "43123"))
	if env["DATABASE_URL"] != "postgres://relay?sslmode=require&uselibpqcompat=true" {
		t.Fatal("relay did not receive its dedicated database connection")
	}
	for _, key := range []string{"OWNER_DATABASE_URL", "HOCUSPOCUS_DATABASE_URL"} {
		if _, ok := env[key]; ok {
			t.Fatalf("%s unexpectedly reached the relay child", key)
		}
	}
}

func TestChildEnvAllowsInsecureLocalBootWithoutASecret(t *testing.T) {
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "")
	t.Setenv("HOCUSPOCUS_ALLOW_INSECURE", "")
	t.Setenv("APP_ENV", "")
	t.Setenv("GO_ENV", "")
	t.Setenv("ENVIRONMENT", "")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")

	env := envMap(childEnv("8070", "43123"))
	if env["HOCUSPOCUS_ALLOW_INSECURE"] != "true" {
		t.Fatal("local boot without a secret should allow the insecure relay")
	}
	if _, ok := env["HOCUSPOCUS_AUTHZ_URL"]; ok {
		t.Fatal("authz url should stay unset without a secret")
	}
}

func TestChildEnvRefusesInsecureModeInProduction(t *testing.T) {
	t.Setenv("HOCUSPOCUS_AUTH_SECRET", "")
	t.Setenv("HOCUSPOCUS_ALLOW_INSECURE", "")
	t.Setenv("APP_ENV", "production")

	env := envMap(childEnv("8080", "43123"))
	if env["HOCUSPOCUS_ALLOW_INSECURE"] == "true" {
		t.Fatal("production must not invent insecure mode")
	}
	if env["HOCUSPOCUS_HOSTED"] != "1" {
		t.Fatalf("HOCUSPOCUS_HOSTED = %q, want 1: the relay must apply the hosted origin policy", env["HOCUSPOCUS_HOSTED"])
	}
}

func TestChildEnvDoesNotMarkALocalRelayHosted(t *testing.T) {
	t.Setenv("HOCUSPOCUS_HOSTED", "")
	t.Setenv("APP_ENV", "")
	t.Setenv("GO_ENV", "")
	t.Setenv("ENVIRONMENT", "")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")

	env := envMap(childEnv("8070", "43123"))
	if env["HOCUSPOCUS_HOSTED"] == "1" {
		t.Fatal("a local API must not put the relay on the hosted origin policy")
	}
}

func TestMountProxiesCollabAndFailsReadyzWhenDown(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/healthz" {
			w.WriteHeader(http.StatusOK)
			return
		}
		if r.URL.Path != "/" {
			t.Errorf("upstream path = %q, want /", r.URL.Path)
			http.Error(w, "bad path", http.StatusBadGateway)
			return
		}
		conn, err := websocket.Accept(w, r, &websocket.AcceptOptions{OriginPatterns: []string{"*"}})
		if err != nil {
			return
		}
		defer func() { _ = conn.CloseNow() }()
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()
		kind, msg, err := conn.Read(ctx)
		if err != nil {
			return
		}
		_ = conn.Write(ctx, kind, msg)
	}))
	defer upstream.Close()

	relay := &Relay{upstream: strings.TrimPrefix(upstream.URL, "http://"), proxy: newProxy(strings.TrimPrefix(upstream.URL, "http://"))}
	next := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = io.WriteString(w, "ready")
	})
	front := httptest.NewServer(relay.Mount(next))
	defer front.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	conn, _, err := websocket.Dial(ctx, "ws"+strings.TrimPrefix(front.URL, "http")+"/collab", nil)
	if err != nil {
		t.Fatalf("dial /collab: %v", err)
	}
	defer func() { _ = conn.CloseNow() }()
	payload := []byte("canvas")
	if err := conn.Write(ctx, websocket.MessageText, payload); err != nil {
		t.Fatalf("write: %v", err)
	}
	_, got, err := conn.Read(ctx)
	if err != nil {
		t.Fatalf("read: %v", err)
	}
	if string(got) != string(payload) {
		t.Fatalf("echo = %q, want %q", got, payload)
	}

	health, err := http.Get(front.URL + "/readyz")
	if err != nil {
		t.Fatalf("readyz: %v", err)
	}
	body, _ := io.ReadAll(health.Body)
	health.Body.Close()
	if health.StatusCode != http.StatusOK {
		t.Fatalf("healthy readyz = %d %s", health.StatusCode, body)
	}

	down := Unhealthy(context.DeadlineExceeded).Mount(next)
	rec := httptest.NewRecorder()
	down.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/readyz", nil))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("down readyz = %d, want 503", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), `"collab":"unavailable"`) {
		t.Fatalf("down readyz body = %s", rec.Body.String())
	}
	collab := httptest.NewRecorder()
	down.ServeHTTP(collab, httptest.NewRequest(http.MethodGet, "/collab", nil))
	if collab.Code != http.StatusBadGateway {
		t.Fatalf("down /collab = %d, want 502", collab.Code)
	}
}

func TestStartReportsAMissingServer(t *testing.T) {
	dir := t.TempDir()
	t.Setenv("HOCUSPOCUS_SERVER_DIR", dir)
	_, err := Start(context.Background(), "8070")
	if err == nil {
		t.Fatal("expected start to fail when server.mjs is missing")
	}
}

func envMap(env []string) map[string]string {
	out := make(map[string]string, len(env))
	for _, entry := range env {
		key, val, ok := strings.Cut(entry, "=")
		if ok {
			out[key] = val
		}
	}
	return out
}

func TestHealthyDoesNotCacheACallerThatHungUp(t *testing.T) {
	release := make(chan struct{})
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		select {
		case <-release:
		case <-r.Context().Done():
			return
		}
		w.WriteHeader(http.StatusOK)
	}))
	defer upstream.Close()
	relay := &Relay{upstream: strings.TrimPrefix(upstream.URL, "http://")}

	gone, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	defer cancel()
	if err := relay.Healthy(gone); err == nil {
		t.Fatal("a probe the caller abandoned cannot report healthy")
	}

	close(release)
	if err := relay.Healthy(context.Background()); err != nil {
		t.Fatalf("the abandoned probe's error was served from the cache: %v", err)
	}
}

func TestHealthySharesOneProbeAcrossConcurrentRequests(t *testing.T) {
	var calls atomic.Int32
	entered := make(chan struct{}, 1)
	release := make(chan struct{})
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if calls.Add(1) == 1 {
			entered <- struct{}{}
		}
		select {
		case <-release:
			w.WriteHeader(http.StatusOK)
		case <-r.Context().Done():
		}
	}))
	t.Cleanup(upstream.Close)
	relay := &Relay{upstream: strings.TrimPrefix(upstream.URL, "http://")}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()

	const requests = 12
	results := make(chan error, requests)
	go func() { results <- relay.Healthy(ctx) }()
	select {
	case <-entered:
	case <-ctx.Done():
		t.Fatal("health probe did not reach the relay")
	}
	for range requests - 1 {
		go func() { results <- relay.Healthy(ctx) }()
	}
	time.Sleep(20 * time.Millisecond)
	close(release)
	for range requests {
		if err := <-results; err != nil {
			t.Fatal(err)
		}
	}
	if got := calls.Load(); got != 1 {
		t.Fatalf("relay received %d health probes, want one", got)
	}
}

func TestProbeReusesItsConnection(t *testing.T) {
	var opened atomic.Int32
	server := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(`{"ok":true,"status":"healthy"}`))
	}))
	server.Config.ConnState = func(_ net.Conn, state http.ConnState) {
		if state == http.StateNew {
			opened.Add(1)
		}
	}
	server.Start()
	t.Cleanup(server.Close)
	upstream := strings.TrimPrefix(server.URL, "http://")
	for range 3 {
		if err := probe(context.Background(), upstream); err != nil {
			t.Fatal(err)
		}
	}
	if got := opened.Load(); got != 1 {
		t.Fatalf("three probes opened %d connections, want 1", got)
	}
}

func TestProxyForwardsOnlyTheResolvedClientAddress(t *testing.T) {
	seen := make(chan http.Header, 1)
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		seen <- r.Header.Clone()
		w.WriteHeader(http.StatusNoContent)
	}))
	defer upstream.Close()
	proxy := newProxy(strings.TrimPrefix(upstream.URL, "http://"))

	forward := func(remote string, headers map[string]string) http.Header {
		t.Helper()
		req := httptest.NewRequest(http.MethodGet, "/collab", nil)
		req.RemoteAddr = remote
		for key, val := range headers {
			req.Header.Set(key, val)
		}
		rec := httptest.NewRecorder()
		proxy.ServeHTTP(rec, req)
		if rec.Code != http.StatusNoContent {
			t.Fatalf("proxy status = %d", rec.Code)
		}
		return <-seen
	}

	t.Setenv("APP_ENV", "production")
	t.Setenv("TRUST_PROXY_HEADERS", "true")
	t.Setenv("EDGE_PROXY_SECRET", "edge-secret")

	// The edge's resolved address is the key, and the secret stays with the API.
	got := forward("10.0.0.9:5555", map[string]string{
		"X-Forwarded-For":          "9.9.9.9, 203.0.113.7",
		"X-LinearBits-Edge-Secret": "edge-secret",
		"Cookie":                   "lp_session=secret",
	})
	if xff := got.Get("X-Forwarded-For"); xff != "203.0.113.7" {
		t.Fatalf("X-Forwarded-For = %q, want the edge-resolved 203.0.113.7", xff)
	}
	if got.Get("X-LinearBits-Edge-Secret") != "" || got.Get("Cookie") != "" {
		t.Fatal("the edge secret or the session cookie reached the relay child")
	}

	// Without the edge secret a visitor's own header names no one; the socket
	// peer is the platform ingress, which must not become a shared bucket.
	got = forward("10.0.0.9:5555", map[string]string{"X-Forwarded-For": "203.0.113.7"})
	if xff := got.Get("X-Forwarded-For"); xff != "" {
		t.Fatalf("X-Forwarded-For = %q, want none for an unverified header behind a private peer", xff)
	}

	// A public socket peer is keyed directly; a spoofed header does not replace it.
	got = forward("198.51.100.4:443", map[string]string{"X-Forwarded-For": "203.0.113.7"})
	if xff := got.Get("X-Forwarded-For"); xff != "198.51.100.4" {
		t.Fatalf("X-Forwarded-For = %q, want the socket peer 198.51.100.4", xff)
	}

	// IPv6 is keyed by its /64, as every other API limit is.
	got = forward("[2001:db8:1:2:aaaa:bbbb:cccc:dddd]:443", nil)
	if xff := got.Get("X-Forwarded-For"); xff != "2001:db8:1:2::" {
		t.Fatalf("X-Forwarded-For = %q, want the /64 2001:db8:1:2::", xff)
	}
}

func TestStartKeepsInitialChildAliveWhenParentContextIsCanceled(t *testing.T) {
	if _, err := exec.LookPath("node"); err != nil {
		t.Skip("node not on PATH")
	}
	dir := t.TempDir()
	script := `import http from "node:http";
const port = Number(process.env.HOCUSPOCUS_PORT || process.env.PORT);
const srv = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end('{"ok":true}');
});
srv.listen(port, "127.0.0.1");
process.on("SIGTERM", () => srv.close(() => process.exit(0)));
`
	if err := os.WriteFile(filepath.Join(dir, "server.mjs"), []byte(script), 0o600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("HOCUSPOCUS_SERVER_DIR", dir)

	ctx, cancel := context.WithCancel(context.Background())
	relay, err := Start(ctx, "8070", WithFatalHandler(func(err error) {
		t.Errorf("unexpected fatal handler: %v", err)
	}))
	if err != nil {
		t.Fatalf("Start failed: %v", err)
	}
	defer func() {
		stopCtx, stopCancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer stopCancel()
		_ = relay.Shutdown(stopCtx)
	}()

	// Simulate SIGTERM cancelling the parent context before HTTP drain finishes.
	cancel()
	time.Sleep(150 * time.Millisecond)

	relay.mu.Lock()
	first := relay.child
	relay.mu.Unlock()
	if first == nil || first.exited() {
		t.Fatal("initial child exited when parent ctx was canceled instead of waiting for Shutdown")
	}
	if err := probe(context.Background(), first.upstream); err != nil {
		t.Fatalf("initial child stopped serving healthz after parent ctx cancel: %v", err)
	}
}
