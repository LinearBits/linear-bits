package auth

import (
	"fmt"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func storeTestProfile(c *authProfileCache, pid string, p *identitykit.Profile, epoch int) bool {
	load := c.beginLoad(pid)
	defer c.endLoad(pid, load)
	return c.put(pid, p, epoch, load)
}

func TestAuthProfileCacheRoundTripAndExpiry(t *testing.T) {
	c := newAuthProfileCache()
	t.Cleanup(c.close)
	p := &identitykit.Profile{ID: "pid-1", PlanID: "free"}
	storeTestProfile(c, "pid-1", p, 3)
	ent, ok := c.get("pid-1")
	if !ok || ent.epoch != 3 || ent.profile.ID != "pid-1" {
		t.Fatalf("cache miss after put: ok=%v ent=%+v", ok, ent)
	}
	c.invalidate("pid-1")
	if _, ok := c.get("pid-1"); ok {
		t.Fatal("expected miss after invalidate")
	}

	storeTestProfile(c, "pid-2", p, 1)
	// Force expiry.
	c.mu.Lock()
	ent = c.byPID["pid-2"]
	ent.expiresAt = time.Now().Add(-time.Second)
	c.byPID["pid-2"] = ent
	c.mu.Unlock()
	if _, ok := c.get("pid-2"); ok {
		t.Fatal("expected miss after TTL expiry")
	}
}

func TestAuthProfileCacheNilSafe(t *testing.T) {
	var c *authProfileCache
	if _, ok := c.get("x"); ok {
		t.Fatal("nil cache get should miss")
	}
	storeTestProfile(c, "x", &identitykit.Profile{ID: "x"}, 1)
	c.invalidate("x")
}

func TestAuthProfileCacheBoundedEvictionKeepsLiveEntries(t *testing.T) {
	c := newAuthProfileCache()
	t.Cleanup(c.close)
	p := &identitykit.Profile{ID: "x"}
	for i := 0; i < authCacheMaxEntries; i++ {
		storeTestProfile(c, fmt.Sprintf("pid-%d", i), p, 1)
	}
	// Refresh the first profile, so the second one is now the earliest to expire.
	storeTestProfile(c, "pid-0", p, 2)
	c.mu.Lock()
	ent := c.byPID["pid-1"]
	ent.expiresAt = time.Now().Add(-time.Second)
	c.byPID["pid-1"] = ent
	c.mu.Unlock()
	storeTestProfile(c, "new-1", p, 1)
	if _, exists := c.byPID["pid-1"]; exists {
		t.Fatal("earliest expiry remained in the full cache")
	}
	if _, ok := c.get("pid-0"); !ok {
		t.Fatal("live entry evicted while an expired one was available")
	}
	if len(c.byPID) != authCacheMaxEntries {
		t.Fatalf("len = %d, want %d", len(c.byPID), authCacheMaxEntries)
	}
	// No expired entries left: the soonest-expiring single entry goes.
	storeTestProfile(c, "new-2", p, 1)
	if _, ok := c.get("pid-2"); ok {
		t.Fatal("earliest live entry survived capacity eviction")
	}
	if len(c.byPID) != authCacheMaxEntries {
		t.Fatalf("len = %d after full insert, want %d", len(c.byPID), authCacheMaxEntries)
	}
	if _, ok := c.get("new-2"); !ok {
		t.Fatal("new entry missing")
	}
}

func TestAuthProfileCachePrunesExpiredEntriesWhileIdle(t *testing.T) {
	c := newAuthProfileCache()
	t.Cleanup(c.close)
	storeTestProfile(c, "idle", &identitykit.Profile{ID: "idle"}, 1)

	c.mu.Lock()
	entry := c.byPID["idle"]
	entry.expiresAt = time.Now().Add(-time.Second)
	c.byPID["idle"] = entry
	timer := c.pruneTimer
	c.mu.Unlock()
	if timer == nil {
		t.Fatal("idle cache has no expiry timer")
	}
	timer.Reset(time.Millisecond)

	deadline := time.Now().Add(time.Second)
	for {
		c.mu.Lock()
		remaining := len(c.byPID)
		c.mu.Unlock()
		if remaining == 0 {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("expired profile remained in the idle cache")
		}
		time.Sleep(5 * time.Millisecond)
	}

	storeTestProfile(c, "next", &identitykit.Profile{ID: "next"}, 1)
	c.close()
	if _, ok := c.get("next"); ok {
		t.Fatal("closed cache retained a profile")
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.pruneTimer != nil || c.byPID != nil {
		t.Fatal("closed cache retained its timer or profile map")
	}
}

func TestAuthProfileCacheRejectsReadsStartedBeforeInvalidation(t *testing.T) {
	c := newAuthProfileCache()
	t.Cleanup(c.close)
	p := &identitykit.Profile{ID: "changed"}
	revision := c.beginLoad(p.ID)
	defer c.endLoad(p.ID, revision)
	c.invalidate(p.ID)
	if c.put(p.ID, p, 1, revision) {
		t.Fatal("a superseded profile read populated the cache")
	}
	if !storeTestProfile(c, p.ID, p, 2) {
		t.Fatal("a current profile read could not populate the cache")
	}
	entry, ok := c.get(p.ID)
	if !ok || entry.epoch != 2 {
		t.Fatalf("cached revision = %d, found = %v", entry.epoch, ok)
	}
}

func TestAuthProfileLoadsAreIsolatedByAccount(t *testing.T) {
	c := newAuthProfileCache()
	t.Cleanup(c.close)
	p := &identitykit.Profile{ID: "reading"}
	first := c.beginLoad(p.ID)
	second := c.beginLoad(p.ID)
	c.invalidate("other-account")
	c.endLoad(p.ID, first)
	if !c.put(p.ID, p, 4, second) {
		t.Fatal("an unrelated account or completed sibling read invalidated the profile")
	}
	c.invalidate(p.ID)
	fresh := c.beginLoad(p.ID)
	c.endLoad(p.ID, second)
	if !c.put(p.ID, p, 5, fresh) {
		t.Fatal("finishing a superseded read removed the current load")
	}
	c.endLoad(p.ID, fresh)
	if len(c.loads) != 0 {
		t.Fatal("completed profile reads retained bookkeeping")
	}
}
