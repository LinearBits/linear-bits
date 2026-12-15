package observability

import (
	"bufio"
	"context"
	"net"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestDisabledWithoutDSN(t *testing.T) {
	t.Setenv("SENTRY_DSN", "")
	if Init() {
		t.Fatal("Init reported enabled with no SENTRY_DSN")
	}
	if Enabled() {
		t.Fatal("Enabled reported true with no SENTRY_DSN")
	}
	// Must not panic even though no client exists.
	CaptureError(&responseError{status: 500, method: "GET", path: "/api/x"}, nil)
	CapturePanic("boom", nil)
	Flush(0)
}

func TestRequestRouteNeverReturnsConcreteCapabilityPath(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/api/interview/guest/private-token", nil)
	if got := RequestRoute(req); got != "unmatched" {
		t.Fatalf("route before dispatch = %q, want unmatched", got)
	}
	req.Pattern = "GET /api/interview/guest/{token}"
	if got := RequestRoute(req); got != req.Pattern {
		t.Fatalf("route after dispatch = %q, want %q", got, req.Pattern)
	}
}

func TestMiddlewareIsTransparentWhenDisabled(t *testing.T) {
	handler := Middleware(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusTeapot)
		_, _ = w.Write([]byte("hi"))
	}))

	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/x", nil))

	if rec.Code != http.StatusTeapot {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusTeapot)
	}
	if rec.Body.String() != "hi" {
		t.Fatalf("body = %q, want %q", rec.Body.String(), "hi")
	}
}

func TestMiddlewareIgnoresCanceledClientFailure(t *testing.T) {
	calls := enableWithSink(t)
	ctx, cancel := context.WithCancel(context.Background())
	handler := Middleware(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		cancel()
		w.WriteHeader(http.StatusInternalServerError)
	}))
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/problems/x", nil).WithContext(ctx))
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500", rec.Code)
	}
	if len(*calls) != 0 {
		t.Fatalf("canceled request captured as failure: %+v", *calls)
	}
}

func TestMiddlewareReportsLiveServerFailure(t *testing.T) {
	calls := enableWithSink(t)
	handler := Middleware(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusInternalServerError)
	}))
	handler.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/api/x", nil))
	if len(*calls) != 1 || (*calls)[0].Kind != "exception" {
		t.Fatalf("live 500 captures = %+v, want one exception", *calls)
	}
}

// hijackableRecorder stands in for the real connection so the test can prove
// the wrapper does not swallow Hijack — a ResponseWriter that does breaks the
// WebSocket upgrade on /ws, which passes through this global middleware.
type hijackableRecorder struct {
	*httptest.ResponseRecorder
	hijacked bool
}

func (h *hijackableRecorder) Hijack() (net.Conn, *bufio.ReadWriter, error) {
	h.hijacked = true
	return nil, nil, nil
}

func TestStatusRecorderForwardsHijack(t *testing.T) {
	rec := &hijackableRecorder{ResponseRecorder: httptest.NewRecorder()}
	wrapped := &statusRecorder{ResponseWriter: rec}

	hijacker, ok := any(wrapped.Unwrap()).(http.Hijacker)
	if !ok {
		t.Fatal("Unwrap did not expose the underlying Hijacker")
	}
	if _, _, err := hijacker.Hijack(); err != nil {
		t.Fatalf("Hijack: %v", err)
	}
	if !rec.hijacked {
		t.Fatal("Hijack did not reach the underlying ResponseWriter")
	}
}

func TestMiddlewareSkipsWebSocketUpgrades(t *testing.T) {
	calls := enableWithSink(t)
	var got http.ResponseWriter
	handler := Middleware(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		got = w
		w.WriteHeader(http.StatusInternalServerError)
	}))

	for _, wsPath := range []string{
		"/ws?room=ABC123",
		"/api/v1/ws",
		"/collab",
		"/collab/room-1",
		"/api/v1/public/interview-canvas/tok123/ws",
	} {
		got = nil
		req := httptest.NewRequest(http.MethodGet, wsPath, nil)
		req.Header.Set("Upgrade", "websocket")
		handler.ServeHTTP(httptest.NewRecorder(), req)
		if _, wrapped := got.(*statusRecorder); wrapped {
			t.Fatalf("%s: upgrade request was wrapped; the hijack path must stay untouched", wsPath)
		}
	}
	if len(*calls) != 0 {
		t.Fatalf("legitimate WS paths captured %d errors, want 0", len(*calls))
	}

	// Spoofed Upgrade header on non-WS paths or non-GET methods must NOT bypass
	// status recording or 5xx reporting.
	for _, tc := range []struct {
		method string
		path   string
	}{
		{http.MethodGet, "/api/x"},
		{http.MethodPost, "/api/ai/chat"},
		{http.MethodGet, "/api/v1/orders"},
		{http.MethodPost, "/ws"},
		{http.MethodGet, "/api/v1/public/interview-canvas/a/b/ws"},
	} {
		got = nil
		req := httptest.NewRequest(tc.method, tc.path, nil)
		req.Header.Set("Upgrade", "websocket")
		req.Header.Set("Connection", "Upgrade")
		handler.ServeHTTP(httptest.NewRecorder(), req)
		if _, wrapped := got.(*statusRecorder); !wrapped {
			t.Fatalf("%s %s: spoofed Upgrade header bypassed statusRecorder", tc.method, tc.path)
		}
	}
	if len(*calls) != 5 {
		t.Fatalf("spoofed Upgrade 5xx captures = %d, want 5", len(*calls))
	}
}

// The 5xx middleware builds its event title from RequestRoute, which returns a
// ServeMux pattern ("PUT /api/typealong-progress") that already names the
// method. Titles must not repeat it ("Internal Server Error: PUT PUT /api/…").
func TestResponseErrorTitleDoesNotRepeatTheMethod(t *testing.T) {
	pattern := &responseError{
		status: http.StatusInternalServerError,
		method: http.MethodPut,
		path:   "PUT /api/typealong-progress",
	}
	if got, want := pattern.Error(), "Internal Server Error: PUT /api/typealong-progress"; got != want {
		t.Fatalf("Error() = %q, want %q", got, want)
	}

	// A bare path (r.URL.Path fallback / "unmatched") still gets the method.
	bare := &responseError{status: http.StatusBadGateway, method: http.MethodGet, path: "unmatched"}
	if got, want := bare.Error(), "Bad Gateway: GET unmatched"; got != want {
		t.Fatalf("Error() = %q, want %q", got, want)
	}
}

// Railway's development service left SENTRY_ENVIRONMENT unset, so its events
// landed as production. Railway names every environment.
func TestSentryEnvironmentFallsBackToTheDeployName(t *testing.T) {
	t.Setenv("SENTRY_ENVIRONMENT", "")
	t.Setenv("RAILWAY_ENVIRONMENT_NAME", "development")
	t.Setenv("APP_ENV", "production")
	if got := sentryEnvironment(); got != "development" {
		t.Fatalf("environment = %q, want the Railway environment", got)
	}
	t.Setenv("SENTRY_ENVIRONMENT", "staging")
	if got := sentryEnvironment(); got != "staging" {
		t.Fatalf("environment = %q, want SENTRY_ENVIRONMENT first", got)
	}
	t.Setenv("SENTRY_ENVIRONMENT", "")
	t.Setenv("RAILWAY_ENVIRONMENT_NAME", "")
	if got := sentryEnvironment(); got != "production" {
		t.Fatalf("environment = %q, want APP_ENV last", got)
	}
}
