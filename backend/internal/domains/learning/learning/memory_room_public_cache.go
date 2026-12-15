package learning

import (
	"context"
	"errors"
	"strconv"
	"sync"
	"time"

	"golang.org/x/sync/singleflight"
)

var errPublicMemoryRoomCacheRetry = errors.New("public memory room cache invalidated or leader canceled")

type publicMemoryRoomPayloadCache[T any] struct {
	mu      sync.RWMutex
	at      time.Time
	gen     uint64
	payload []T
	loads   singleflight.Group
}

func (c *publicMemoryRoomPayloadCache[T]) load(
	ctx context.Context,
	ttl time.Duration,
	fetch func(context.Context) ([]T, error),
) ([]T, error) {
	for {
		if err := ctx.Err(); err != nil {
			return nil, err
		}
		c.mu.RLock()
		if !c.at.IsZero() && time.Since(c.at) < ttl {
			out := c.payload
			c.mu.RUnlock()
			return out, nil
		}
		gen := c.gen
		c.mu.RUnlock()

		flight := c.loads.DoChan(strconv.FormatUint(gen, 10), func() (any, error) {
			c.mu.RLock()
			if c.gen != gen {
				c.mu.RUnlock()
				return nil, errPublicMemoryRoomCacheRetry
			}
			if !c.at.IsZero() && time.Since(c.at) < ttl {
				out := c.payload
				c.mu.RUnlock()
				return out, nil
			}
			c.mu.RUnlock()

			out, err := fetch(ctx)
			if err != nil {
				if ctx.Err() != nil {
					return nil, errPublicMemoryRoomCacheRetry
				}
				return nil, err
			}
			c.mu.Lock()
			defer c.mu.Unlock()
			if c.gen != gen {
				return nil, errPublicMemoryRoomCacheRetry
			}
			at := time.Now()
			c.at = at
			c.payload = out
			c.expireAfter(gen, at, ttl)
			return out, nil
		})
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case result := <-flight:
			if errors.Is(result.Err, errPublicMemoryRoomCacheRetry) {
				continue
			}
			if result.Err != nil {
				return nil, result.Err
			}
			return result.Val.([]T), nil
		}
	}
}

func (c *publicMemoryRoomPayloadCache[T]) expireAfter(gen uint64, at time.Time, ttl time.Duration) {
	time.AfterFunc(ttl, func() {
		c.expireIfCurrent(gen, at)
	})
}

func (c *publicMemoryRoomPayloadCache[T]) expireIfCurrent(gen uint64, at time.Time) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.gen == gen && c.at == at {
		c.at = time.Time{}
		c.payload = nil
	}
}
