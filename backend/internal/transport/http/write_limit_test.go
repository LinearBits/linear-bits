package server

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
)

func newWriteBudgetHandler() http.Handler {
	return corsAPI([]string{"https://good.example"}, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}), 120, 30)
}

func serveAPI(h http.Handler, method, remote, session string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, "/api/progress/attempts", nil)
	req.RemoteAddr = remote
	req.Header.Set("Origin", "https://good.example")
	if method == http.MethodOptions {
		req.Header.Set("Access-Control-Request-Method", http.MethodPost)
	}
	if session != "" {
		req.AddCookie(&http.Cookie{Name: auth.SessionCookieName, Value: session})
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

// refusedAfterRefill sends past a bucket's burst until it is refused. The
// bucket refills while the test runs (slowly under -race), so it may serve what
// the elapsed time earned at perMinute, and no more.
func refusedAfterRefill(t *testing.T, start time.Time, perMinute int, send func(extra int) int) {
	t.Helper()
	for extra := 0; ; extra++ {
		switch code := send(extra); code {
		case http.StatusTooManyRequests:
			return
		case http.StatusOK:
		default:
			t.Fatalf("write %d past the burst returned %d", extra+1, code)
		}
		if refilled := int(time.Since(start).Seconds()*float64(perMinute)/60) + 1; extra+1 > refilled {
			t.Fatalf("%d writes served past the burst, more than the %d refilled", extra+1, refilled)
		}
	}
}

// A classroom behind one NAT shared a single 120/minute write bucket, so one
// busy learner's autosaves 429ed everyone else's. Each session now has its own
// write budget under a wider per-address ceiling.
func TestWritesAreBudgetedPerSessionUnderAnAddressCeiling(t *testing.T) {
	h := newWriteBudgetHandler()
	const nat = "198.51.100.20:4000"

	start := time.Now()
	for i := range 120 {
		if code := serveAPI(h, http.MethodPost, nat, "student-a").Code; code != http.StatusOK {
			t.Fatalf("write %d returned %d, want 200 within the session budget", i, code)
		}
	}
	refusedAfterRefill(t, start, 120, func(int) int { return serveAPI(h, http.MethodPost, nat, "student-a").Code })
	if code := serveAPI(h, http.MethodPost, nat, "student-b").Code; code != http.StatusOK {
		t.Fatalf("a classmate on the same address returned %d, want 200", code)
	}

	// Without a session the address is one client: the old per-IP budget.
	const anon = "198.51.100.21:4000"
	start = time.Now()
	for i := range 120 {
		if code := serveAPI(h, http.MethodPost, anon, "").Code; code != http.StatusOK {
			t.Fatalf("anonymous write %d returned %d, want 200", i, code)
		}
	}
	refusedAfterRefill(t, start, 120, func(int) int { return serveAPI(h, http.MethodPost, anon, "").Code })

	// Rotating cookie values cannot pass the per-address ceiling.
	const rotator = "198.51.100.22:4000"
	start = time.Now()
	for i := range 1200 {
		if code := serveAPI(h, http.MethodPost, rotator, fmt.Sprintf("forged-%d", i)).Code; code != http.StatusOK {
			t.Fatalf("rotated write %d returned %d, want 200 under the ceiling", i, code)
		}
	}
	refusedAfterRefill(t, start, 1200, func(extra int) int {
		return serveAPI(h, http.MethodPost, rotator, fmt.Sprintf("forged-next-%d", extra)).Code
	})
}

// Every cross-origin JSON write is preceded by a preflight. It spent the write
// budget and carried no Max-Age, so Chrome re-sent it every few seconds and a
// NAT ran out at half its real write rate.
func TestPreflightSpendsNoBudgetAndIsCacheable(t *testing.T) {
	h := newWriteBudgetHandler()
	const addr = "198.51.100.30:4000"

	for i := range 500 {
		rec := serveAPI(h, http.MethodOptions, addr, "")
		if rec.Code != http.StatusNoContent {
			t.Fatalf("preflight %d returned %d, want 204", i, rec.Code)
		}
		if got := rec.Header().Get("Access-Control-Max-Age"); got != corsPreflightMaxAge {
			t.Fatalf("preflight Max-Age = %q, want %q", got, corsPreflightMaxAge)
		}
		if rec.Header().Get("Access-Control-Allow-Headers") == "" {
			t.Fatal("preflight lost Access-Control-Allow-Headers")
		}
	}
	if code := serveAPI(h, http.MethodPost, addr, "").Code; code != http.StatusOK {
		t.Fatalf("write after preflights returned %d, want 200: preflights spent the budget", code)
	}

	// A preflight from an origin outside the allowlist is still refused.
	req := httptest.NewRequest(http.MethodOptions, "/api/progress/attempts", nil)
	req.RemoteAddr = addr
	req.Header.Set("Origin", "https://evil.example")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("foreign-origin preflight returned %d, want 403", rec.Code)
	}
}
