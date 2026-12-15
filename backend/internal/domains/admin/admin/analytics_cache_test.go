package admin

import (
	"context"
	"errors"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestMetricsCacheServesAHitWithinTheTTL(t *testing.T) {
	var cache metricsCache[int]
	loads := 0
	load := func() (int, error) { loads++; return 40 + loads, nil }

	for i := 0; i < 3; i++ {
		got, err := cache.get("", time.Minute, load)
		if err != nil || got != 41 {
			t.Fatalf("read %d = %d, %v; want the first load's 41", i, got, err)
		}
	}
	if loads != 1 {
		t.Fatalf("loaded %d times, want 1 for reads inside the TTL", loads)
	}
}

func TestMetricsCacheRefreshesAfterTheTTL(t *testing.T) {
	var cache metricsCache[int]
	loads := 0
	load := func() (int, error) { loads++; return loads, nil }

	if got, _ := cache.get("", time.Minute, load); got != 1 {
		t.Fatalf("first read = %d, want 1", got)
	}
	// Age the entry past the TTL instead of sleeping through it.
	cache.mu.Lock()
	cache.at = time.Now().Add(-time.Minute - time.Second)
	cache.mu.Unlock()

	if got, _ := cache.get("", time.Minute, load); got != 2 {
		t.Fatalf("read after the TTL = %d, want a fresh load (2)", got)
	}
	if got, _ := cache.get("", time.Minute, load); got != 2 || loads != 2 {
		t.Fatalf("read after the refresh = %d with %d loads, want the cached 2 and 2 loads", got, loads)
	}
}

// Several open admin tabs poll together. They must cost one scan, not one each.
func TestMetricsCacheSharesOneLoadAcrossConcurrentCallers(t *testing.T) {
	var cache metricsCache[int]
	var loads atomic.Int32
	started := make(chan struct{})
	release := make(chan struct{})
	load := func() (int, error) {
		if loads.Add(1) == 1 {
			close(started)
		}
		<-release
		return 99, nil
	}

	const callers = 12
	results := make(chan int, callers)
	var wg sync.WaitGroup
	for i := 0; i < callers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			got, err := cache.get("", time.Minute, load)
			if err != nil {
				t.Errorf("get: %v", err)
			}
			results <- got
		}()
	}
	<-started
	// Give the other callers time to arrive and queue behind the load in flight.
	time.Sleep(50 * time.Millisecond)
	close(release)
	wg.Wait()
	close(results)

	if n := loads.Load(); n != 1 {
		t.Fatalf("%d concurrent callers ran %d loads, want 1", callers, n)
	}
	for got := range results {
		if got != 99 {
			t.Fatalf("a caller read %d, want the shared 99", got)
		}
	}
}

// Each caller's load closes over its own request context. When the tab whose
// load is in flight closes, the callers sharing it must not inherit its
// cancellation as their own 503.
func TestMetricsCacheRetriesWhenTheSharedLoadsCallerWentAway(t *testing.T) {
	var cache metricsCache[int]
	started := make(chan struct{})
	release := make(chan struct{})
	leader := func() (int, error) {
		close(started)
		<-release
		return 0, context.Canceled
	}
	follower := func() (int, error) { return 42, nil }

	leaderErr := make(chan error, 1)
	go func() {
		_, err := cache.get("", time.Minute, leader)
		leaderErr <- err
	}()
	<-started
	type result struct {
		v   int
		err error
	}
	followed := make(chan result, 1)
	go func() {
		v, err := cache.get("", time.Minute, follower)
		followed <- result{v, err}
	}()
	// Let the follower queue behind the load in flight.
	time.Sleep(50 * time.Millisecond)
	close(release)

	if err := <-leaderErr; !errors.Is(err, context.Canceled) {
		t.Fatalf("leader err = %v, want its own cancellation", err)
	}
	if got := <-followed; got.err != nil || got.v != 42 {
		t.Fatalf("follower = %d, %v; want its own load's 42", got.v, got.err)
	}
}

// An unreachable database must read as unavailable, and the next poll must try
// again rather than wait out a TTL on a failure.
func TestMetricsCacheDoesNotRememberFailures(t *testing.T) {
	var cache metricsCache[int]
	calls := 0
	boom := errors.New("scan timed out")
	load := func() (int, error) {
		calls++
		if calls == 1 {
			return 0, boom
		}
		return 7, nil
	}
	if _, err := cache.get("", time.Minute, load); !errors.Is(err, boom) {
		t.Fatalf("first read err = %v, want the load failure", err)
	}
	if got, err := cache.get("", time.Minute, load); err != nil || got != 7 {
		t.Fatalf("second read = %d, %v; want a fresh successful load", got, err)
	}
}

