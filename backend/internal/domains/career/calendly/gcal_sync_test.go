package calendly

import (
	"fmt"
	"testing"
	"time"
)

func TestGoogleBusyCacheEvictsExpiredInsteadOfWiping(t *testing.T) {
	t.Parallel()
	var cache googleBusyCache
	now := time.Unix(1_700_000_000, 0)
	from, to := now, now.Add(time.Hour)
	for i := range googleBusyCacheMaxEntries - 1 {
		cache.put(fmt.Sprintf("live-%d", i), from, to, now, nil)
	}
	cache.put("stale-owner", from, to, now.Add(-googleCalendarBusyCacheTTL-time.Second), nil)
	cache.put("newest-owner", from, to, now, nil)

	if _, ok := cache.get("live-0", from, to, now); !ok {
		t.Fatal("cache wiped live entries instead of evicting expired entry")
	}
	if _, ok := cache.get("newest-owner", from, to, now); !ok {
		t.Fatal("cache missing newest entry")
	}
	if len(cache.entries) > googleBusyCacheMaxEntries {
		t.Fatalf("cache grew past cap: got %d, max %d", len(cache.entries), googleBusyCacheMaxEntries)
	}
}
