package games

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"time"

	"golang.org/x/sync/singleflight"
)

const (
	// leaderboardTTL is how long a computed board is served again. The boards are
	// public and unauthenticated, each one ranks a whole table, and a scraper can
	// ask thousands of times a minute; thirty seconds of staleness on a
	// leaderboard costs nothing and bounds the database work to one query per
	// board per interval.
	leaderboardTTL = 30 * time.Second
	// leaderboardCacheMax bounds memory. Keys include the caller's game and since
	// values, so an attacker can mint them freely; at the cap the cache is simply
	// emptied rather than evicting by age.
	leaderboardCacheMax = 512
	// leaderboardKeyMax is the longest game id that is cached at all.
	leaderboardKeyMax = 64
)

type cachedBoard struct {
	rows    []map[string]any
	expires time.Time
}

// leaderboardCache holds recently computed boards, per process.
type leaderboardCache struct {
	mu      sync.RWMutex
	entries map[string]cachedBoard
	now     func() time.Time
	loads   singleflight.Group
}

func (c *leaderboardCache) clock() time.Time {
	if c.now != nil {
		return c.now()
	}
	return time.Now()
}

// get returns the cached board for key or computes and keeps it. A load error is
// never cached. Concurrent misses for one key share a single load, so an expiry
// under load costs one ranking query rather than one per waiting request.
func (c *leaderboardCache) get(
	ctx context.Context,
	key string,
	load func(context.Context) ([]map[string]any, error),
) ([]map[string]any, error) {
	if len(key) > leaderboardKeyMax+64 {
		return load(ctx)
	}
	now := c.clock()
	c.mu.RLock()
	if entry, ok := c.entries[key]; ok && now.Before(entry.expires) {
		c.mu.RUnlock()
		return entry.rows, nil
	}
	c.mu.RUnlock()

	flight := c.loads.DoChan(key, func() (rows any, err error) {
		// DoChan re-panics on its own goroutine, beyond the HTTP recover
		// middleware; surface a loader panic as this request's error instead.
		defer func() {
			if p := recover(); p != nil {
				rows, err = nil, fmt.Errorf("leaderboard load panicked: %v", p)
			}
		}()
		loadCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
		defer cancel()
		return c.fill(loadCtx, key, now, load)
	})
	select {
	case <-ctx.Done():
		return nil, ctx.Err()
	case result := <-flight:
		if result.Err != nil {
			// The shared load ran on whichever request arrived first; if that
			// request went away, load again on this one rather than fail it.
			if errors.Is(result.Err, context.Canceled) || errors.Is(result.Err, context.DeadlineExceeded) {
				return c.fill(ctx, key, now, load)
			}
			return nil, result.Err
		}
		return result.Val.([]map[string]any), nil
	}
}

func (c *leaderboardCache) fill(
	ctx context.Context,
	key string,
	now time.Time,
	load func(context.Context) ([]map[string]any, error),
) ([]map[string]any, error) {
	rows, err := load(ctx)
	if err != nil {
		return nil, err
	}
	c.mu.Lock()
	if c.entries == nil || len(c.entries) >= leaderboardCacheMax {
		c.entries = make(map[string]cachedBoard, 16)
	}
	c.entries[key] = cachedBoard{rows: rows, expires: now.Add(leaderboardTTL)}
	c.mu.Unlock()
	return rows, nil
}
