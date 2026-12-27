package server

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
)

func TestIPRateLimiterAllow(t *testing.T) {
	l := newIPRateLimiter(3, time.Minute)
	for i := 0; i < 3; i++ {
		if !l.allow("1.2.3.4") {
			t.Fatalf("request %d should be allowed within the limit of 3", i)
		}
	}
	if l.allow("1.2.3.4") {
		t.Fatal("4th request should exceed the limit of 3")
	}
	// A distinct IP has its own independent budget.
	if !l.allow("5.6.7.8") {
		t.Fatal("a different IP should not be affected by another IP's limit")
	}
}

func TestIPRateLimiterWindowExpiry(t *testing.T) {
	l := newIPRateLimiter(1, 20*time.Millisecond)
	if !l.allow("1.2.3.4") {
		t.Fatal("first request should be allowed")
	}
	if l.allow("1.2.3.4") {
		t.Fatal("second request within the window should be rejected")
	}
	time.Sleep(30 * time.Millisecond)
	if !l.allow("1.2.3.4") {
		t.Fatal("request after the window elapsed should be allowed again")
	}
}

// TestIPRateLimiterSweepPrunesStaleIPs guards against limit.go's hits map
// growing forever with one entry per distinct source IP ever seen: once an
// IP's timestamps have all aged out of the window and enough time passes for
// a sweep to run, its entry must be pruned rather than lingering indefinitely.
func TestIPRateLimiterSweepPrunesStaleIPs(t *testing.T) {
	l := newIPRateLimiter(5, 10*time.Millisecond)
	for i := 0; i < 50; i++ {
		l.allow(string(rune('A' + i)))
	}

	l.mu.Lock()
	before := len(l.entries)
	l.mu.Unlock()
	if before != 50 {
		t.Fatalf("hits after 50 distinct IPs = %d, want 50", before)
	}

	// Sleep several windows: the idle-sweep timer also resets lastSweep, so a
	// single window plus a little can land inside the next sweep interval under
	// load and leave stale entries for the fresh request to find.
	time.Sleep(50 * time.Millisecond)

	// A request from a brand new IP should trigger sweepLocked (>= one window
	// has elapsed since the last sweep) and prune every stale entry, leaving
	// only the one just recorded.
	l.allow("fresh")

	l.mu.Lock()
	after := len(l.entries)
	l.mu.Unlock()
	if after != 1 {
		t.Fatalf("hits after sweep = %d, want 1 (only the fresh IP)", after)
	}
}

func TestIPRateLimiterBoundsDistinctIPs(t *testing.T) {
	limiter := newIPRateLimiter(2, time.Minute)
	limiter.maxEntries = 2

	if !limiter.allow("192.0.2.1") || !limiter.allow("192.0.2.2") || !limiter.allow("192.0.2.3") {
		t.Fatal("first request in each limiter bucket should be allowed")
	}
	if got := len(limiter.entries); got != 2 {
		t.Fatalf("tracked IPs = %d, want 2", got)
	}
	if _, kept := limiter.entries["192.0.2.1"]; kept {
		t.Fatal("a full table kept its least recently seen address")
	}
	if got := limiter.recency.Len(); got != 2 {
		t.Fatalf("recency list = %d, want 2", got)
	}
}

// A flood from more addresses than the table holds must not leave every new
// visitor sharing one bucket the flood keeps empty, and must not reset the
// budget of an address it has not pushed out.
func TestIPRateLimiterFloodDoesNotStarveNewVisitors(t *testing.T) {
	limiter := newIPRateLimiter(2, time.Minute)
	limiter.maxEntries = 4

	abuser := "198.51.100.7"
	first, second := limiter.allow(abuser), limiter.allow(abuser)
	if !first || !second {
		t.Fatal("first two requests from an address should be allowed")
	}
	if limiter.allow(abuser) {
		t.Fatal("third request inside the window should be refused")
	}
	for i := 0; i < 2; i++ {
		limiter.allow(fmt.Sprintf("2001:db8:%x::/64", i))
	}
	if limiter.allow(abuser) {
		t.Fatal("an address still in the table regained its budget")
	}
	for i := 0; i < 100; i++ {
		limiter.allow(fmt.Sprintf("2001:db8:1:%x::/64", i))
	}
	for i := 0; i < 10; i++ {
		if visitor := fmt.Sprintf("203.0.113.%d", i); !limiter.allow(visitor) {
			t.Fatalf("new visitor %s refused after the table filled", visitor)
		}
	}
	if got := len(limiter.entries); got != 4 {
		t.Fatalf("tracked IPs = %d, want 4", got)
	}
}

