package content

import (
	"fmt"
	"testing"
	"time"
)

func cachedCatalogPayload(size int) catalogResponseEntry {
	return catalogResponseEntry{
		payload:   make([]byte, size),
		expiresAt: time.Now().Add(time.Minute),
	}
}

func TestCatalogResponseCacheEnforcesEntryAndByteLimits(t *testing.T) {
	var cache catalogResponseCache
	for i := 0; i < catalogResponseCacheMaxEntries+1; i++ {
		cache.put(fmt.Sprintf("1|viewer-%03d", i), cachedCatalogPayload(1))
	}
	if got := len(cache.entries); got != catalogResponseCacheMaxEntries {
		t.Fatalf("entries = %d, want %d", got, catalogResponseCacheMaxEntries)
	}
	if _, ok := cache.get("1|viewer-000"); ok {
		t.Fatal("least-recently-used entry was not evicted")
	}

	cache.clear()
	chunk := catalogResponseCacheMaxBytes / 4
	for i := 0; i < 5; i++ {
		cache.put(fmt.Sprintf("1|large-%d", i), cachedCatalogPayload(chunk))
	}
	if cache.totalBytes > catalogResponseCacheMaxBytes {
		t.Fatalf("cached bytes = %d, limit = %d", cache.totalBytes, catalogResponseCacheMaxBytes)
	}
	if got := len(cache.entries); got != 4 {
		t.Fatalf("large entries = %d, want 4", got)
	}
	if _, ok := cache.get("1|large-0"); ok {
		t.Fatal("byte-limit eviction did not remove the oldest payload")
	}
}

func TestCatalogResponseCachePrunesExpiryAndOldGeneration(t *testing.T) {
	var cache catalogResponseCache
	expired := cachedCatalogPayload(16)
	expired.expiresAt = time.Now().Add(-time.Second)
	cache.put("1|expired", expired)
	cache.put("1|current", cachedCatalogPayload(16))
	if _, ok := cache.get("1|current"); !ok {
		t.Fatal("current entry missing")
	}
	if _, ok := cache.entries["1|expired"]; ok {
		t.Fatal("expired entry survived an access")
	}

	cache.put("2|next", cachedCatalogPayload(8))
	if got := len(cache.entries); got != 1 {
		t.Fatalf("entries after generation change = %d, want 1", got)
	}
	if _, ok := cache.entries["1|current"]; ok {
		t.Fatal("prior catalog generation was retained")
	}
	cache.put("1|late", cachedCatalogPayload(8))
	if got := len(cache.entries); got != 1 {
		t.Fatalf("late prior-generation fill changed entry count to %d", got)
	}
	if _, ok := cache.entries["2|next"]; !ok {
		t.Fatal("late prior-generation fill evicted the current generation")
	}
}

func TestCatalogResponseCacheReleasesExpiredPayloadAtIdle(t *testing.T) {
	var cache catalogResponseCache
	entry := cachedCatalogPayload(1 << 20)
	entry.expiresAt = time.Now().Add(10 * time.Millisecond)
	cache.put("1|viewer", entry)

	deadline := time.After(2 * time.Second)
	tick := time.NewTicker(10 * time.Millisecond)
	defer tick.Stop()
	for {
		cache.mu.Lock()
		released := cache.entries == nil && cache.totalBytes == 0 && cache.recent.Len() == 0
		cache.mu.Unlock()
		if released {
			return
		}
		select {
		case <-tick.C:
		case <-deadline:
			t.Fatal("expired catalog payload stayed resident without traffic")
		}
	}
}
