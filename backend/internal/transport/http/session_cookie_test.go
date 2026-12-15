package server

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/platform/config"

	"github.com/LinearBits/linear-bits/realtime/hub"
)

// Integration test — skipped unless DATABASE_URL is set.
func TestGuestSessionCookieSameSiteProd(t *testing.T) {
	url := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if url == "" {
		t.Skip("DATABASE_URL not set")
	}
	t.Setenv("DATABASE_URL", url)
	t.Setenv("RUN_MIGRATIONS", "true")
	t.Setenv("ALLOWED_ORIGINS", "https://app.example.com")
	t.Setenv("COOKIE_CROSS_SITE", "")

	cfg := config.Load()
	cfg.WSRateLimit = 60
	cfg.APIRateLimit = 120
	cfg.TokenRateLimit = 30
	cfg.NewRoomRateLimit = 20
	ctx := context.Background()
	svc, err := app.Open(ctx, cfg)
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	if svc == nil || !svc.Enabled() {
		t.Fatal("expected enabled arcade service")
	}
	defer svc.Close()

	ts := httptest.NewServer(Handler(hub.New(), svc, cfg))
	defer ts.Close()

	req, err := http.NewRequest(http.MethodPost, ts.URL+"/api/auth/guest", nil)
	if err != nil {
		t.Fatalf("new request: %v", err)
	}
	req.Header.Set("Origin", "https://app.example.com")

	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("guest: %v", err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("guest status: %d", res.StatusCode)
	}

	setCookie := res.Header.Get("Set-Cookie")
	if !strings.Contains(setCookie, "linear_pad_session=") {
		t.Fatalf("Set-Cookie missing session name: %q", setCookie)
	}
	if !strings.Contains(setCookie, "SameSite=Lax") {
		t.Fatalf("Set-Cookie missing SameSite=Lax: %q", setCookie)
	}
	if !strings.Contains(setCookie, "Secure") {
		t.Fatalf("Set-Cookie missing Secure: %q", setCookie)
	}
	if strings.Contains(setCookie, "Partitioned") {
		t.Fatalf("Set-Cookie unexpectedly Partitioned: %q", setCookie)
	}
}

// Integration test — skipped unless DATABASE_URL is set.
func TestGuestSessionCookieCrossSite(t *testing.T) {
	url := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if url == "" {
		t.Skip("DATABASE_URL not set")
	}
	t.Setenv("DATABASE_URL", url)
	t.Setenv("RUN_MIGRATIONS", "true")
	t.Setenv("ALLOWED_ORIGINS", "https://app.example.com")
	t.Setenv("COOKIE_CROSS_SITE", "true")

	cfg := config.Load()
	cfg.WSRateLimit = 60
	cfg.APIRateLimit = 120
	cfg.TokenRateLimit = 30
	cfg.NewRoomRateLimit = 20
	ctx := context.Background()
	svc, err := app.Open(ctx, cfg)
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	if svc == nil || !svc.Enabled() {
		t.Fatal("expected enabled arcade service")
	}
	defer svc.Close()

	ts := httptest.NewServer(Handler(hub.New(), svc, cfg))
	defer ts.Close()

	req, err := http.NewRequest(http.MethodPost, ts.URL+"/api/auth/guest", nil)
	if err != nil {
		t.Fatalf("new request: %v", err)
	}
	req.Header.Set("Origin", "https://app.example.com")

	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("guest: %v", err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("guest status: %d", res.StatusCode)
	}

	setCookie := res.Header.Get("Set-Cookie")
	if !strings.Contains(setCookie, "linear_pad_session=") {
		t.Fatalf("Set-Cookie missing session name: %q", setCookie)
	}
	if !strings.Contains(setCookie, "SameSite=None") {
		t.Fatalf("Set-Cookie missing SameSite=None: %q", setCookie)
	}
	if !strings.Contains(setCookie, "Secure") {
		t.Fatalf("Set-Cookie missing Secure: %q", setCookie)
	}
	if !strings.Contains(setCookie, "Partitioned") {
		t.Fatalf("Set-Cookie missing Partitioned: %q", setCookie)
	}
}
