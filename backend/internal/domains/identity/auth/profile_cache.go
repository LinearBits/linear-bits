package auth

import (
	"container/list"
	"maps"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// authCacheTTL collapses ProfileByID + SessionEpoch on chatty Learn sync paths
// (progress/reads/reviews). The map is process-local; InvalidateAuthCache cannot
// reach other replicas, and pad has no Redis pub/sub. Keep the TTL short so a
// force-logout or plan change is visible fleet-wide within a few seconds.
const authCacheTTL = 5 * time.Second

// All entries have the same TTL, so the least recently written entry expires first.
const authCacheMaxEntries = 4096

type authCacheEntry struct {
	profile   *identitykit.Profile
	epoch     int
	expiresAt time.Time
	position  *list.Element
}

type authProfileCache struct {
	mu         sync.RWMutex
	byPID      map[string]authCacheEntry
	expiry     list.List
	pruneTimer *time.Timer
	closed     bool
	loads      map[string]*authProfileLoad
}

type authProfileLoad struct {
	readers int
}

func newAuthProfileCache() *authProfileCache {
	return &authProfileCache{byPID: map[string]authCacheEntry{}, loads: map[string]*authProfileLoad{}}
}

func (c *authProfileCache) get(pid string) (authCacheEntry, bool) {
	if c == nil || pid == "" {
		return authCacheEntry{}, false
	}
	now := time.Now()
	c.mu.RLock()
	if c.closed {
		c.mu.RUnlock()
		return authCacheEntry{}, false
	}
	ent, ok := c.byPID[pid]
	c.mu.RUnlock()
	if !ok {
		return authCacheEntry{}, false
	}
	if now.After(ent.expiresAt) {
		c.mu.Lock()
		if cur, exists := c.byPID[pid]; exists && time.Now().After(cur.expiresAt) {
			c.removeLocked(pid)
		}
		c.mu.Unlock()
		return authCacheEntry{}, false
	}
	// Hand each request its own copy outside the lock: the cached profile is
	// shared across concurrent requests and immutable while cached.
	ent.profile = cloneProfile(ent.profile)
	return ent, true
}

func (c *authProfileCache) beginLoad(pid string) *authProfileLoad {
	if c == nil || pid == "" {
		return nil
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.closed {
		return nil
	}
	load := c.loads[pid]
	if load == nil {
		load = &authProfileLoad{}
		c.loads[pid] = load
	}
	load.readers++
	return load
}

func (c *authProfileCache) endLoad(pid string, load *authProfileLoad) {
	if load == nil {
		return
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	load.readers--
	if load.readers == 0 && c.loads[pid] == load {
		delete(c.loads, pid)
	}
}

func (c *authProfileCache) put(pid string, p *identitykit.Profile, epoch int, load *authProfileLoad) bool {
	if c == nil || pid == "" {
		return true
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.closed || load == nil || c.loads[pid] != load {
		return false
	}
	if p == nil {
		return true
	}
	position := c.byPID[pid].position
	if position != nil {
		c.expiry.MoveToBack(position)
	} else {
		if len(c.byPID) >= authCacheMaxEntries {
			c.removeLocked(c.expiry.Front().Value.(string))
		}
		position = c.expiry.PushBack(pid)
	}
	c.byPID[pid] = authCacheEntry{
		profile:   cloneProfile(p),
		epoch:     epoch,
		expiresAt: time.Now().Add(authCacheTTL),
		position:  position,
	}
	if c.pruneTimer == nil {
		c.pruneTimer = time.AfterFunc(authCacheTTL, c.pruneExpired)
	}
	return true
}

func (c *authProfileCache) pruneExpired() {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.closed {
		return
	}
	c.pruneExpiredLocked(time.Now())
	if len(c.byPID) == 0 {
		c.pruneTimer = nil
		return
	}
	c.pruneTimer = time.AfterFunc(authCacheTTL, c.pruneExpired)
}

func (c *authProfileCache) close() {
	if c == nil {
		return
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	c.closed = true
	if c.pruneTimer != nil {
		c.pruneTimer.Stop()
		c.pruneTimer = nil
	}
	c.byPID = nil
	c.loads = nil
	c.expiry.Init()
}

func (c *authProfileCache) invalidate(pid string) {
	if c == nil || pid == "" {
		return
	}
	c.mu.Lock()
	delete(c.loads, pid)
	c.removeLocked(pid)
	c.mu.Unlock()
}

func (c *authProfileCache) removeLocked(pid string) {
	if ent, ok := c.byPID[pid]; ok {
		c.expiry.Remove(ent.position)
		delete(c.byPID, pid)
	}
}

func (c *authProfileCache) pruneExpiredLocked(now time.Time) {
	for first := c.expiry.Front(); first != nil; first = c.expiry.Front() {
		pid := first.Value.(string)
		if !now.After(c.byPID[pid].expiresAt) {
			return
		}
		c.removeLocked(pid)
	}
}

func cloneProfile(p *identitykit.Profile) *identitykit.Profile {
	cp := *p
	cp.AdminModules = maps.Clone(p.AdminModules)
	return &cp
}
