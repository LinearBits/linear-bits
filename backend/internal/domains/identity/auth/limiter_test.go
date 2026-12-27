package auth

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestKeyedLimiterBoundsDistinctKeys(t *testing.T) {
	limiter := newKeyedLimiter(2, time.Minute)
	t.Cleanup(limiter.close)
	limiter.maxEntries = 2

	if !limiter.allow("first") || !limiter.allow("second") || !limiter.allow("third") {
		t.Fatal("first request in each limiter bucket should be allowed")
	}
	if got := len(limiter.entries); got != 2 || limiter.recency.Len() != 2 {
		t.Fatalf("tracked entries = %d (recency %d), want 2", got, limiter.recency.Len())
	}
	if _, kept := limiter.entries["first"]; kept {
		t.Fatal("full table kept the least recently seen key")
	}
}

// A flood of distinct identifiers used to fill the table and leave every new
// caller sharing one overflow bucket the flood kept empty: login was refused
// sitewide. Past the cap each unseen key still gets its own budget.
func TestKeyedLimiterFloodCannotLockOutNewKeys(t *testing.T) {
	limiter := newKeyedLimiter(2, 15*time.Minute)
	t.Cleanup(limiter.close)
	limiter.maxEntries = 8

	first := limiter.allow("victim")
	second := limiter.allow("victim")
	third := limiter.allow("victim")
	if !first || !second || third {
		t.Fatal("an existing key's budget was not enforced")
	}
	for i := range 100 {
		limiter.allow(fmt.Sprintf("flood-%d", i))
		limiter.allow("victim") // keep the exhausted key fresh
	}
	if limiter.allow("victim") {
		t.Fatal("a recently seen, exhausted key was evicted by the flood")
	}
	for i := range 5 {
		if !limiter.allow(fmt.Sprintf("real-user-%d", i)) {
			t.Fatalf("new key %d was refused once the table filled", i)
		}
	}
	if got := len(limiter.entries); got != 8 {
		t.Fatalf("tracked entries = %d, want the cap of 8", got)
	}
}

// One host with an IPv6 /64 can source every request from a new address.
func TestClientIPKeysIPv6ByPrefix64(t *testing.T) {
	t.Setenv("TRUST_PROXY_HEADERS", "")
	a := httptest.NewRequest(http.MethodPost, "/api/auth/login", nil)
	a.RemoteAddr = "[2001:db8:7:9::1]:443"
	b := httptest.NewRequest(http.MethodPost, "/api/auth/login", nil)
	b.RemoteAddr = "[2001:db8:7:9:dead:beef:0:1]:443"
	if clientIP(a) != clientIP(b) {
		t.Fatalf("one /64 keyed %q and %q", clientIP(a), clientIP(b))
	}
}

func TestKeyedLimiterReleasesIdleKeysWithoutRequests(t *testing.T) {
	limiter := newKeyedLimiter(1, time.Second)
	t.Cleanup(limiter.close)
	limiter.allow("idle")
	limiter.mu.Lock()
	limiter.entries["idle"].lastSeen = time.Now().Add(-3 * time.Second)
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
			t.Fatal("idle key remained without new requests")
		}
		time.Sleep(5 * time.Millisecond)
	}

	limiter.close()
	if limiter.sweepTimer != nil || limiter.entries != nil {
		t.Fatal("closed limiter retained its timer or entries")
	}
}

func TestPerReplicaLimitDividesClusterBudget(t *testing.T) {
	// One replica is deployed by default, so the cluster budget is
	// the process budget.
	if got := PerReplicaLimit(10); got != 10/ExpectedPadAPIReplicas {
		t.Fatalf("PerReplicaLimit(10) = %d, want %d", got, 10/ExpectedPadAPIReplicas)
	}
	if got := PerReplicaLimit(1); got != 1 {
		t.Fatalf("PerReplicaLimit(1) = %d, want 1", got)
	}
	if got := PerReplicaLimit(0); got != 1 {
		t.Fatalf("PerReplicaLimit(0) = %d, want 1", got)
	}
}

func TestKeyedLimiterGuardsZeroWindow(t *testing.T) {
	limiter := newKeyedLimiter(5, 0)
	t.Cleanup(limiter.close)
	if limiter.window <= 0 {
		t.Fatalf("newKeyedLimiter(5, 0) window = %v, want > 0", limiter.window)
	}
}
