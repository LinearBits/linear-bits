package learning

import (
	"context"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/cache"
)

type publicMemoryRoomPayloadCache[T any] struct {
	mu      sync.RWMutex
	at      time.Time
	gen     uint64
	payload []T
	loads   cache.CancellableLoads[[]T]
}

func (c *publicMemoryRoomPayloadCache[T]) load(
	ctx context.Context,
	ttl time.Duration,
	fetch func(context.Context) ([]T, error),
) ([]T, error) {
	lookup := func() ([]T, bool, uint64) {
		c.mu.RLock()
		defer c.mu.RUnlock()
		return c.payload, !c.at.IsZero() && time.Since(c.at) < ttl, c.gen
	}
	return c.loads.GetOrLoad(ctx, "payload", lookup, fetch, func(gen uint64, payload []T) bool {
		c.mu.Lock()
		defer c.mu.Unlock()
		if c.gen != gen {
			return false
		}
		c.at = time.Now()
		c.payload = payload
		c.expireAfter(gen, c.at, ttl)
		return true
	})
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
