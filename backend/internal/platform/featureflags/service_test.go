package featureflags

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"testing"
	"time"
)

// newFailingReadService builds a Service whose override read is scripted by the
// test. The pool stays nil: Snapshot only reaches the pool through `read`.
func newTestService(read func(context.Context) (map[Key]Override, error)) *Service {
	return &Service{read: read, capabilities: map[Key]bool{}}
}

// expireCache backdates the load stamp so the next Snapshot re-reads without the
// test sleeping out a real 2s TTL.
func expireCache(s *Service) {
	s.mu.Lock()
	s.cacheLoaded = s.cacheLoaded.Add(-cacheTTL - time.Second)
	s.mu.Unlock()
}

func TestSnapshotNegativeCachesAWarmCacheReadFailure(t *testing.T) {
	var mu sync.Mutex
	reads := 0
	fail := false
	service := newTestService(func(context.Context) (map[Key]Override, error) {
		mu.Lock()
		defer mu.Unlock()
		reads++
		if fail {
			return nil, errors.New("pool exhausted")
		}
		return map[Key]Override{Tech: {Key: Tech, Enabled: true, Version: 1}}, nil
	})

	if state, _ := service.Snapshot(context.Background()).State(Tech); !state.Effective {
		t.Fatalf("warm-up snapshot should honour the override: %+v", state)
	}
	expireCache(service)
	mu.Lock()
	fail = true
	mu.Unlock()

	for i := 0; i < 5; i++ {
		snapshot := service.Snapshot(context.Background())
		if !snapshot.StoreDegraded {
			t.Fatalf("call %d reported a current snapshot while the store was unreadable", i)
		}
		// The last-known availability is what the cached flag values were
		// resolved against, so it must stay true while the values do.
		if !snapshot.StoreAvailable {
			t.Fatalf("call %d dropped the last-known store availability", i)
		}
		if state, _ := snapshot.State(Tech); !state.Effective {
			t.Fatalf("call %d lost the last-known override: %+v", i, state)
		}
	}

	mu.Lock()
	got := reads
	mu.Unlock()
	// One warm-up read plus exactly one failed read: the 2s rate limiter in
	// front of an unhealthy database must not disappear when it is needed most.
	if got != 2 {
		t.Fatalf("readOverrides attempts = %d, want 2 (one success + one failure per TTL window)", got)
	}
}

func TestSnapshotNegativeCachesAColdCacheReadFailure(t *testing.T) {
	var mu sync.Mutex
	reads := 0
	service := newTestService(func(context.Context) (map[Key]Override, error) {
		mu.Lock()
		defer mu.Unlock()
		reads++
		return nil, errors.New("pool exhausted")
	})

	for i := 0; i < 5; i++ {
		snapshot := service.Snapshot(context.Background())
		if !snapshot.StoreDegraded {
			t.Fatalf("call %d reported a current snapshot while the store was unreadable", i)
		}
		if snapshot.StoreAvailable {
			t.Fatalf("call %d reported healthy storage with no snapshot to fall back on", i)
		}
		if state, _ := snapshot.State(Tech); state.Effective {
			t.Fatalf("call %d left a fail-closed flag on: %+v", i, state)
		}
	}

	mu.Lock()
	got := reads
	mu.Unlock()
	if got != 1 {
		t.Fatalf("readOverrides attempts = %d, want 1 per TTL window", got)
	}
}

func TestSnapshotClearsDegradedAfterTheStoreRecovers(t *testing.T) {
	var mu sync.Mutex
	fail := true
	enabled := false
	service := newTestService(func(context.Context) (map[Key]Override, error) {
		mu.Lock()
		defer mu.Unlock()
		if fail {
			return nil, errors.New("pool exhausted")
		}
		return map[Key]Override{Tech: {Key: Tech, Enabled: enabled, Version: 1}}, nil
	})

	if !service.Snapshot(context.Background()).StoreDegraded {
		t.Fatal("first failed read must report degraded storage")
	}
	mu.Lock()
	fail, enabled = false, true
	mu.Unlock()
	expireCache(service)

	snapshot := service.Snapshot(context.Background())
	// The negative cache must expire like any other: a sticky degraded flag
	// would freeze the control plane on the values from the outage.
	if snapshot.StoreDegraded || !snapshot.StoreAvailable {
		t.Fatalf("recovered snapshot still degraded: degraded=%v available=%v",
			snapshot.StoreDegraded, snapshot.StoreAvailable)
	}
	if state, _ := snapshot.State(Tech); !state.Effective {
		t.Fatalf("recovered snapshot did not pick up the override: %+v", state)
	}
}

