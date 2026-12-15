package learning

import (
	"slices"
	"sync"
	"time"
)

// maxPerOwnerCacheEntries caps every per-learner in-process cache, the same
// bound the recommendation and mastery caches use.
const maxPerOwnerCacheEntries = 4096

// evictBatch is how many entries a full cache sheds at once. Evicting one at a
// time made every insert into a full cache pay two full scans under its lock.
const evictBatch = maxPerOwnerCacheEntries / 8

// evictForInsert makes room for key in a per-owner cache before it is stored:
// expired entries go first, then the evictBatch expiring soonest. Callers hold
// the cache's lock. Without it every learner seen since boot stays resident.
func evictForInsert[K comparable, V any](m map[K]V, key K, now time.Time, expiresAt func(V) time.Time) {
	if _, exists := m[key]; exists || len(m) < maxPerOwnerCacheEntries {
		return
	}
	for k, v := range m {
		if !now.Before(expiresAt(v)) {
			delete(m, k)
		}
	}
	if len(m) < maxPerOwnerCacheEntries {
		return
	}
	type aged struct {
		key K
		at  time.Time
	}
	all := make([]aged, 0, len(m))
	for k, v := range m {
		all = append(all, aged{k, expiresAt(v)})
	}
	slices.SortFunc(all, func(a, b aged) int { return a.at.Compare(b.at) })
	for _, entry := range all[:evictBatch] {
		delete(m, entry.key)
	}
}

// cachePruner schedules one expiry sweep for a cache, even with many owners.
// Call scheduleCachePrune with mu held after inserting an entry.
type cachePruner struct {
	scheduled bool
}

func scheduleCachePrune[K comparable, V any](
	p *cachePruner,
	mu *sync.Mutex,
	entries *map[K]V,
	expiresAt func(V) time.Time,
) {
	if p.scheduled || len(*entries) == 0 {
		return
	}
	var next time.Time
	for _, entry := range *entries {
		at := expiresAt(entry)
		if next.IsZero() || at.Before(next) {
			next = at
		}
	}
	p.scheduled = true
	time.AfterFunc(max(time.Until(next), 250*time.Millisecond), func() {
		mu.Lock()
		defer mu.Unlock()
		p.scheduled = false
		now := time.Now()
		for key, entry := range *entries {
			if !now.Before(expiresAt(entry)) {
				delete(*entries, key)
			}
		}
		if len(*entries) == 0 {
			*entries = nil
			return
		}
		scheduleCachePrune(p, mu, entries, expiresAt)
	})
}

type ownerGenerationEntry struct {
	id uint64
	at time.Time
}

// ownerGenerations tracks invalidations without restarting another owner's load.
// Its methods require the enclosing cache mutex.
type ownerGenerations struct {
	next    uint64
	byOwner map[string]ownerGenerationEntry
	pruner  cachePruner
}

func (g *ownerGenerations) advanceLocked(mu *sync.Mutex, owner string, now time.Time, ttl time.Duration) uint64 {
	g.next++
	if g.byOwner == nil {
		g.byOwner = map[string]ownerGenerationEntry{}
	}
	evictForInsert(g.byOwner, owner, now,
		func(e ownerGenerationEntry) time.Time { return e.at.Add(ttl) })
	g.byOwner[owner] = ownerGenerationEntry{id: g.next, at: now}
	scheduleCachePrune(&g.pruner, mu, &g.byOwner,
		func(e ownerGenerationEntry) time.Time { return e.at.Add(ttl) })
	return g.next
}

func (g *ownerGenerations) currentLocked(mu *sync.Mutex, owner string, ttl time.Duration) uint64 {
	now := time.Now()
	if entry, ok := g.byOwner[owner]; ok && now.Sub(entry.at) < ttl {
		return entry.id
	}
	return g.advanceLocked(mu, owner, now, ttl)
}

func (g *ownerGenerations) matchesLocked(owner string, id uint64) bool {
	return id != 0 && g.byOwner[owner].id == id
}
