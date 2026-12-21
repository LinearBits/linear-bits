package ttlcache

import (
	"context"
	"errors"
	"strconv"
	"time"

	"golang.org/x/sync/singleflight"
)

const (
	// maxLoadAttempts bounds retries when concurrent invalidations cause
	// publish to reject stale generations, preventing an unbounded loop.
	maxLoadAttempts = 4
	loadTimeout     = 30 * time.Second
)

// ErrLoadConflict is returned when concurrent invalidations prevent publishing
// a loaded cache entry within maxLoadAttempts.
var ErrLoadConflict = errors.New("ttlcache: concurrent invalidation prevented cache load")

// CancellableLoads shares one read per key and generation. The owning cache
// keeps its TTL and eviction policy. Its lookup returns a generation even on
// a miss, and publish must compare that generation under the write lock.
type CancellableLoads[V any] struct {
	group singleflight.Group
}

func (c *CancellableLoads[V]) GetOrLoad(
	ctx context.Context,
	key string,
	lookup func() (V, bool, uint64),
	fetch func(context.Context) (V, error),
	publish func(uint64, V) bool,
) (V, error) {
	var zero V
	for attempt := 0; attempt < maxLoadAttempts; attempt++ {
		if err := ctx.Err(); err != nil {
			return zero, err
		}
		value, hit, generation := lookup()
		if hit {
			return value, nil
		}
		flight := c.group.DoChan(strconv.FormatUint(generation, 10)+"|"+key, func() (any, error) {
			current, hit, latest := lookup()
			if latest != generation {
				return inFlightResult[V]{}, nil
			}
			if hit {
				return inFlightResult[V]{val: current, ok: true}, nil
			}
			loadCtx, cancel := context.WithTimeout(ctx, loadTimeout)
			defer cancel()
			value, err := fetch(loadCtx)
			if err != nil {
				return nil, err
			}
			return inFlightResult[V]{val: value, ok: publish(generation, value)}, nil
		})
		select {
		case <-ctx.Done():
			return zero, ctx.Err()
		case result := <-flight:
			if err := ctx.Err(); err != nil {
				return zero, err
			}
			if result.Err != nil {
				// If another caller's context aborted the shared flight while
				// ours is still live, retry under our own context (bounded by
				// maxLoadAttempts).
				if errors.Is(result.Err, context.Canceled) || errors.Is(result.Err, context.DeadlineExceeded) {
					continue
				}
				return zero, result.Err
			}
			loaded := result.Val.(inFlightResult[V])
			if loaded.ok {
				return loaded.val, nil
			}
		}
	}
	if value, hit, _ := lookup(); hit {
		return value, nil
	}
	return zero, ErrLoadConflict
}
