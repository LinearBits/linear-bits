package runtimeconfig

import (
	"context"
	"encoding/json"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const readerCacheTTL = 5 * time.Second

// Reader reads live operational limits from public.site_config ('siteLayout')
// with a short in-memory cache so replicas stay fresh without querying on every request.
type Reader struct {
	pool *pgxpool.Pool

	mu     sync.RWMutex
	at     time.Time
	limits Limits
	gen    uint64
}

// NewReader creates a cached Reader over pool. A nil pool serves DefaultLimits.
func NewReader(pool *pgxpool.Pool) *Reader {
	return &Reader{pool: pool, limits: DefaultLimits()}
}

// Invalidate drops the cached limits snapshot on this replica immediately.
func (r *Reader) Invalidate() {
	if r == nil {
		return
	}
	r.mu.Lock()
	r.at = time.Time{}
	r.gen++
	r.mu.Unlock()
}

// Limits returns the effective operational limits, falling back to defaults if unreadable.
func (r *Reader) Limits(ctx context.Context) Limits {
	if r == nil || r.pool == nil {
		return DefaultLimits()
	}
	now := time.Now()
	r.mu.RLock()
	if !r.at.IsZero() && now.Sub(r.at) < readerCacheTTL {
		out := r.limits
		r.mu.RUnlock()
		return out
	}
	gen := r.gen
	r.mu.RUnlock()

	var raw []byte
	err := r.pool.QueryRow(ctx, `select value from public.site_config where key = 'siteLayout'`).Scan(&raw)
	if err != nil {
		if err == pgx.ErrNoRows {
			out := DefaultLimits()
			r.store(now, out, gen)
			return out
		}
		return DefaultLimits()
	}
	var cfg map[string]any
	if err := json.Unmarshal(raw, &cfg); err != nil {
		return DefaultLimits()
	}
	out := EffectiveLimits(cfg)
	r.store(now, out, gen)
	return out
}

func (r *Reader) store(now time.Time, limits Limits, gen uint64) {
	r.mu.Lock()
	if r.gen == gen {
		r.at = now
		r.limits = limits
	}
	r.mu.Unlock()
}
