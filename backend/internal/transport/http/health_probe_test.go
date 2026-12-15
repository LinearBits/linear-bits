package server

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/realtime/hub"
)

func healthTestHandler() http.Handler {
	return Handler(hub.New(), nil, config.Config{WSRateLimit: 60, APIRateLimit: 120, TokenRateLimit: 30, NewRoomRateLimit: 20})
}

// /healthz used to tell anyone the live room count; /readyz already kept its
// detail for this machine and admins.
func TestHealthzShowsRoomCountOnlyToThisMachine(t *testing.T) {
	h := healthTestHandler()
	body := func(remote string, forwarded string) map[string]any {
		t.Helper()
		req := httptest.NewRequest(http.MethodGet, "/healthz", nil)
		req.RemoteAddr = remote
		if forwarded != "" {
			req.Header.Set("X-Forwarded-For", forwarded)
		}
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("healthz from %s = %d", remote, rec.Code)
		}
		var out map[string]any
		if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
			t.Fatal(err)
		}
		return out
	}
	if got := body("203.0.113.9:4000", ""); got["rooms"] != nil || got["ok"] != true {
		t.Fatalf("public healthz = %v, want ok without rooms", got)
	}
	if got := body("127.0.0.1:4000", "198.51.100.2"); got["rooms"] != nil {
		t.Fatalf("proxied healthz = %v, want no rooms", got)
	}
	if got := body("127.0.0.1:4000", ""); got["rooms"] == nil {
		t.Fatalf("loopback healthz = %v, want rooms", got)
	}
}

// Uptime monitors that probe with HEAD saw 405 and reported the API down.
func TestHealthProbesAcceptHEAD(t *testing.T) {
	t.Setenv("APP_ENV", "development")
	t.Setenv("GO_ENV", "")
	t.Setenv("ENVIRONMENT", "")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
	h := healthTestHandler()
	for _, path := range []string{"/healthz", "/readyz"} {
		req := httptest.NewRequest(http.MethodHead, path, nil)
		req.RemoteAddr = "203.0.113.10:4000"
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("HEAD %s = %d, want 200", path, rec.Code)
		}
	}
	req := httptest.NewRequest(http.MethodPost, "/healthz", nil)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("POST /healthz = %d, want 405", rec.Code)
	}
}

// One slow refresh used to hold the probe mutex across the ping and the
// lifecycle inspection, queueing every concurrent health check behind it.
func TestDBProbeServesLastVerdictWhileRefreshing(t *testing.T) {
	release := make(chan struct{})
	pings := 0
	probe := &dbProbe{
		ping: func(context.Context) error {
			pings++
			if pings > 1 {
				<-release
			}
			return nil
		},
		lifecycle: func(context.Context) (app.ReadinessLifecycle, error) {
			return app.ReadinessLifecycle{Current: true, BuildSHA: "abc"}, nil
		},
	}
	if state, err := probe.check(); err != nil || !state.Current {
		t.Fatalf("first probe = %+v, %v", state, err)
	}
	probe.mu.Lock()
	probe.at = time.Now().Add(-time.Hour)
	probe.mu.Unlock()

	slow := make(chan struct{})
	go func() {
		defer close(slow)
		_, _ = probe.check()
	}()
	deadline := time.Now().Add(2 * time.Second)
	for {
		probe.mu.Lock()
		refreshing := probe.refreshing
		probe.mu.Unlock()
		if refreshing {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("refresh never started")
		}
		time.Sleep(time.Millisecond)
	}

	done := make(chan struct{})
	go func() {
		defer close(done)
		if state, err := probe.check(); err != nil || state.BuildSHA != "abc" {
			t.Errorf("concurrent probe = %+v, %v; want the last verdict", state, err)
		}
	}()
	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("a concurrent probe waited on the in-flight refresh")
	}
	close(release)
	<-slow
}

func TestDBProbeCachesPingFailure(t *testing.T) {
	calls := 0
	probe := &dbProbe{
		ping: func(context.Context) error {
			calls++
			return errors.New("down")
		},
		lifecycle: func(context.Context) (app.ReadinessLifecycle, error) {
			t.Fatal("lifecycle ran after a failed ping")
			return app.ReadinessLifecycle{}, nil
		},
	}
	for range 3 {
		if _, err := probe.check(); err == nil {
			t.Fatal("failed ping reported ready")
		}
	}
	if calls != 1 {
		t.Fatalf("pings = %d, want 1 inside the probe interval", calls)
	}
}

func TestDBProbeAllowsLifecycleQueriesToOutlastConnectivityPing(t *testing.T) {
	probe := &dbProbe{
		ping: func(ctx context.Context) error {
			deadline, ok := ctx.Deadline()
			if !ok || time.Until(deadline) > 2*time.Second {
				t.Fatal("connectivity probe lost its short deadline")
			}
			return nil
		},
		lifecycle: func(ctx context.Context) (app.ReadinessLifecycle, error) {
			select {
			case <-time.After(2100 * time.Millisecond):
				return app.ReadinessLifecycle{Current: true}, nil
			case <-ctx.Done():
				return app.ReadinessLifecycle{}, ctx.Err()
			}
		},
	}
	if state, err := probe.check(); err != nil || !state.Current {
		t.Fatalf("healthy multi-query lifecycle reported unavailable: %+v, %v", state, err)
	}
}

