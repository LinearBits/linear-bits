package ttlcache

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
	c := NewWithOptions[string, int](Option{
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
	c := New[string, string](16)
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
	c := New[string, string](8)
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
	c := New[string, int](128)
	c.Set("hot", 42, time.Minute)
	b.ReportAllocs()
	for i := 0; i < b.N; i++ {
		if _, ok := c.Get("hot"); !ok {
			b.Fatal("missing hot key")
		}
	}
}

func TestTTLCacheGetOrLoadDoesNotResurrectInvalidatedEntry(t *testing.T) {
	c := New[string, string](8)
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
	c := New[string, string](8)
	leaderCtx, cancelLeader := context.WithCancel(context.Background())
	started := make(chan struct{})
	release := make(chan struct{})
	var loads atomic.Int32
	loadFn := func(loadCtx context.Context) (string, error) {
		if loads.Add(1) == 1 {
			close(started)
		}
		<-release
		if err := loadCtx.Err(); err != nil {
			return "", err
		}
		return "fresh", nil
	}

	leaderErr := make(chan error, 1)
	go func() {
		_, err := c.GetOrLoad(leaderCtx, "shared-key", "shared-key", func(string) time.Duration { return time.Minute }, loadFn)
		leaderErr <- err
	}()
	<-started

	siblingDone := make(chan string, 1)
	go func() {
		val, err := c.GetOrLoad(context.Background(), "shared-key", "shared-key", func(string) time.Duration { return time.Minute }, loadFn)
		if err != nil {
			t.Errorf("sibling GetOrLoad error: %v", err)
		}
		siblingDone <- val
	}()

	cancelLeader()
	select {
	case err := <-leaderErr:
		if !errors.Is(err, context.Canceled) {
			t.Fatalf("cancelled leader err = %v, want context.Canceled", err)
		}
	case <-time.After(500 * time.Millisecond):
		t.Fatal("cancelled leader remained blocked waiting for singleflight load")
	}

	close(release)
	if got := <-siblingDone; got != "fresh" {
		t.Fatalf("sibling got %q, want fresh", got)
	}
	if got := loads.Load(); got != 1 {
		t.Fatalf("loads = %d, want 1", got)
	}
	if cached, ok := c.Get("shared-key"); !ok || cached != "fresh" {
		t.Fatalf("expected sibling-visible cache entry, got (%q, %v)", cached, ok)
	}
}

func TestTTLCacheGetOrLoadDoesNotResurrectAcrossInvalidateThenClear(t *testing.T) {
	c := New[string, string](8)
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
	c := New[string, int](16)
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

func TestTTLCacheGetOrLoadUnblocksWaitingCallerOnContextCancel(t *testing.T) {
	c := New[string, string](8)
	started := make(chan struct{})
	release := make(chan struct{})
	loadFn := func(context.Context) (string, error) {
		close(started)
		<-release
		return "populated", nil
	}

	leaderDone := make(chan error, 1)
	go func() {
		val, err := c.GetOrLoad(context.Background(), "k", "k", func(string) time.Duration { return time.Minute }, loadFn)
		if err == nil && val != "populated" {
			err = fmt.Errorf("unexpected val %q", val)
		}
		leaderDone <- err
	}()
	<-started

	waiterCtx, cancelWaiter := context.WithCancel(context.Background())
	waiterDone := make(chan error, 1)
	go func() {
		_, err := c.GetOrLoad(waiterCtx, "k", "k", func(string) time.Duration { return time.Minute }, loadFn)
		waiterDone <- err
	}()

	// Give the waiting caller a moment to enter singleflight wait, then cancel it.
	time.Sleep(15 * time.Millisecond)
	cancelWaiter()

	select {
	case err := <-waiterDone:
		if !errors.Is(err, context.Canceled) {
			t.Fatalf("waiter err = %v, want context.Canceled", err)
		}
	case <-time.After(500 * time.Millisecond):
		t.Fatal("waiting caller blocked past ctx.Done()")
	}

	close(release)
	if err := <-leaderDone; err != nil {
		t.Fatalf("leader GetOrLoad error: %v", err)
	}
	if cached, ok := c.Get("k"); !ok || cached != "populated" {
		t.Fatalf("expected leader to populate cache, got (%q, %v)", cached, ok)
	}
}

func TestTTLCacheGetOrLoadAttachesBoundedDeadlineToLoadCtx(t *testing.T) {
	c := New[string, string](8)

	// 1. Background context (no caller deadline) still gets a bounded load deadline.
	var bgHasDeadline bool
	var bgRemaining time.Duration
	_, err := c.GetOrLoad(
		context.Background(),
		"bg",
		"bg",
		func(string) time.Duration { return time.Minute },
		func(loadCtx context.Context) (string, error) {
			var dl time.Time
			dl, bgHasDeadline = loadCtx.Deadline()
			if bgHasDeadline {
				bgRemaining = time.Until(dl)
			}
			return "ok", nil
		},
	)
	if err != nil {
		t.Fatalf("GetOrLoad(bg) error: %v", err)
	}
	if !bgHasDeadline || bgRemaining <= 0 || bgRemaining > defaultSingleflightLoadTimeout+time.Second {
		t.Fatalf("expected bounded deadline on background loadCtx, hasDeadline=%v remaining=%v", bgHasDeadline, bgRemaining)
	}

	// 2. Caller deadline between floor and cap is preserved.
	callerCtx, cancel := context.WithTimeout(context.Background(), 12*time.Second)
	defer cancel()
	var midHasDeadline bool
	var midRemaining time.Duration
	_, err = c.GetOrLoad(
		callerCtx,
		"mid",
		"mid",
		func(string) time.Duration { return time.Minute },
		func(loadCtx context.Context) (string, error) {
			var dl time.Time
			dl, midHasDeadline = loadCtx.Deadline()
			if midHasDeadline {
				midRemaining = time.Until(dl)
			}
			return "ok", nil
		},
	)
	if err != nil {
		t.Fatalf("GetOrLoad(mid) error: %v", err)
	}
	if !midHasDeadline || midRemaining < 9*time.Second || midRemaining > 13*time.Second {
		t.Fatalf("expected ~12s deadline preserved on loadCtx, hasDeadline=%v remaining=%v", midHasDeadline, midRemaining)
	}
}

func TestTTLCacheGetAtSetAtAndDeleteWhere(t *testing.T) {
	var zero TTLCache[string, int]
	zero.DeleteWhere(func(string, int) bool { return true })
	t0 := time.Unix(2000, 0)
	c := New[string, int](2)
	c.SetAt(t0, "a", 1, 10*time.Second)
	c.SetAt(t0, "b", 2, 20*time.Second)
	if v, ok := c.GetAt(t0.Add(5*time.Second), "a"); !ok || v != 1 {
		t.Fatalf("GetAt hit = (%d, %v), want (1, true)", v, ok)
	}
	if _, ok := c.GetAt(t0.Add(10*time.Second), "a"); ok {
		t.Fatal("expected a to expire exactly at t0+10s")
	}
	if v, ok := c.GetAt(t0.Add(15*time.Second), "b"); !ok || v != 2 {
		t.Fatalf("expected b alive at t0+15s, got (%d, %v)", v, ok)
	}
	c.SetAt(t0.Add(15*time.Second), "c", 3, 10*time.Second)
	c.DeleteWhere(func(k string, v int) bool { return k == "b" || v == 99 })
	if _, ok := c.GetAt(t0.Add(16*time.Second), "b"); ok {
		t.Fatal("expected b removed by DeleteWhere")
	}
	if v, ok := c.GetAt(t0.Add(16*time.Second), "c"); !ok || v != 3 {
		t.Fatalf("expected c preserved, got (%d, %v)", v, ok)
	}
	c.SetAt(t0.Add(16*time.Second), "c", 0, 0)
	if _, ok := c.GetAt(t0.Add(16*time.Second), "c"); ok {
		t.Fatal("expected non-positive TTL in SetAt to delete key")
	}
}
