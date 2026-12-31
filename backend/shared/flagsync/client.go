// Package flagsync provides a TTL-cached HTTP client that mirrors Core Platform
// runtime feature flags (`GET /api/internal/v1/flags`) into isolated Go services.
package flagsync

import (
	"context"
	"log/slog"
	"net/http"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/shared/serviceauth"
	"github.com/LinearBits/linear-bits/shared/serviceclient"
)

// DefaultTTL bounds how long fetched feature flags are cached in memory before
// refreshing from Core Platform.
const DefaultTTL = 15 * time.Second

// defaultFailureBackoff prevents callers from stalling serially on refresh
// timeouts when Core Platform is unreachable.
const defaultFailureBackoff = 5 * time.Second

// Snapshot describes the feature flags and global kill-switches returned by Core
// Platform (`GET /api/internal/v1/flags`).
type Snapshot struct {
	Flags     map[string]bool `json:"flags"`
	FetchedAt time.Time       `json:"fetched_at"`
}

// Config configures a feature-flag sync client targeting Core Platform.
type Config struct {
	BaseURL    string
	Signer     *serviceauth.Signer
	Scope      string
	Audience   string
	TTL        time.Duration
	Defaults   map[string]bool
	HTTPClient *http.Client
	Now        func() time.Time
}

// Gate fetches and caches Core Platform feature flags over signed HTTP calls.
// When Core is temporarily unreachable after a prior refresh, the stale snapshot
// continues serving so brief control-plane blips do not flip product availability.
// Before any initial fetch succeeds, Defaults apply (failing closed for missing keys).
type Gate struct {
	rpc      *serviceclient.Client
	ttl      time.Duration
	defaults map[string]bool
	now      func() time.Time

	mu         sync.RWMutex
	refreshMu  sync.Mutex
	cached     map[string]bool
	expiresAt  time.Time
	retryAfter time.Time
	hasLoaded  bool
}

// New constructs a signed Core Platform feature-flag Gate.
func New(cfg Config) (*Gate, error) {
	aud := cfg.Audience
	if aud == "" {
		aud = "linear-core"
	}
	rpc, err := serviceclient.New(serviceclient.Config{
		BaseURL:    cfg.BaseURL,
		Signer:     cfg.Signer,
		Audience:   aud,
		Scope:      cfg.Scope,
		Name:       "flagsync",
		Timeout:    5 * time.Second,
		HTTPClient: cfg.HTTPClient,
	})
	if err != nil {
		return nil, err
	}
	ttl := cfg.TTL
	if ttl <= 0 {
		ttl = DefaultTTL
	}
	now := cfg.Now
	if now == nil {
		now = time.Now
	}
	defaults := make(map[string]bool, len(cfg.Defaults))
	for k, v := range cfg.Defaults {
		defaults[k] = v
	}
	return &Gate{
		rpc:      rpc,
		ttl:      ttl,
		defaults: defaults,
		now:      now,
	}, nil
}

// Invalidate drops the cached TTL deadline so the next read refreshes immediately.
func (g *Gate) Invalidate() {
	if g == nil {
		return
	}
	g.mu.Lock()
	g.expiresAt = time.Time{}
	g.retryAfter = time.Time{}
	g.mu.Unlock()
}

// Enabled reports whether key is active. Callers wrap this into their narrow
// Flag Gate interface (`FeatureEnabled` / `Enabled`).
func (g *Gate) Enabled(ctx context.Context, key string) bool {
	if g == nil {
		return false
	}
	snap := g.snapshot(ctx)
	if v, ok := snap[key]; ok {
		return v
	}
	if v, ok := g.defaults[key]; ok {
		return v
	}
	return false
}

// Refresh forces a synchronous fetch from Core Platform.
func (g *Gate) Refresh(ctx context.Context) (Snapshot, error) {
	var out Snapshot
	if _, err := g.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/flags", nil, &out); err != nil {
		now := g.now().UTC()
		g.mu.Lock()
		g.retryAfter = now.Add(defaultFailureBackoff)
		g.mu.Unlock()
		return Snapshot{}, err
	}
	now := g.now().UTC()
	next := make(map[string]bool, len(out.Flags))
	for k, v := range out.Flags {
		next[k] = v
	}
	g.mu.Lock()
	g.cached = next
	g.expiresAt = now.Add(g.ttl)
	g.retryAfter = time.Time{}
	g.hasLoaded = true
	g.mu.Unlock()
	if out.FetchedAt.IsZero() {
		out.FetchedAt = now
	}
	return out, nil
}

func (g *Gate) snapshot(ctx context.Context) map[string]bool {
	now := g.now().UTC()
	g.mu.RLock()
	if (g.hasLoaded && now.Before(g.expiresAt)) || now.Before(g.retryAfter) {
		snap := g.cached
		loaded := g.hasLoaded
		g.mu.RUnlock()
		if loaded {
			return snap
		}
		return nil
	}
	g.mu.RUnlock()

	g.refreshMu.Lock()
	defer g.refreshMu.Unlock()

	now = g.now().UTC()
	g.mu.RLock()
	if (g.hasLoaded && now.Before(g.expiresAt)) || now.Before(g.retryAfter) {
		snap := g.cached
		loaded := g.hasLoaded
		g.mu.RUnlock()
		if loaded {
			return snap
		}
		return nil
	}
	g.mu.RUnlock()

	if _, err := g.Refresh(ctx); err != nil {
		slog.WarnContext(ctx, "flagsync: refresh failed", "error", err)
		g.mu.RLock()
		fallback := g.cached
		loaded := g.hasLoaded
		g.mu.RUnlock()
		if loaded {
			return fallback
		}
		return nil
	}

	g.mu.RLock()
	defer g.mu.RUnlock()
	return g.cached
}
