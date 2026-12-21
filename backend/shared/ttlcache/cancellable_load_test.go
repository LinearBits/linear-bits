package ttlcache

import (
	"context"
	"errors"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestCancellableLoadsDoesNotRetryInternalDeadlineExceeded(t *testing.T) {
	var loads CancellableLoads[string]
	var calls atomic.Int32
	_, err := loads.GetOrLoad(
		context.Background(),
		"k",
		func() (string, bool, uint64) { return "", false, 1 },
		func(context.Context) (string, error) {
			calls.Add(1)
			return "", context.DeadlineExceeded
		},
		func(uint64, string) bool { return true },
	)
	if !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("err = %v, want context.DeadlineExceeded", err)
	}
	if got := calls.Load(); got != 1 {
		t.Fatalf("calls = %d, want 1 (internal deadline must not retry)", got)
	}
}

func TestCancellableLoadsDoesNotRetryFlightTimeout(t *testing.T) {
	loads := CancellableLoads[string]{loadTimeout: 30 * time.Millisecond}
	var calls atomic.Int32
	_, err := loads.GetOrLoad(
		context.Background(),
		"slow",
		func() (string, bool, uint64) { return "", false, 1 },
		func(ctx context.Context) (string, error) {
			calls.Add(1)
			<-ctx.Done()
			return "", ctx.Err()
		},
		func(uint64, string) bool { return true },
	)
	if !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("err = %v, want context.DeadlineExceeded", err)
	}
	if got := calls.Load(); got != 1 {
		t.Fatalf("calls = %d, want 1 (flight timeout must not retry)", got)
	}
}

func TestCancellableLoadsRetriesWaiterWhenLeaderCancels(t *testing.T) {
	var loads CancellableLoads[string]
	var mu sync.Mutex
	cached := ""
	hit := false
	var calls atomic.Int32
	started := make(chan struct{})
	release := make(chan struct{})

	leaderCtx, cancelLeader := context.WithCancel(context.Background())
	leaderErr := make(chan error, 1)
	lookup := func() (string, bool, uint64) {
		mu.Lock()
		defer mu.Unlock()
		return cached, hit, 1
	}
	fetch := func(ctx context.Context) (string, error) {
		n := calls.Add(1)
		if n == 1 {
			close(started)
			<-release
		}
		if err := ctx.Err(); err != nil {
			return "", err
		}
		return "ok", nil
	}
	publish := func(_ uint64, v string) bool {
		mu.Lock()
		defer mu.Unlock()
		cached, hit = v, true
		return true
	}

	go func() {
		_, err := loads.GetOrLoad(leaderCtx, "k", lookup, fetch, publish)
		leaderErr <- err
	}()
	<-started

	waiterRes := make(chan string, 1)
	waiterErr := make(chan error, 1)
	go func() {
		v, err := loads.GetOrLoad(context.Background(), "k", lookup, fetch, publish)
		if err != nil {
			waiterErr <- err
			return
		}
		waiterRes <- v
	}()

	time.Sleep(15 * time.Millisecond)
	cancelLeader()
	close(release)

	if err := <-leaderErr; !errors.Is(err, context.Canceled) {
		t.Fatalf("leader err = %v, want context.Canceled", err)
	}
	select {
	case err := <-waiterErr:
		t.Fatalf("waiter failed: %v", err)
	case v := <-waiterRes:
		if v != "ok" {
			t.Fatalf("waiter value = %q, want ok", v)
		}
	case <-time.After(time.Second):
		t.Fatal("waiter timed out")
	}
	if got := calls.Load(); got != 2 {
		t.Fatalf("calls = %d, want 2", got)
	}
}
