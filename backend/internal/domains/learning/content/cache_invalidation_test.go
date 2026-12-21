package content

import (
	"testing"
	"time"
)

func TestStaleCatalogFillCannotUndoInvalidation(t *testing.T) {
	c := newContentCache()
	token := c.catalogToken()
	c.invalidateCatalog()
	if c.storePublicCatalog([]ContentCourse{{ID: "stale"}}, token) {
		t.Fatal("stale catalog fill was cached after invalidation")
	}
	if _, ok := c.freshCatalogSnapshot(); ok {
		t.Fatal("stale catalog remained cached")
	}
}

func TestExpiredCatalogSnapshotIsNotServed(t *testing.T) {
	c := newContentCache()
	snapshot := newCatalogSnapshot([]ContentCourse{{ID: "stale"}})
	snapshot.cachedAt = time.Now().Add(-catalogSnapshotCacheTTL - time.Second)
	c.catalogSnap.Store(snapshot)
	if _, ok := c.freshCatalogSnapshot(); ok {
		t.Fatal("expired catalog snapshot was considered fresh")
	}
}

func TestPatternQuestsCachePublishesSnapshotAtomically(t *testing.T) {
	c := newContentCache()

	staleToken := c.patternQuestCacheToken()
	c.invalidatePatternQuests()
	c.storePublicPatternQuests([]ContentPatternQuest{{ID: "stale-quest"}}, staleToken)
	if _, ok := c.cachedPublicPatternQuests(); ok {
		t.Fatal("stale pattern quest fill survived invalidation")
	}

	token := c.patternQuestCacheToken()
	c.storePublicPatternQuests([]ContentPatternQuest{{ID: "arrays-pattern-quest", QuestionCount: 10}}, token)
	got, ok := c.cachedPublicPatternQuests()
	if !ok || len(got) != 1 || got[0].ID != "arrays-pattern-quest" {
		t.Fatalf("fresh pattern quest snapshot missed: ok=%v got=%+v", ok, got)
	}
}

// An audited delete (the path every DELETE route takes on the real store) must
// drop the cache that serves the deleted row on this replica, as the plain
// Delete* store methods do. Pattern cards and browse rows live in their own
// caches, not the catalog's, so skipping the catalog for them used to leave a
// deleted card or category in the public lists for the whole TTL.
func TestAuditedDeleteInvalidatesTheDeletedRowsCache(t *testing.T) {
	for _, tc := range []struct {
		resource string
		cached   func(*contentCache) bool
	}{
		{"pattern_cards", func(c *contentCache) bool { _, ok := c.cachedRepoPatternCards(); return ok }},
		{"browse_tracks", func(c *contentCache) bool { _, ok := c.cachedBrowseTaxonomy(); return ok }},
		{"browse_categories", func(c *contentCache) bool { _, ok := c.cachedBrowseTaxonomy(); return ok }},
		{"items", func(c *contentCache) bool { _, ok := c.freshCatalogSnapshot(); return ok }},
	} {
		t.Run(tc.resource, func(t *testing.T) {
			c := newContentCache()
			c.storeRepoPatternCards([]PatternCard{{ID: "deleted-card"}}, c.patternCardCacheToken())
			c.storeBrowseTaxonomy(&BrowseTaxonomy{Categories: []BrowseCategory{{ID: "deleted-category"}}}, c.browseCacheToken())
			if !c.storePublicCatalog([]ContentCourse{{ID: "deleted-course"}}, c.catalogToken()) {
				t.Fatal("catalog fill refused")
			}
			if !tc.cached(c) {
				t.Fatal("cache was not primed")
			}
			c.invalidateAfterDelete(tc.resource)
			if tc.cached(c) {
				t.Fatalf("an audited %s delete left the deleted row cached", tc.resource)
			}
		})
	}
}
