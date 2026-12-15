package learning

import (
	"strconv"
	"sync"
	"testing"
	"time"
)

func TestEvictForInsertKeepsPerOwnerCachesBounded(t *testing.T) {
	now := time.Unix(1_700_000_000, 0)
	expiry := func(at time.Time) time.Time { return at }
	m := make(map[string]time.Time, maxPerOwnerCacheEntries)
	for i := range maxPerOwnerCacheEntries {
		m[strconv.Itoa(i)] = now.Add(time.Duration(i+1) * time.Second)
	}

	evictForInsert(m, "0", now, expiry)
	if len(m) != maxPerOwnerCacheEntries {
		t.Fatalf("refreshing an existing key evicted: len=%d", len(m))
	}

	evictForInsert(m, "new", now, expiry)
	if len(m) != maxPerOwnerCacheEntries-evictBatch {
		t.Fatalf("full cache did not shed a batch: len=%d", len(m))
	}
	for i := range evictBatch {
		if _, ok := m[strconv.Itoa(i)]; ok {
			t.Fatalf("entry %d is among the soonest-expiring and should have been evicted", i)
		}
	}
	if _, ok := m[strconv.Itoa(evictBatch)]; !ok {
		t.Fatal("a later-expiring entry was evicted")
	}

	for i := range evictBatch {
		m["refill-"+strconv.Itoa(i)] = now.Add(time.Hour)
	}
	// Entries evictBatch..evictBatch+8 expire by now+(evictBatch+9)s.
	evictForInsert(m, "newer", now.Add(time.Duration(evictBatch+9)*time.Second), expiry)
	if len(m) != maxPerOwnerCacheEntries-9 {
		t.Fatalf("expired entries were not swept: len=%d", len(m))
	}
}

func TestScheduleCachePruneReleasesIdleEntries(t *testing.T) {
	var mu sync.Mutex
	var pruner cachePruner
	now := time.Now()
	entries := map[string]time.Time{
		"first":  now.Add(10 * time.Millisecond),
		"second": now.Add(30 * time.Millisecond),
	}
	mu.Lock()
	scheduleCachePrune(&pruner, &mu, &entries, func(at time.Time) time.Time { return at })
	mu.Unlock()

	deadline := time.Now().Add(2 * time.Second)
	for {
		mu.Lock()
		done := entries == nil && !pruner.scheduled
		mu.Unlock()
		if done {
			return
		}
		if time.Now().After(deadline) {
			t.Fatal("expired entries remained resident without another cache access")
		}
		time.Sleep(time.Millisecond)
	}
}