func TestSnapshotDoesNotNegativeCachePastAnInvalidate(t *testing.T) {
	var mu sync.Mutex
	reads := 0
	service := newTestService(nil)
	service.read = func(context.Context) (map[Key]Override, error) {
		mu.Lock()
		reads++
		mu.Unlock()
		// An operator publishes while this read is in flight and then it fails.
		service.Invalidate()
		return nil, errors.New("pool exhausted")
	}

	service.Snapshot(context.Background())
	service.Snapshot(context.Background())

	mu.Lock()
	got := reads
	mu.Unlock()
	// A change we could not read must not be papered over by caching the
	// snapshot that predates it: the next caller has to try again.
	if got != 2 {
		t.Fatalf("readOverrides attempts = %d, want 2 (an invalidation must not be negative-cached)", got)
	}
}

// Run with -race. Snapshot publishes an immutable *Snapshot under the write
// lock and every reader clones it, so concurrent capability writes, publishes
// and reads must not race. Every reader also asserts that what it was handed is
// a whole, self-consistent snapshot: a torn clone or a half-built fallback
// would surface here as a short flag list or a State/PublicFlags disagreement,
// not merely as whatever -race happens to catch.
func TestSnapshotConcurrentReadersWritersAreRaceFree(t *testing.T) {
	calls := 0
	var callsMu sync.Mutex
	service := newTestService(func(context.Context) (map[Key]Override, error) {
		callsMu.Lock()
		calls++
		odd := calls%2 == 1
		callsMu.Unlock()
		if odd {
			return nil, errors.New("pool exhausted")
		}
		return map[Key]Override{Tech: {Key: Tech, Enabled: true, Version: 1}}, nil
	})

	var wg sync.WaitGroup
	for i := 0; i < 8; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			for j := 0; j < 50; j++ {
				switch i % 4 {
				case 0:
					snapshot := service.Snapshot(context.Background())
					if len(snapshot.Flags) != len(definitions) || snapshot.ETag == "" {
						t.Errorf("goroutine %d got a partial snapshot: flags=%d etag=%q",
							i, len(snapshot.Flags), snapshot.ETag)
					}
					state, ok := snapshot.State(Tech)
					if !ok || snapshot.PublicFlags()[string(Tech)] != state.Effective {
						t.Errorf("goroutine %d got an inconsistent snapshot: ok=%v state=%+v public=%v",
							i, ok, state, snapshot.PublicFlags()[string(Tech)])
					}
				case 1:
					service.FeatureEnabled(context.Background(), Tech)
				case 2:
					service.UpdateCapability(RunAttestation, j%2 == 0)
				default:
					service.Invalidate()
				}
			}
		}(i)
	}
	wg.Wait()
}

// cacheState reports the shared cache fields a poisoned read would stamp.
func cacheState(s *Service) (cached *Snapshot, loaded time.Time) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.cache, s.cacheLoaded
}

func TestSnapshotIgnoresACallerCancellationOnAColdCache(t *testing.T) {
	var mu sync.Mutex
	reads := 0
	service := newTestService(func(ctx context.Context) (map[Key]Override, error) {
		mu.Lock()
		reads++
		mu.Unlock()
		if err := ctx.Err(); err != nil {
			// pgx surfaces a cancelled request context wrapped like this.
			return nil, fmt.Errorf("query feature_flag_overrides: %w", err)
		}
		return map[Key]Override{
			Tech:      {Key: Tech, Enabled: true, Version: 1},
			Interview: {Key: Interview, Enabled: false, Version: 1},
		}, nil
	})

	cancelled, cancel := context.WithCancel(context.Background())
	cancel()
	abandoned := service.Snapshot(cancelled)

	// A learner closing a tab mid-request says nothing about the store.
	if abandoned.StoreDegraded {
		t.Error("a cancelled caller reported degraded storage")
	}
	if cached, loaded := cacheState(service); cached != nil || !loaded.IsZero() {
		t.Errorf("a cancelled caller wrote shared cache state: cached=%v loaded=%v", cached != nil, loaded)
	}

	healthy := service.Snapshot(context.Background())
	if healthy.StoreDegraded || !healthy.StoreAvailable {
		t.Errorf("healthy caller served a poisoned snapshot: degraded=%v available=%v",
			healthy.StoreDegraded, healthy.StoreAvailable)
	}
	if state, _ := healthy.State(Tech); !state.Effective || state.Source != "override" {
		t.Errorf("healthy caller lost the published override: %+v", state)
	}
	// The kill-switch case: a fail-open, default-on flag an operator just
	// turned off must not come back on because someone else cancelled.
	if service.FeatureEnabled(context.Background(), Interview) {
		t.Error("a killed flag is live again after one cancelled request")
	}

	mu.Lock()
	got := reads
	mu.Unlock()
	// The already-cancelled caller does not query at all; the healthy caller
	// runs its own read rather than being served a cancelled one.
	if got != 1 {
		t.Errorf("readOverrides attempts = %d, want 1 (only the healthy caller's own read)", got)
	}
}

