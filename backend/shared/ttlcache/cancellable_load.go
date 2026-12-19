package ttlcache

import (
	"context"
	"strconv"
	"time"

	"golang.org/x/sync/singleflight"
)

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
	for {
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
			loadCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 30*time.Second)
			defer cancel()
			value, err := fetch(loadCtx)
			if loadCtx.Err() != nil {
				// A timed-out or canceled shared load falls back cleanly.
				return inFlightResult[V]{}, nil
			}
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
				return zero, result.Err
			}
			loaded := result.Val.(inFlightResult[V])
			if loaded.ok {
				return loaded.val, nil
			}
		}
	}
}
