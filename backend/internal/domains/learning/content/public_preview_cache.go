package content

import (
	"context"
	"strconv"
	"sync"
	"time"

	"golang.org/x/sync/singleflight"
)

// publicPreviewCacheTTL bounds how long a replica keeps the built anonymous
// previews when another replica took the content write. The responses already
// carry public max-age=300, so this adds no staleness a CDN would not.
const publicPreviewCacheTTL = 30 * time.Second

// publicPreviewCache memoizes the built preview list for the catalog
// generation it was read under; a catalog write on this replica bumps the
// generation and the next read rebuilds.
type publicPreviewCache struct {
	mu         sync.RWMutex
	generation uint64
	at         time.Time
	previews   []PublicProblemPreview
	loads      singleflight.Group
}

// load returns previews shared between requests; callers must not mutate them.
func (c *publicPreviewCache) load(
	ctx context.Context,
	token func() uint64,
	build func(context.Context) ([]PublicProblemPreview, error),
) ([]PublicProblemPreview, error) {
	generation := uint64(0)
	if token != nil {
		generation = token()
	}
	c.mu.RLock()
	if c.previews != nil && c.generation == generation && time.Since(c.at) < publicPreviewCacheTTL {
		previews := c.previews
		c.mu.RUnlock()
		return previews, nil
	}
	c.mu.RUnlock()

	loaded, err := joinPublicLoad(ctx, &c.loads, strconv.FormatUint(generation, 10), func(ctx context.Context) (any, error) {
		c.mu.RLock()
		if c.previews != nil && c.generation == generation && time.Since(c.at) < publicPreviewCacheTTL {
			previews := c.previews
			c.mu.RUnlock()
			return previews, nil
		}
		c.mu.RUnlock()
		previews, err := build(ctx)
		if err != nil {
			return nil, err
		}
		c.mu.Lock()
		// Only publish if no catalog write landed while build ran.
		curGen := uint64(0)
		if token != nil {
			curGen = token()
		}
		if curGen == generation {
			c.previews, c.generation, c.at = previews, generation, time.Now()
		}
		c.mu.Unlock()
		return previews, nil
	})
	if err != nil {
		return nil, err
	}
	return loaded.([]PublicProblemPreview), nil
}