func TestSnapshotIgnoresACallerCancellationOnAWarmCache(t *testing.T) {
	var mu sync.Mutex
	reads := 0
	service := newTestService(func(ctx context.Context) (map[Key]Override, error) {
		mu.Lock()
		reads++
		mu.Unlock()
		if err := ctx.Err(); err != nil {
			return nil, fmt.Errorf("query feature_flag_overrides: %w", err)
		}
		return map[Key]Override{Tech: {Key: Tech, Enabled: true, Version: 1}}, nil
	})

	service.Snapshot(context.Background())
	expireCache(service)
	_, loadedBefore := cacheState(service)

	deadline, cancelDeadline := context.WithDeadline(context.Background(), time.Now().Add(-time.Second))
	defer cancelDeadline()
	abandoned := service.Snapshot(deadline)
	if abandoned.StoreDegraded {
		t.Error("a timed-out caller marked a healthy store degraded")
	}
	if state, _ := abandoned.State(Tech); !state.Effective {
		t.Errorf("a timed-out caller lost the last-known override: %+v", state)
	}

	cached, loadedAfter := cacheState(service)
	if cached != nil && cached.StoreDegraded {
		t.Error("a timed-out caller stamped the degraded marker on the shared cache")
	}
	if !loadedAfter.Equal(loadedBefore) {
		t.Errorf("a timed-out caller refreshed the failure TTL: before=%v after=%v", loadedBefore, loadedAfter)
	}

	healthy := service.Snapshot(context.Background())
	if healthy.StoreDegraded || !healthy.StoreAvailable {
		t.Errorf("healthy caller served a poisoned snapshot: degraded=%v available=%v",
			healthy.StoreDegraded, healthy.StoreAvailable)
	}
	if state, _ := healthy.State(Tech); !state.Effective {
		t.Errorf("healthy caller lost the override after a timed-out request: %+v", state)
	}
}

func TestSnapshotCollapsesConcurrentColdReads(t *testing.T) {
	var mu sync.Mutex
	reads := 0
	release := make(chan struct{})
	service := newTestService(func(context.Context) (map[Key]Override, error) {
		mu.Lock()
		reads++
		mu.Unlock()
		<-release
		return map[Key]Override{Tech: {Key: Tech, Enabled: true, Version: 1}}, nil
	})

	snapshots := make(chan Snapshot, 8)
	var wg sync.WaitGroup
	for range 8 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			snapshot := service.sharedSnapshot(context.Background())
			snapshots <- snapshot
			if gate, _ := snapshot.State(Tech); !gate.Effective {
				t.Error("override not honoured")
			}
		}()
	}
	// Let every caller reach the read before it completes.
	time.Sleep(50 * time.Millisecond)
	close(release)
	wg.Wait()
	close(snapshots)
	first := <-snapshots
	for snapshot := range snapshots {
		if &first.Flags[0] != &snapshot.Flags[0] {
			t.Fatal("cold callers independently rebuilt the same full catalog")
		}
	}

	mu.Lock()
	defer mu.Unlock()
	if reads != 1 {
		t.Fatalf("override reads = %d for 8 concurrent cold callers, want 1", reads)
	}
}