// A few addresses minting a fresh cookie per request must not fill the
// per-client table and then starve every new visitor through one shared bucket.
func TestClientRateLimiterOverflowIsPerAddress(t *testing.T) {
	limiter := newClientRateLimiter(2, time.Minute)
	limiter.maxEntries = 2

	attacker := "198.51.100.7"
	for i := 0; i < 2; i++ {
		if !limiter.allowClient(attacker, attacker+"\x00cookie-"+string(rune('a'+i))) {
			t.Fatal("first request for each client key should be allowed")
		}
	}
	for i := 0; i < 10; i++ {
		limiter.allowClient(attacker, attacker+"\x00flood-"+string(rune('a'+i)))
	}
	if limiter.allowClient(attacker, attacker+"\x00one-more") {
		t.Fatal("the flooding address kept passing once its overflow budget was spent")
	}
	visitor := "203.0.113.9"
	if !limiter.allowClient(visitor, visitor+"\x00fresh") {
		t.Fatal("a new visitor on another address shared the flood's overflow budget")
	}
	if got := len(limiter.entries); got != 2 {
		t.Fatalf("tracked client keys = %d, want 2", got)
	}
}

func TestIPRateLimiterReleasesIdleIPsWithoutRequests(t *testing.T) {
	limiter := newIPRateLimiter(1, time.Second)
	limiter.allow("192.0.2.1")
	limiter.mu.Lock()
	limiter.entries["192.0.2.1"].lastSeen = time.Now().Add(-2 * time.Second)
	timer := limiter.sweepTimer
	limiter.mu.Unlock()
	if timer == nil {
		t.Fatal("idle limiter has no sweep timer")
	}
	timer.Reset(time.Millisecond)

	deadline := time.Now().Add(time.Second)
	for {
		limiter.mu.Lock()
		remaining := len(limiter.entries)
		limiter.mu.Unlock()
		if remaining == 0 {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("idle IP remained without new requests")
		}
		time.Sleep(5 * time.Millisecond)
	}
}

func TestRateLimitMiddleware(t *testing.T) {
	l := newIPRateLimiter(2, time.Minute)
	calls := 0
	next := func(w http.ResponseWriter, r *http.Request) {
		calls++
		w.WriteHeader(http.StatusOK)
	}
	h := rateLimit(next, l)

	req := httptest.NewRequest(http.MethodGet, "/new", nil)
	req.RemoteAddr = "9.9.9.9:1234"

	for i := 0; i < 2; i++ {
		w := httptest.NewRecorder()
		h(w, req)
		if w.Code != http.StatusOK {
			t.Fatalf("request %d status = %d, want 200", i, w.Code)
		}
	}

	w := httptest.NewRecorder()
	h(w, req)
	if w.Code != http.StatusTooManyRequests {
		t.Fatalf("3rd request status = %d, want 429", w.Code)
	}
	if got := w.Header().Get("Retry-After"); got != "30" {
		t.Fatalf("Retry-After = %q, want 30", got)
	}
	if calls != 2 {
		t.Fatalf("next handler called %d times, want 2 (3rd should be blocked before reaching it)", calls)
	}
}

func TestClientIP(t *testing.T) {
	tests := []struct {
		name       string
		remoteAddr string
		want       string
	}{
		{"host and port", "1.2.3.4:5678", "1.2.3.4"},
		{"no port falls back to RemoteAddr verbatim", "not-a-host-port", "not-a-host-port"},
		// One host with a /64 can source each request from a new address.
		{"IPv6 keyed by its /64", "[2001:db8:5:6:a:b:c:d]:443", "2001:db8:5:6::/64"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, "/", nil)
			req.RemoteAddr = tt.remoteAddr
			if got := clientIP(req); got != tt.want {
				t.Fatalf("clientIP(%q) = %q, want %q", tt.remoteAddr, got, tt.want)
			}
		})
	}
}

func TestReadClientKey(t *testing.T) {
	// Anonymous request:
	reqAnon := httptest.NewRequest(http.MethodGet, "/", nil)
	reqAnon.RemoteAddr = "1.2.3.4:1234"
	if got := readClientKey(reqAnon); got != "1.2.3.4\x00anonymous" {
		t.Fatalf("readClientKey anon = %q, want %q", got, "1.2.3.4\x00anonymous")
	}

	// Request with session cookie:
	reqAuth := httptest.NewRequest(http.MethodGet, "/", nil)
	reqAuth.RemoteAddr = "1.2.3.4:1234"
	reqAuth.AddCookie(&http.Cookie{
		Name:  auth.SessionCookieName,
		Value: "test-session-secret-token",
	})
	key := readClientKey(reqAuth)
	if len(key) != len("1.2.3.4\x00")+32 {
		t.Fatalf("readClientKey auth length = %d, want %d", len(key), len("1.2.3.4\x00")+32)
	}
	if key[:8] != "1.2.3.4\x00" {
		t.Fatalf("readClientKey auth prefix = %q, want %q", key[:8], "1.2.3.4\x00")
	}
}
