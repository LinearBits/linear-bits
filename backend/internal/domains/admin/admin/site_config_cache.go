package admin

import (
	"sync"
	"time"
)

// siteConfigCacheTTL bounds how stale the public boot config can be. Saves
// through mergeSiteConfig invalidate immediately on this replica; other
// replicas and generic resource-editor writes catch up within the TTL.
const siteConfigCacheTTL = 5 * time.Second

// siteConfigCache memoizes the raw siteLayout row. It holds bytes, not the
// parsed map, so every caller still gets a private map it may mutate.
type siteConfigCache struct {
	mu    sync.RWMutex
	at    time.Time
	raw   []byte
	found bool
	gen   uint64
}

// get returns the cached row, or ok=false plus the generation a following put
// must carry.
func (c *siteConfigCache) get(now time.Time) (raw []byte, found, ok bool, gen uint64) {
	c.mu.RLock()
	defer c.mu.RUnlock()
	if c.at.IsZero() || now.Sub(c.at) >= siteConfigCacheTTL {
		return nil, false, false, c.gen
	}
	return c.raw, c.found, true, c.gen
}

// put stores a row read under gen; a read that raced a save (gen moved on)
// is served once but never cached, so it cannot re-publish pre-save bytes.
func (c *siteConfigCache) put(now time.Time, raw []byte, found bool, gen uint64) {
	c.mu.Lock()
	if c.gen == gen {
		c.at, c.raw, c.found = now, raw, found
	}
	c.mu.Unlock()
}

func (c *siteConfigCache) invalidate() {
	c.mu.Lock()
	c.at, c.raw, c.found = time.Time{}, nil, false
	c.gen++
	c.mu.Unlock()
}