// A caller that joins another request's in-flight read must not inherit that
// request's cancellation: before the shared read, a healthy caller always ran
// its own query, and right after an Invalidate there is no last-known snapshot
// to fall back on, so inheriting it served the fail-closed defaults.
func TestSnapshotWaiterSurvivesTheLeadersCancellation(t *testing.T) {
	started := make(chan struct{})
	var once sync.Once
	service := newTestService(func(ctx context.Context) (map[Key]Override, error) {
		once.Do(func() { close(started) })
		select {
		case <-ctx.Done():
			return nil, fmt.Errorf("query feature_flag_overrides: %w", ctx.Err())
		case <-time.After(100 * time.Millisecond):
			return map[Key]Override{Tech: {Key: Tech, Enabled: true, Version: 1}}, nil
		}
	})
	service.Invalidate()

	leaderCtx, cancelLeader := context.WithCancel(context.Background())
	leaderDone := make(chan struct{})
	go func() {
		defer close(leaderDone)
		service.Snapshot(leaderCtx)
	}()
	<-started

	waiter := make(chan bool, 1)
	go func() { waiter <- service.FeatureEnabled(context.Background(), Tech) }()
	time.Sleep(20 * time.Millisecond) // let the waiter join the flight
	cancelLeader()
	<-leaderDone

	if !<-waiter {
		t.Fatal("a healthy caller lost the override because the read it joined was cancelled by another request")
	}
}

// A reset keeps its row as a tombstone (migration 261) so the version keeps
// counting. Everything but that version must read exactly like a flag that was
// never overridden — the public verdict, the console's "stored override" line,
// and the reason/timestamp an operator would otherwise read as a live choice.
func TestSnapshotReadsAResetTombstoneAsTheDefault(t *testing.T) {
	def, _ := DefinitionFor(Scenes)
	when := time.Date(2026, 10, 11, 9, 0, 0, 0, time.UTC)
	snapshot := buildSnapshot(map[Key]Override{
		Scenes: {Key: Scenes, Enabled: !def.DefaultEnabled, Reset: true, Version: 4, Reason: "reset", UpdatedAt: when},
	}, nil, true)
	state, ok := snapshot.State(Scenes)
	if !ok {
		t.Fatal("scenes missing from the snapshot")
	}
	if state.Overridden || state.Source != "default" || state.Enabled != def.DefaultEnabled {
		t.Fatalf("tombstone did not resolve to the default: %+v", state)
	}
	if state.Version != 4 {
		t.Fatalf("version = %d, want the tombstone's 4 so a change quotes it", state.Version)
	}
	if state.Reason != "" || !state.UpdatedAt.IsZero() || state.UpdatedBy != nil {
		t.Fatalf("tombstone leaked override metadata: %+v", state)
	}
	if snapshot.PublicFlags()[string(Scenes)] != buildSnapshot(nil, nil, true).PublicFlags()[string(Scenes)] {
		t.Fatal("a tombstone changed the public verdict")
	}
}

func TestSnapshotDoesNotShareCatalogDependenciesOrAuditPointers(t *testing.T) {
	key := Jobs
	for _, d := range Catalog() {
		if len(d.Dependencies) > 0 {
			key = d.Key
			break
		}
	}
	author := "operator"
	s := newTestService(func(context.Context) (map[Key]Override, error) {
		return map[Key]Override{key: {Key: key, Enabled: true, UpdatedBy: &author}}, nil
	})
	snap := s.Snapshot(t.Context())
	state, _ := snap.State(key)
	previous := state.Dependencies[0]
	defer func() { state.Dependencies[0] = previous }()
	state.Dependencies[0] = "other"
	*state.UpdatedBy = "changed"
	fresh, _ := s.Snapshot(t.Context()).State(key)
	if fresh.Dependencies[0] != previous || *fresh.UpdatedBy != "operator" {
		t.Fatal("a caller changed another snapshot")
	}
}

func TestFeatureStoreDeadlineIsCachedForLiveCallers(t *testing.T) {
	reads := 0
	svc := newTestService(func(context.Context) (map[Key]Override, error) { reads++; return nil, context.DeadlineExceeded })
	for range 2 {
		if s := svc.Snapshot(context.Background()); !s.StoreDegraded {
			t.Error("the store timeout disappeared")
		}
	}
	if reads != 1 {
		t.Fatalf("database attempts=%d", reads)
	}
}
