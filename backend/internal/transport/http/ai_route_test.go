package server

import (
	"context"
	"net/http"
	"net/http/httptest"
	"runtime"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

func TestIsAIRouteIncludesLearnMLPaths(t *testing.T) {
	paths := []string{
		"/api/learning/ai",
		"/api/learning/echoes",
		"/api/learning/mastery",
		"/api/learning/similar",
		"/api/learning/misconceptions",
		"/api/learning/recommendations",
		"/api/learning/fsrs-params",
		"/api/learning/ml/insights/retention",
		"/api/learning/ml/tools/approach",
		"/api/learning/ml/staff/anomalies",
		"/api/admin/youtube/ai/generate",
		"/api/studio/youtube/ai/generate",
	}
	for _, path := range paths {
		req, _ := http.NewRequest(http.MethodGet, path, nil)
		if !isAIRoute(req) {
			t.Fatalf("expected %s to use AI route timeout", path)
		}
	}
	req, _ := http.NewRequest(http.MethodGet, "/api/progress", nil)
	if isAIRoute(req) {
		t.Fatal("/api/progress should stay on default timeout")
	}
}

func TestIsProgressAttemptsRoute(t *testing.T) {
	req, _ := http.NewRequest(http.MethodPost, "/api/progress/attempts", nil)
	if !isProgressAttemptsRoute(req) {
		t.Fatal("/api/progress/attempts should use extended attempts timeout")
	}
	req, _ = http.NewRequest(http.MethodPost, "/api/progress", nil)
	if isProgressAttemptsRoute(req) {
		t.Fatal("/api/progress should not use extended attempts timeout")
	}
}

func TestIsBillingWebhookRouteUsesExtendedTimeout(t *testing.T) {
	req, _ := http.NewRequest(http.MethodPost, "/api/billing/webhook", nil)
	if !isBillingWebhookRoute(req) {
		t.Fatal("/api/billing/webhook should use the webhook route timeout")
	}
	if webhookRouteTimeout < 2*7*time.Second+8*time.Second {
		t.Fatalf("webhookRouteTimeout=%s, want room for two 7s Stripe calls plus unwind", webhookRouteTimeout)
	}
	req, _ = http.NewRequest(http.MethodGet, "/api/billing/webhook", nil)
	if isBillingWebhookRoute(req) {
		t.Fatal("GET /api/billing/webhook should stay on the default timeout")
	}
}

// The route deadline starts before the body is read, so a large upload on the
// 10 s default failed with 503 once the bytes finally arrived.
func TestLargeUploadsUseTheUploadTimeout(t *testing.T) {
	var got time.Duration
	handler := aiRouteTimeout(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
		deadline, _ := r.Context().Deadline()
		got = time.Until(deadline)
	}))
	for _, test := range []struct {
		method, path string
		want         time.Duration
	}{
		{http.MethodPost, "/api/voice/profiles", uploadRouteTimeout},
		{http.MethodPost, "/api/voice/jobs", uploadRouteTimeout},
		{http.MethodPost, "/api/feedback", uploadRouteTimeout},
		{http.MethodPost, "/api/admin/lesson-media", lessonMediaUploadRouteTimeout},
		{http.MethodGet, "/api/admin/lesson-media", defaultAPITimeout},
		{http.MethodGet, "/api/voice/profiles", defaultAPITimeout},
		{http.MethodPost, "/api/voice/profiles/abc", defaultAPITimeout},
		{http.MethodGet, "/api/feedback/mine", defaultAPITimeout},
	} {
		handler.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(test.method, test.path, nil))
		if got > test.want || got < test.want-time.Second {
			t.Errorf("%s %s deadline=%s want %s", test.method, test.path, got, test.want)
		}
	}
	if uploadRouteTimeout <= defaultAPITimeout || uploadRouteTimeout >= ShutdownDrainTimeout {
		t.Fatalf("uploadRouteTimeout=%s must exceed the default and stay inside the shutdown drain", uploadRouteTimeout)
	}
}

// Export and erasure wait on the Jobs service for up to 15 s / 20 s, and the
// admin Jobs proxy for up to 30 s; the 10 s default cut each off first.
func TestCrossServiceRoutesOutliveTheirUpstreamBudgets(t *testing.T) {
	var got time.Duration
	handler := aiRouteTimeout(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
		deadline, _ := r.Context().Deadline()
		got = time.Until(deadline)
	}))
	for _, test := range []struct {
		method, path string
		want         time.Duration
	}{
		{http.MethodGet, "/api/profiles/me/export", accountDataRouteTimeout},
		{http.MethodPost, "/api/profiles/me/delete", accountDataRouteTimeout},
		{http.MethodPost, "/api/admin/users/11111111-1111-4111-8111-111111111111/anonymize", accountDataRouteTimeout},
		{http.MethodGet, "/api/profiles/me", defaultAPITimeout},
		{http.MethodPost, "/api/admin/users/11111111-1111-4111-8111-111111111111/suspend", defaultAPITimeout},
		{http.MethodPut, "/api/profiles/me/integrations/ai/anthropic", aiKeyRouteTimeout},
		{http.MethodPatch, "/api/profiles/me/integrations/ai/openai", aiKeyRouteTimeout},
		{http.MethodGet, "/api/profiles/me/integrations", defaultAPITimeout},
		{http.MethodDelete, "/api/profiles/me/integrations/ai/openai", defaultAPITimeout},
		{http.MethodGet, "/api/auth/google/callback", oauthCallbackRouteTimeout},
		{http.MethodGet, "/api/auth/github/callback", oauthCallbackRouteTimeout},
		{http.MethodGet, "/api/auth/google/start", defaultAPITimeout},
	} {
		handler.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(test.method, test.path, nil))
		if got > test.want || got < test.want-time.Second {
			t.Errorf("%s %s deadline=%s want %s", test.method, test.path, got, test.want)
		}
	}
	if accountDataRouteTimeout < 2*7*time.Second+20*time.Second || accountDataRouteTimeout >= ShutdownDrainTimeout {
		t.Fatalf("accountDataRouteTimeout=%s must cover Stripe plus the 20s Jobs erase and stay inside the shutdown drain", accountDataRouteTimeout)
	}
	if aiKeyRouteTimeout <= 20*time.Second {
		t.Fatalf("aiKeyRouteTimeout=%s must exceed the 20s key validation budget", aiKeyRouteTimeout)
	}
	if oauthCallbackRouteTimeout <= 2*12*time.Second {
		t.Fatalf("oauthCallbackRouteTimeout=%s must cover sequential 12s provider calls", oauthCallbackRouteTimeout)
	}
}

