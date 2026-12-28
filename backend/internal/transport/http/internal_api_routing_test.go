package server

import (
	"bytes"
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/realtime/hub"
	"github.com/LinearBits/linear-bits/shared/logging"
	"github.com/LinearBits/linear-bits/shared/serviceauth"
)

// Integration test — skipped unless DATABASE_URL is set.
// Exercises the full server.Handler middleware chain to prove /api/internal/v1/*
// bypasses browser Origin/CSRF checks and preserves upstream X-Request-ID.
func TestInternalAPIBypassesBrowserOriginAndPreservesRequestID(t *testing.T) {
	url := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if url == "" {
		t.Skip("DATABASE_URL not set")
	}
	const secret = "integration-internal-jwt-secret-0123456789"
	t.Setenv("DATABASE_URL", url)
	t.Setenv("RUN_MIGRATIONS", "true")
	t.Setenv("ALLOWED_ORIGINS", "https://app.example.com")
	t.Setenv("INTERNAL_SERVICE_JWT_SECRET", secret)

	cfg := config.Load()
	cfg.WSRateLimit = 60
	cfg.APIRateLimit = 120
	cfg.TokenRateLimit = 30
	cfg.NewRoomRateLimit = 20
	svc, err := app.Open(context.Background(), cfg)
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	if svc == nil || !svc.Enabled() {
		t.Fatal("expected enabled service")
	}
	defer svc.Close()

	ts := httptest.NewServer(Handler(hub.New(), svc, cfg))
	defer ts.Close()

	signer, err := serviceauth.NewSigner(secret, "linear-jobs", time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	tok, err := signer.Sign(serviceauth.IdentityClaims{Audience: "linear-core", Scope: logging.ScopeJobs})
	if err != nil {
		t.Fatal(err)
	}
	req, err := http.NewRequestWithContext(t.Context(), http.MethodPost, ts.URL+"/api/internal/v1/auth/resolve-session", bytes.NewBufferString(`{"cookie":""}`))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set(serviceauth.AuthorizationHeader, serviceauth.BearerPrefix+tok)
	req.Header.Set(serviceauth.ScopeHeader, logging.ScopeJobs)
	req.Header.Set(logging.RequestIDHeader, "upstream-req-42")
	// Deliberately omit browser Origin header.

	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()

	if res.StatusCode == http.StatusForbidden {
		t.Fatalf("internal API POST without Origin returned 403; likely hit browser CORS/CSRF middleware")
	}
	if res.StatusCode != http.StatusUnauthorized {
		t.Fatalf("empty cookie resolve-session status = %d, want 401", res.StatusCode)
	}
	if got := res.Header.Get(logging.RequestIDHeader); got != "upstream-req-42" {
		t.Fatalf("X-Request-ID = %q, want upstream-req-42", got)
	}

	// Unauthenticated caller must NOT be able to spoof X-Request-ID on Core logs/responses.
	unauthReq, err := http.NewRequestWithContext(t.Context(), http.MethodPost, ts.URL+"/api/internal/v1/auth/resolve-session", bytes.NewBufferString(`{"cookie":""}`))
	if err != nil {
		t.Fatal(err)
	}
	unauthReq.Header.Set("Content-Type", "application/json")
	unauthReq.Header.Set(logging.RequestIDHeader, "spoofed-unauth-id")
	unauthRes, err := http.DefaultClient.Do(unauthReq)
	if err != nil {
		t.Fatal(err)
	}
	defer unauthRes.Body.Close()
	if unauthRes.StatusCode != http.StatusUnauthorized {
		t.Fatalf("unauthenticated status = %d, want 401", unauthRes.StatusCode)
	}
	if got := unauthRes.Header.Get(logging.RequestIDHeader); got == "spoofed-unauth-id" || got == "" {
		t.Fatalf("unauthenticated caller spoofed X-Request-ID: %q", got)
	}

	// Mint a real SCS guest session cookie and verify resolve-session loads it via SessionContextMiddleware!
	guestReq, err := http.NewRequestWithContext(t.Context(), http.MethodPost, ts.URL+"/api/auth/guest", nil)
	if err != nil {
		t.Fatal(err)
	}
	guestReq.Header.Set("Origin", "https://app.example.com")
	guestRes, err := http.DefaultClient.Do(guestReq)
	if err != nil {
		t.Fatal(err)
	}
	defer guestRes.Body.Close()
	if guestRes.StatusCode != http.StatusOK {
		t.Fatalf("guest mint status = %d, want 200", guestRes.StatusCode)
	}
	var cookieHeader string
	for _, c := range guestRes.Cookies() {
		if cookieHeader != "" {
			cookieHeader += "; "
		}
		cookieHeader += c.Name + "=" + c.Value
	}
	if cookieHeader == "" {
		t.Fatal("expected Set-Cookie from /api/auth/guest")
	}
	realReq, err := http.NewRequestWithContext(t.Context(), http.MethodPost, ts.URL+"/api/internal/v1/auth/resolve-session", bytes.NewBufferString(`{"cookie":"`+cookieHeader+`"}`))
	if err != nil {
		t.Fatal(err)
	}
	realReq.Header.Set("Content-Type", "application/json")
	realReq.Header.Set(serviceauth.AuthorizationHeader, serviceauth.BearerPrefix+tok)
	realReq.Header.Set(serviceauth.ScopeHeader, logging.ScopeJobs)
	realReq.Header.Set(logging.RequestIDHeader, "real-session-req-7")
	realRes, err := http.DefaultClient.Do(realReq)
	if err != nil {
		t.Fatal(err)
	}
	defer realRes.Body.Close()
	if realRes.StatusCode != http.StatusOK {
		t.Fatalf("real SCS cookie resolve-session status = %d, want 200", realRes.StatusCode)
	}
	if got := realRes.Header.Get(logging.RequestIDHeader); got != "real-session-req-7" {
		t.Fatalf("real session X-Request-ID = %q, want real-session-req-7", got)
	}
}
