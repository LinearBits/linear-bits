package server

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/realtime/hub"
)

// /healthz and /readyz were unlimited. Each public address now has a probe
// budget; a caller on this machine never spends one.
func TestHealthProbesAreBudgetedPerAddress(t *testing.T) {
	h := Handler(hub.New(), nil, config.Config{WSRateLimit: 60, APIRateLimit: 120, TokenRateLimit: 30, NewRoomRateLimit: 20})
	probe := func(path, remote string) int {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		req.RemoteAddr = remote
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		return rec.Code
	}

	const flood = "203.0.113.40:5000"
	for i := range healthProbesPerMinute {
		path := "/healthz"
		if i%2 == 1 {
			path = "/readyz"
		}
		if code := probe(path, flood); code == http.StatusTooManyRequests {
			t.Fatalf("probe %d was limited inside the budget", i)
		}
	}
	for _, path := range []string{"/healthz", "/readyz"} {
		if code := probe(path, flood); code != http.StatusTooManyRequests {
			t.Fatalf("%s past the budget returned %d, want 429", path, code)
		}
	}
	if code := probe("/readyz", "203.0.113.41:5000"); code == http.StatusTooManyRequests {
		t.Fatal("another address shared the flood's probe budget")
	}
	for i := range healthProbesPerMinute + 10 {
		if code := probe("/readyz", "127.0.0.1:6000"); code == http.StatusTooManyRequests {
			t.Fatalf("loopback probe %d was rate limited", i)
		}
	}
}

// Any cookie on /readyz made it resolve a session and a profile to decide
// whether to show the admin detail, so random cookies were an unlimited source
// of database reads. Lookups are now capped per address.
func TestReadyzSessionLookupsAreBudgetedPerAddress(t *testing.T) {
	t.Setenv("APP_ENV", "development")
	t.Setenv("GO_ENV", "")
	t.Setenv("ENVIRONMENT", "")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
	lookups := 0
	original := readinessAdmin
	readinessAdmin = func(*http.Request, *app.Service) bool {
		lookups++
		return false
	}
	t.Cleanup(func() { readinessAdmin = original })

	handler := readinessHandler(nil, nil)
	get := func(remote, cookie string) {
		req := httptest.NewRequest(http.MethodGet, "/readyz", nil)
		req.RemoteAddr = remote
		if cookie != "" {
			req.AddCookie(&http.Cookie{Name: auth.SessionCookieName, Value: cookie})
		}
		rec := httptest.NewRecorder()
		handler(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("readyz status %d, want 200: the status code must stay readable", rec.Code)
		}
	}

	get("203.0.113.50:5000", "")
	if lookups != 0 {
		t.Fatalf("a probe without a cookie cost %d session lookups", lookups)
	}
	for i := range readinessDetailLookupsPerMinute * 3 {
		get("203.0.113.50:5000", fmt.Sprintf("random-%d", i))
	}
	if lookups != readinessDetailLookupsPerMinute {
		t.Fatalf("random cookies cost %d session lookups, want at most %d", lookups, readinessDetailLookupsPerMinute)
	}
	get("203.0.113.51:5000", "operator")
	if lookups != readinessDetailLookupsPerMinute+1 {
		t.Fatal("another address shared the flood's lookup budget")
	}
}