func TestRouteDeadlineReturnsJSON503WithoutResponseBuffer(t *testing.T) {
	handler := routeDeadline(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		<-r.Context().Done()
		_, _ = w.Write([]byte("late response"))
	}), func(*http.Request) time.Duration { return time.Millisecond })

	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/test", nil))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusServiceUnavailable)
	}
	if got := rec.Header().Get("Content-Type"); got != "application/json; charset=utf-8" {
		t.Fatalf("Content-Type = %q", got)
	}
	if got := rec.Body.String(); got != httputil.TimeoutErrBody {
		t.Fatalf("body = %q, want %q", got, httputil.TimeoutErrBody)
	}
}

func TestRouteDeadlineStreamsBeforeHandlerReturns(t *testing.T) {
	wrote := make(chan struct{})
	release := make(chan struct{})
	handler := routeDeadline(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte("first"))
		close(wrote)
		<-release
		_, _ = w.Write([]byte("second"))
	}), func(*http.Request) time.Duration { return time.Second })

	rec := httptest.NewRecorder()
	done := make(chan struct{})
	go func() {
		handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/test", nil))
		close(done)
	}()
	<-wrote
	if got := rec.Body.String(); got != "first" {
		t.Fatalf("body before handler return = %q; response was buffered", got)
	}
	close(release)
	<-done
	if got := rec.Body.String(); got != "firstsecond" {
		t.Fatalf("final body = %q", got)
	}
}

func TestDeadlineKeepsAdmissionUntilHandlerReturns(t *testing.T) {
	entered := make(chan struct{})
	release := make(chan struct{})
	inner := routeDeadline(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		close(entered)
		<-release
	}), func(*http.Request) time.Duration { return time.Millisecond })
	handler := admissionLimit(inner, 1)

	first := httptest.NewRecorder()
	done := make(chan struct{})
	go func() {
		handler.ServeHTTP(first, httptest.NewRequest(http.MethodGet, "/api/test", nil))
		close(done)
	}()
	<-entered
	ctx, cancel := context.WithTimeout(t.Context(), time.Second)
	defer cancel()
	select {
	case <-time.After(5 * time.Millisecond):
	case <-ctx.Done():
		t.Fatal(ctx.Err())
	}

	second := httptest.NewRecorder()
	handler.ServeHTTP(second, httptest.NewRequest(http.MethodGet, "/api/test", nil))
	if second.Code != http.StatusServiceUnavailable || !strings.Contains(second.Body.String(), "server busy") {
		t.Fatalf("second response = %d %q", second.Code, second.Body.String())
	}
	close(release)
	<-done
	if first.Code != http.StatusServiceUnavailable || first.Body.String() != httputil.TimeoutErrBody {
		t.Fatalf("first response = %d %q", first.Code, first.Body.String())
	}
}

type discardResponseWriter struct {
	header http.Header
}

func (w *discardResponseWriter) Header() http.Header             { return w.header }
func (*discardResponseWriter) WriteHeader(int)                   {}
func (*discardResponseWriter) Write(payload []byte) (int, error) { return len(payload), nil }

func TestRouteDeadlineDoesNotAllocateResponseSizedBuffer(t *testing.T) {
	smallPayload := make([]byte, 1)
	largePayload := make([]byte, 8<<20)
	measure := func(payload []byte) uint64 {
		handler := routeDeadline(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			_, _ = w.Write(payload)
		}), func(*http.Request) time.Duration { return time.Second })
		writer := &discardResponseWriter{header: make(http.Header)}
		request := httptest.NewRequest(http.MethodGet, "/api/test", nil)
		runtime.GC()
		var before, after runtime.MemStats
		runtime.ReadMemStats(&before)
		handler.ServeHTTP(writer, request)
		runtime.ReadMemStats(&after)
		return after.TotalAlloc - before.TotalAlloc
	}

	smallAlloc := measure(smallPayload)
	largeAlloc := measure(largePayload)
	if largeAlloc > smallAlloc+(1<<20) {
		t.Fatalf("8 MiB response allocated %d bytes versus %d for a tiny response", largeAlloc, smallAlloc)
	}
}
