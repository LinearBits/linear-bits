package content

import (
	"testing"
	"time"
)

func TestStaleCatalogFillCannotUndoInvalidation(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	token := catalogCacheToken()
	invalidateCatalogCache()
	if storePublicCatalog([]ContentCourse{{ID: "stale"}}, token) {
		t.Fatal("stale catalog fill was cached after invalidation")
	}
	if _, ok := freshCatalogSnapshot(); ok {
		t.Fatal("stale catalog remained cached")
	}
}

func TestExpiredCatalogSnapshotIsNotServed(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	snapshot := newCatalogSnapshot([]ContentCourse{{ID: "stale"}})
	snapshot.cachedAt = time.Now().Add(-catalogSnapshotCacheTTL - time.Second)
	catalogSnapshotCache.Store(snapshot)
	if _, ok := freshCatalogSnapshot(); ok {
		t.Fatal("expired catalog snapshot was considered fresh")
	}
}

func TestPatternQuestsCachePublishesSnapshotAtomically(t *testing.T) {
	t.Cleanup(invalidatePatternQuestCache)
	invalidatePatternQuestCache()

	staleToken := patternQuestCacheToken()
	invalidatePatternQuestCache()
	storePublicPatternQuests([]ContentPatternQuest{{ID: "stale-quest"}}, staleToken)
	if _, ok := cachedPublicPatternQuests(); ok {
		t.Fatal("stale pattern quest fill survived invalidation")
	}

	token := patternQuestCacheToken()
	storePublicPatternQuests([]ContentPatternQuest{{ID: "arrays-pattern-quest", QuestionCount: 10}}, token)
	got, ok := cachedPublicPatternQuests()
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
		cached   func() bool
	}{
		{"pattern_cards", func() bool { _, ok := cachedRepoPatternCards(); return ok }},
		{"browse_tracks", func() bool { _, ok := cachedBrowseTaxonomy(); return ok }},
		{"browse_categories", func() bool { _, ok := cachedBrowseTaxonomy(); return ok }},
		{"items", func() bool { _, ok := freshCatalogSnapshot(); return ok }},
	} {
		t.Run(tc.resource, func(t *testing.T) {
			t.Cleanup(invalidateCatalogCache)
			invalidateCatalogCache()
			storeRepoPatternCards([]PatternCard{{ID: "deleted-card"}}, patternCardCacheToken())
			storeBrowseTaxonomy(&BrowseTaxonomy{Categories: []BrowseCategory{{ID: "deleted-category"}}}, browseCacheToken())
			if !storePublicCatalog([]ContentCourse{{ID: "deleted-course"}}, catalogCacheToken()) {
				t.Fatal("catalog fill refused")
			}
			if !tc.cached() {
				t.Fatal("cache was not primed")
			}
			invalidateAfterContentDelete(tc.resource)
			if tc.cached() {
				t.Fatalf("an audited %s delete left the deleted row cached", tc.resource)
			}
		})
	}
}
