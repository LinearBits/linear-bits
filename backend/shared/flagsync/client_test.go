package flagsync

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/shared/logging"
	"github.com/LinearBits/linear-bits/shared/serviceauth"
)

func TestGateCachesRefreshesAndInvalidates(t *testing.T) {
	t.Parallel()
	const secret = "flagsync-test-signing-secret-123"
	var calls atomic.Int32
	var jobsEnabled atomic.Bool
	jobsEnabled.Store(true)

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/internal/v1/flags" {
			http.NotFound(w, r)
			return
		}
		calls.Add(1)
		_ = json.NewEncoder(w).Encode(Snapshot{
			Flags: map[string]bool{
				"jobs":            jobsEnabled.Load(),
				"jobs_ai_apply":   false,
				"learn_coaching":  true,
				"erp_recruitment": true,
			},
		})
	}))
	defer srv.Close()

	now := time.Date(2026, 12, 31, 12, 0, 0, 0, time.UTC)
	signer, err := serviceauth.NewSigner(secret, "linear-jobs", time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	gate, err := New(Config{
		BaseURL:  srv.URL,
		Signer:   signer,
		Scope:    logging.ScopeJobs,
		TTL:      30 * time.Second,
		Defaults: map[string]bool{"offline_default": true},
		Now:      func() time.Time { return now },
	})
	if err != nil {
		t.Fatal(err)
	}

	ctx := context.Background()
	if !gate.Enabled(ctx, "jobs") || gate.Enabled(ctx, "jobs_ai_apply") {
		t.Fatal("initial flag values mismatch")
	}
	if !gate.Enabled(ctx, "offline_default") || gate.Enabled(ctx, "unknown_flag") {
		t.Fatal("fallback defaults failed")
	}
	if got := calls.Load(); got != 1 {
		t.Fatalf("calls = %d, want 1", got)
	}

	// Within TTL, cached snapshot answers without an extra RPC.
	jobsEnabled.Store(false)
	if !gate.Enabled(ctx, "jobs") {
		t.Fatal("expected cached true within TTL")
	}
	if got := calls.Load(); got != 1 {
		t.Fatalf("calls within TTL = %d, want 1", got)
	}

	// Invalidate forces refresh on next lookup.
	gate.Invalidate()
	if gate.Enabled(ctx, "jobs") {
		t.Fatal("expected refreshed false after invalidation")
	}
	if got := calls.Load(); got != 2 {
		t.Fatalf("calls after invalidate = %d, want 2", got)
	}
}

func TestGateBacksOffAfterFailedRefreshAndServesStaleSnapshot(t *testing.T) {
	t.Parallel()
	const secret = "flagsync-test-signing-secret-123"
	var calls atomic.Int32
	var fail atomic.Bool

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		if fail.Load() {
			w.WriteHeader(http.StatusServiceUnavailable)
			return
		}
		_ = json.NewEncoder(w).Encode(Snapshot{Flags: map[string]bool{"jobs": true}})
	}))
	defer srv.Close()

	now := time.Date(2026, 12, 31, 12, 0, 0, 0, time.UTC)
	signer, err := serviceauth.NewSigner(secret, "linear-jobs", time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	gate, err := New(Config{
		BaseURL: srv.URL,
		Signer:  signer,
		Scope:   logging.ScopeJobs,
		TTL:     10 * time.Second,
		Now:     func() time.Time { return now },
	})
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	if !gate.Enabled(ctx, "jobs") {
		t.Fatal("expected initial true")
	}
	fail.Store(true)
	now = now.Add(11 * time.Second)
	if !gate.Enabled(ctx, "jobs") {
		t.Fatal("expected stale snapshot served on failure")
	}
	if got := calls.Load(); got != 2 {
		t.Fatalf("calls after first failure = %d, want 2", got)
	}
	// Within backoff window, subsequent callers must serve stale immediately without hitting Core.
	if !gate.Enabled(ctx, "jobs") {
		t.Fatal("expected stale snapshot served during backoff")
	}
	if got := calls.Load(); got != 2 {
		t.Fatalf("calls during backoff = %d, want 2", got)
	}
	// After backoff expires, a retry runs and recovers.
	fail.Store(false)
	now = now.Add(defaultFailureBackoff + time.Second)
	if !gate.Enabled(ctx, "jobs") {
		t.Fatal("expected recovered true")
	}
	if got := calls.Load(); got != 3 {
		t.Fatalf("calls after backoff = %d, want 3", got)
	}
}