func TestMetricsCacheTreatsAnotherKeyAsAMiss(t *testing.T) {
	var cache metricsCache[string]
	period := "2026-09"
	load := func() (string, error) { return "funnel for " + period, nil }

	if got, _ := cache.get("2026-09", time.Hour, load); got != "funnel for 2026-09" {
		t.Fatalf("got %q", got)
	}
	period = "2026-10"
	if got, _ := cache.get("2026-10", time.Hour, load); got != "funnel for 2026-10" {
		t.Fatalf("got %q, want the new period's numbers rather than last month's", got)
	}
}

// The handler's reads go through the caches. A warm cache must answer without
// touching the database, which is what lets a polled dashboard stop scanning:
// the pool here is closed, so any query would fail.
func TestDashboardAnalyticsAreServedFromTheCache(t *testing.T) {
	resetAnalyticsMetricsCaches()
	t.Cleanup(resetAnalyticsMetricsCaches)
	handler := NewHandler(database.NewDB(closedMetricsPool(t)), nil, nil, nil, metricsTestAuth{})
	ctx := context.Background()

	// Cold, both reads reach the (dead) database and fail rather than invent a zero.
	if _, err := handler.acquisitionMetrics(ctx); err == nil {
		t.Fatal("a cold acquisition read succeeded without a database")
	}
	if _, err := handler.walletMetrics(ctx); err == nil {
		t.Fatal("a cold wallet read succeeded without a database")
	}

	acquisitionMetricsCache.mu.Lock()
	acquisitionMetricsCache.key, acquisitionMetricsCache.at, acquisitionMetricsCache.ok =
		"", time.Now(), true
	acquisitionMetricsCache.value = acquisitionMetrics{WindowDays: 90, Activated: 7}
	acquisitionMetricsCache.mu.Unlock()

	period := entitlement.TokenPeriodRef(time.Now().UTC())
	walletMetricsCache.mu.Lock()
	walletMetricsCache.key, walletMetricsCache.at, walletMetricsCache.ok = period, time.Now(), true
	walletMetricsCache.value = walletMetrics{PeriodRef: period, Members: 12, ByAction: []walletSpendByAction{{ActionKey: "code_run"}}}
	walletMetricsCache.mu.Unlock()

	acquisition, err := handler.acquisitionMetrics(ctx)
	if err != nil || acquisition.Activated != 7 {
		t.Fatalf("warm acquisition read = %+v, %v; want the cached value", acquisition, err)
	}
	wallet, err := handler.walletMetrics(ctx)
	if err != nil || wallet.Members != 12 {
		t.Fatalf("warm wallet read = %+v, %v; want the cached value", wallet, err)
	}

	// A caller that edits what it was handed must not edit the cache.
	wallet.ByAction[0].ActionKey = "tampered"
	acquisition.Activated = 0
	again, _ := handler.walletMetrics(ctx)
	if again.ByAction[0].ActionKey != "code_run" {
		t.Fatalf("a caller's edit reached the cached wallet snapshot: %+v", again.ByAction)
	}
	if again2, _ := handler.acquisitionMetrics(ctx); again2.Activated != 7 {
		t.Fatalf("a caller's edit reached the cached acquisition snapshot: %+v", again2)
	}
}

// Last month's funnel must not be served after the period rolls over.
func TestWalletAnalyticsCacheIsScopedToThePeriod(t *testing.T) {
	resetAnalyticsMetricsCaches()
	t.Cleanup(resetAnalyticsMetricsCaches)
	handler := NewHandler(database.NewDB(closedMetricsPool(t)), nil, nil, nil, metricsTestAuth{})

	walletMetricsCache.mu.Lock()
	walletMetricsCache.key, walletMetricsCache.at, walletMetricsCache.ok = "1999-01", time.Now(), true
	walletMetricsCache.value = walletMetrics{PeriodRef: "1999-01", Members: 12}
	walletMetricsCache.mu.Unlock()

	if _, err := handler.walletMetrics(context.Background()); err == nil {
		t.Fatal("a snapshot from another period was served instead of re-reading")
	}
}
