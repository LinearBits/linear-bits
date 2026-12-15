package cache

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestTTLCacheEvictsExpiredAndBoundedLRU(t *testing.T) {
	now := time.Unix(1000, 0)
	c := NewTTLCacheWithOptions[string, int](Option{
		MaxEntries: 2,
		Now:        func() time.Time { return now },
	})
	c.Set("a", 1, 10*time.Second)
	c.Set("b", 2, 10*time.Second)
	if v, ok := c.Get("a"); !ok || v != 1 {
		t.Fatalf("expected hit for a, got (%d, %v)", v, ok)
	}
	// Inserting c must evict least-recently-used key "b" (since "a" was touched by Get).
	c.Set("c", 3, 10*time.Second)
	if _, ok := c.Get("b"); ok {
		t.Fatal("expected b to be LRU-evicted")
	}
	if c.Len() != 2 {
		t.Fatalf("expected Len=2, got %d", c.Len())
	}
	now = now.Add(11 * time.Second)
	if _, ok := c.Get("a"); ok {
		t.Fatal("expected a to expire after TTL")
	}
	if c.Len() != 0 {
		t.Fatalf("expected Len=0 after expiry, got %d", c.Len())
	}
}

func TestTTLCacheGetOrLoadCoalescesWithoutHoldingLockAcrossIO(t *testing.T) {
	c := NewTTLCache[string, string](16)
	var loads atomic.Int32
	started := make(chan struct{})
	release := make(chan struct{})

	var wg sync.WaitGroup
	results := make([]string, 4)
	errs := make([]error, 4)
	for i := 0; i < 4; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			results[idx], errs[idx] = c.GetOrLoad(
				context.Background(),
				"slow-key",
				"slow-key",
				func(string) time.Duration { return time.Minute },
				func(context.Context) (string, error) {
					if loads.Add(1) == 1 {
						close(started)
					}
					<-release
					return "loaded", nil
				},
			)
		}(i)
	}

	<-started
	// Unrelated key must remain readable/writable while slow-key loads.
	c.Set("fast-key", "fast", time.Minute)
	if v, ok := c.Get("fast-key"); !ok || v != "fast" {
		t.Fatalf("cache blocked on unrelated key: (%q, %v)", v, ok)
	}
	close(release)
	wg.Wait()

	if got := loads.Load(); got != 1 {
		t.Fatalf("expected 1 singleflight load, got %d", got)
	}
	for i := range results {
		if errs[i] != nil || results[i] != "loaded" {
			t.Fatalf("unexpected result[%d] = (%q, %v)", i, results[i], errs[i])
		}
	}
}

func TestTTLCacheDoesNotCacheErrors(t *testing.T) {
	c := NewTTLCache[string, string](8)
	sentinel := errors.New("boom")
	_, err := c.GetOrLoad(
		context.Background(),
		"k",
		"k",
		func(string) time.Duration { return time.Minute },
		func(context.Context) (string, error) { return "", sentinel },
	)
	if !errors.Is(err, sentinel) {
		t.Fatalf("expected sentinel error, got %v", err)
	}
	if c.Len() != 0 {
		t.Fatalf("expected error not to be cached, got Len=%d", c.Len())
	}
}

func BenchmarkTTLCacheGet(b *testing.B) {
	c := NewTTLCache[string, int](128)
	c.Set("hot", 42, time.Minute)
	b.ReportAllocs()
	for i := 0; i < b.N; i++ {
		if _, ok := c.Get("hot"); !ok {
			b.Fatal("missing hot key")
		}
	}
}

func TestTTLCacheGetOrLoadDoesNotResurrectInvalidatedEntry(t *testing.T) {
	c := NewTTLCache[string, string](8)
	started := make(chan struct{})
	release := make(chan struct{})
	done := make(chan error, 1)

	go func() {
		_, err := c.GetOrLoad(
			context.Background(),
			"stale-key",
			"stale-key",
			func(string) time.Duration { return time.Minute },
			func(context.Context) (string, error) {
				close(started)
				<-release
				return "stale-value", nil
			},
		)
		done <- err
	}()

	<-started
	c.Invalidate("stale-key")
	close(release)
	if err := <-done; err != nil {
		t.Fatalf("GetOrLoad error: %v", err)
	}
	if v, ok := c.Get("stale-key"); ok {
		t.Fatalf("stale value %q resurrected after Invalidate", v)
	}
}

func TestTTLCacheGetOrLoadCachesEvenWhenLeaderCancels(t *testing.T) {
	c := NewTTLCache[string, string](8)
	leaderCtx, cancelLeader := context.WithCancel(context.Background())
	val, err := c.GetOrLoad(
		leaderCtx,
		"shared-key",
		"shared-key",
		func(string) time.Duration { return time.Minute },
		func(context.Context) (string, error) {
			cancelLeader()
			return "fresh", nil
		},
	)
	if err != nil || val != "fresh" {
		t.Fatalf("GetOrLoad = (%q, %v), want (fresh, nil)", val, err)
	}
	if cached, ok := c.Get("shared-key"); !ok || cached != "fresh" {
		t.Fatalf("expected sibling-visible cache entry, got (%q, %v)", cached, ok)
	}
}

func TestTTLCacheGetOrLoadDoesNotResurrectAcrossInvalidateThenClear(t *testing.T) {
	c := NewTTLCache[string, string](8)
	c.Invalidate("k")
	_, err := c.GetOrLoad(
		context.Background(),
		"k",
		"k",
		func(string) time.Duration { return time.Minute },
		func(context.Context) (string, error) {
			c.Clear()
			return "stale", nil
		},
	)
	if err != nil {
		t.Fatalf("GetOrLoad error: %v", err)
	}
	if v, ok := c.Get("k"); ok {
		t.Fatalf("stale value %q cached after a Clear during its load", v)
	}
}

// Regression test (F017): epochs map must never grow unboundedly across
// Set, Invalidate, GetOrLoad, and LRU evictions.
func TestTTLCacheEpochsStayBoundedAcrossEvictions(t *testing.T) {
	c := NewTTLCache[string, int](16)
	for i := 0; i < 500; i++ {
		key := fmt.Sprintf("key-%d", i)
		c.Set(key, i, time.Minute)
		if i%3 == 0 {
			c.Invalidate(key)
		}
		if i%5 == 0 {
			_, err := c.GetOrLoad(
				context.Background(),
				key,
				key,
				func(int) time.Duration { return time.Minute },
				func(context.Context) (int, error) {
					c.Invalidate(key)
					return i, nil
				},
			)
			if err != nil {
				t.Fatalf("GetOrLoad(%s): %v", key, err)
			}
		}
	}
	c.mu.Lock()
	epochsLen := len(c.epochs)
	inflightLen := len(c.inflight)
	itemsLen := len(c.items)
	c.mu.Unlock()
	if itemsLen > 16 {
		t.Fatalf("items len = %d, want <= 16", itemsLen)
	}
	if epochsLen != 0 || inflightLen != 0 {
		t.Fatalf("idle cache retained epochs=%d inflight=%d, want 0", epochsLen, inflightLen)
	}
}
