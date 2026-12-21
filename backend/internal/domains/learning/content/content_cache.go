package content

import (
	"sync"
	"sync/atomic"

	"golang.org/x/sync/singleflight"
)

// contentCache bundles the mutable read-through snapshots, generation counters,
// and singleflight groups shared by a Repository and the Handler wired to it.
type contentCache struct {
	catalogMu      sync.Mutex
	catalogVersion atomic.Uint64
	catalogSnap    atomic.Pointer[catalogSnapshot]
	catalogLoads   singleflight.Group

	patternQuests     atomic.Pointer[patternQuestsSnapshot]
	patternQuestMu    sync.Mutex
	patternQuestVer   uint64
	patternQuestLoads singleflight.Group
	patternCardLoads  singleflight.Group

	patternCards       atomic.Pointer[patternCardsSnapshot]
	patternCardsMu     sync.Mutex
	patternCardsVer    uint64
	patternCardsRepoSF singleflight.Group

	browseSnap   atomic.Pointer[browseTaxonomySnapshot]
	browseMu     sync.Mutex
	browseVer    uint64
	browseRepoSF singleflight.Group
	browseLoads  singleflight.Group
}

func newContentCache() *contentCache {
	return &contentCache{}
}

type contentCacheProvider interface {
	contentCache() *contentCache
}

func resolveContentCache(repo Store) *contentCache {
	if provider, ok := repo.(contentCacheProvider); ok {
		if c := provider.contentCache(); c != nil {
			return c
		}
	}
	return newContentCache()
}

func (c *contentCache) catalogToken() uint64 {
	if c == nil {
		return 0
	}
	return c.catalogVersion.Load()
}

func (c *contentCache) invalidateCatalog() {
	if c == nil {
		return
	}
	c.catalogMu.Lock()
	c.catalogVersion.Add(1)
	c.catalogSnap.Store(nil)
	c.catalogMu.Unlock()
	c.invalidatePatternQuests()
	c.invalidatePatternCards()
	c.invalidateBrowse()
}

func (c *contentCache) invalidatePatternQuests() {
	if c == nil {
		return
	}
	c.patternQuestMu.Lock()
	c.patternQuestVer++
	c.patternQuests.Store(nil)
	c.patternQuestMu.Unlock()
}

func (c *contentCache) invalidatePatternCards() {
	if c == nil {
		return
	}
	c.patternCardsMu.Lock()
	c.patternCardsVer++
	c.patternCards.Store(nil)
	c.patternCardsMu.Unlock()
}

func (c *contentCache) invalidateBrowse() {
	if c == nil {
		return
	}
	c.browseMu.Lock()
	c.browseVer++
	c.browseSnap.Store(nil)
	c.browseMu.Unlock()
}

func (c *contentCache) invalidateAfterDelete(resource string) {
	switch resource {
	case "browse_tracks", "browse_categories":
		c.invalidateBrowse()
	case "pattern_cards":
		c.invalidatePatternCards()
	default:
		c.invalidateCatalog()
	}
}
