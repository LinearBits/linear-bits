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
}