// Every healthy probe wrote an Info request line, burying real traffic.
func TestRequestLoggerSkipsHealthyProbes(t *testing.T) {
	var logs bytes.Buffer
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewJSONHandler(&logs, nil)))
	t.Cleanup(func() { slog.SetDefault(previous) })

	status := http.StatusOK
	handler := requestLogger(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(status)
	}))
	serve := func(path string) string {
		logs.Reset()
		handler.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, path, nil))
		return logs.String()
	}
	for _, path := range []string{"/healthz", "/readyz"} {
		if out := serve(path); out != "" {
			t.Fatalf("healthy %s logged: %s", path, out)
		}
	}
	if out := serve("/api/profiles/me"); !strings.Contains(out, `"status":200`) {
		t.Fatalf("API request not logged: %s", out)
	}
	status = http.StatusServiceUnavailable
	if out := serve("/readyz"); !strings.Contains(out, `"status":503`) {
		t.Fatalf("failing probe not logged: %s", out)
	}
}

// The 270 s lesson upload outlived the shutdown drain; every route budget
// must fit inside it.
func TestEveryRouteBudgetFitsTheShutdownDrain(t *testing.T) {
	const shutdownDrain = ShutdownDrainTimeout
	var got time.Duration
	handler := aiRouteTimeout(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
		deadline, _ := r.Context().Deadline()
		got = time.Until(deadline)
	}))
	for _, test := range []struct{ method, path string }{
		{http.MethodPost, "/api/learning/ai/coach"},
		{http.MethodPost, "/api/progress/attempts"},
		{http.MethodPost, "/api/profiles/me/integrations/storage/s3/test"},
		{http.MethodPost, "/api/learning/guest-import"},
		{http.MethodPost, "/api/admin/memory-scene-images"},
		{http.MethodPost, "/api/admin/lesson-media"},
		{http.MethodPost, "/api/voice/jobs"},
		{http.MethodPost, "/api/billing/webhook"},
		{http.MethodGet, "/api/profiles/me/export"},
		{http.MethodPost, "/api/auth/resend-activation"},
		{http.MethodPut, "/api/profiles/me/integrations/ai/openai"},
		{http.MethodGet, "/api/auth/google/callback"},
		{http.MethodPost, "/api/auth/otp/start"},
		{http.MethodGet, "/api/admin/books/problem-memory-rooms.pdf"},
	} {
		handler.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(test.method, test.path, nil))
		if got >= shutdownDrain {
			t.Errorf("%s %s deadline=%s, outlives the %s drain", test.method, test.path, got.Round(time.Second), shutdownDrain)
		}
	}
}

// OTP start/verify call Twilio on a 12 s client; the 10 s default cancelled
// a challenge whose SMS had already been sent.
func TestOTPRoutesOutlastTheTwilioClient(t *testing.T) {
	const twilioClientTimeout = 12 * time.Second
	var got time.Duration
	handler := aiRouteTimeout(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
		deadline, _ := r.Context().Deadline()
		got = time.Until(deadline)
	}))
	for _, test := range []struct {
		method, path string
		want         bool
	}{
		{http.MethodPost, "/api/auth/otp/start", true},
		{http.MethodPost, "/api/auth/otp/verify", true},
		{http.MethodGet, "/api/auth/otp/start", false},
	} {
		handler.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(test.method, test.path, nil))
		if outlasts := got > twilioClientTimeout; outlasts != test.want {
			t.Errorf("%s %s deadline=%s outlasts Twilio=%v want %v", test.method, test.path, got.Round(time.Second), outlasts, test.want)
		}
	}
}

func TestAPICORSHeadersMatchWhatHandlersUse(t *testing.T) {
	preflight := httptest.NewRequest(http.MethodOptions, "/api/profiles/me", nil)
	preflight.Header.Set("Origin", "https://a.example")
	rec := httptest.NewRecorder()
	corsAPI([]string{"https://a.example"}, http.NotFoundHandler(), 120, 30).ServeHTTP(rec, preflight)
	allowed := strings.ToLower(rec.Header().Get("Access-Control-Allow-Headers"))
	if !strings.Contains(allowed, "if-match") {
		t.Errorf("preflight must allow the authoring revision header: %s", allowed)
	}
	for _, stale := range []string{"x-session-token", "stripe-signature", "svix-"} {
		if strings.Contains(allowed, stale) {
			t.Errorf("preflight still allows %q: %s", stale, allowed)
		}
	}

	get := httptest.NewRequest(http.MethodGet, "/api/profiles/me", nil)
	get.Header.Set("Origin", "https://a.example")
	rec = httptest.NewRecorder()
	corsAPI([]string{"https://a.example"}, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	}), 120, 30).ServeHTTP(rec, get)
	exposed := strings.ToLower(rec.Header().Get("Access-Control-Expose-Headers"))
	for _, header := range []string{"x-total-count", "retry-after", "x-request-id"} {
		if !strings.Contains(exposed, header) {
			t.Errorf("Access-Control-Expose-Headers = %q, missing %s", exposed, header)
		}
	}
}
