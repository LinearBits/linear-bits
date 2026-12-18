package entitlement

import (
	"fmt"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// The cache used to empty itself at the cap. These tests pin the property that
// replaced it: making room must never cost every user their entry at once,
// because that converts a full cache into a simultaneous DB stampede.

func TestPrunePrefersExpiredEntries(t *testing.T) {
	now := time.Now()
	cache := map[string]resolveCacheEntry{}
	for i := 0; i < 100; i++ {
		cache[fmt.Sprintf("expired-%d", i)] = resolveCacheEntry{expiresAt: now.Add(-time.Minute)}
	}
	for i := 0; i < 100; i++ {
		cache[fmt.Sprintf("live-%d", i)] = resolveCacheEntry{expiresAt: now.Add(time.Minute)}
	}

	pruneResolveCacheLocked(cache, now)

	if len(cache) != 100 {
		t.Fatalf("cache has %d entries, want the 100 live ones", len(cache))
	}
	for key := range cache {
		if key[:4] == "expi" {
			t.Fatalf("an expired entry survived: %s", key)
		}
	}
}

func TestPruneKeepsMostOfTheCacheWhenEverythingIsLive(t *testing.T) {
	now := time.Now()
	cache := map[string]resolveCacheEntry{}
	for i := 0; i < resolveCacheMaxEntries; i++ {
		// Staggered deadlines so "closest to expiring" is well defined.
		cache[fmt.Sprintf("live-%d", i)] = resolveCacheEntry{
			expiresAt: now.Add(time.Duration(i) * time.Millisecond),
		}
	}

	pruneResolveCacheLocked(cache, now)

	target := resolveCacheMaxEntries - resolveCacheMaxEntries/4
	if len(cache) > target {
		t.Fatalf("prune left %d entries, want at most %d", len(cache), target)
	}
	// The point of the change: a prune is an eviction, not a flush.
	if len(cache) < target/2 {
		t.Fatalf("prune dropped the cache to %d entries — that is close to the "+
			"flush behaviour it replaced", len(cache))
	}
}

func TestPruneIsANoOpBelowTheTarget(t *testing.T) {
	now := time.Now()
	cache := map[string]resolveCacheEntry{
		"a": {expiresAt: now.Add(time.Minute)},
		"b": {expiresAt: now.Add(time.Minute)},
	}
	pruneResolveCacheLocked(cache, now)
	if len(cache) != 2 {
		t.Fatalf("prune evicted %d of 2 live entries below the cap", 2-len(cache))
	}
}

func TestIdleResolveCacheReleasesExpiredEntries(t *testing.T) {
	cache := make(map[string]resolveCacheEntry, 1000)
	for i := 0; i < 1000; i++ {
		cache[fmt.Sprintf("expired-%d", i)] = resolveCacheEntry{
			expiresAt: time.Now().Add(-time.Second),
			resolved:  &entitlementkit.Resolved{Flags: map[string]bool{entitlementkit.FlagLearn: true}},
		}
	}
	engine := &Engine{resolveCache: cache}
	engine.resolveCacheMu.Lock()
	engine.scheduleResolvePruneLocked()
	engine.resolveCacheMu.Unlock()

	deadline := time.After(2 * time.Second)
	tick := time.NewTicker(10 * time.Millisecond)
	defer tick.Stop()
	for {
		engine.resolveCacheMu.Lock()
		released := engine.resolveCache == nil && !engine.resolvePruneScheduled
		engine.resolveCacheMu.Unlock()
		if released {
			return
		}
		select {
		case <-tick.C:
		case <-deadline:
			t.Fatal("expired entries stayed resident without cache traffic")
		}
	}
}

// A comp ending in 10s cached a Pro resolve for the full 45s TTL, so the
// account kept Pro for 35s after the comp ended.
func TestResolveCacheEntryEndsAtThePeriodEnd(t *testing.T) {
	e := &Engine{resolveCache: map[string]resolveCacheEntry{}}
	end := time.Now().Add(10 * time.Second)
	opts := entitlementkit.ResolveOptions{ProfileID: "p1", PlanID: "pro", SubscriptionStatus: "comp", CurrentPeriodEnd: &end}
	if stored, _ := e.storeResolve(opts, &entitlementkit.Resolved{EffectivePlan: "pro"}, e.resolveEpoch); !stored {
		t.Fatal("store refused")
	}
	if got := e.resolveCache[resolveCacheKey(opts)].expiresAt; got.After(end) {
		t.Fatalf("entry expires %v, after the period end %v", got, end)
	}
}

func TestPruneExpiredReturnsEarliestSurvivingExpiryInSinglePass(t *testing.T) {
	now := time.Now()
	early := now.Add(12 * time.Second)
	late := now.Add(40 * time.Second)
	cache := map[string]resolveCacheEntry{
		"expired": {expiresAt: now.Add(-time.Second)},
		"late":    {expiresAt: late},
		"early":   {expiresAt: early},
	}
	next := pruneExpiredResolveCacheLocked(cache, now)
	if len(cache) != 2 {
		t.Fatalf("cache len = %d, want 2", len(cache))
	}
	if !next.Equal(early) {
		t.Fatalf("next expiry = %v, want %v", next, early)
	}
}
