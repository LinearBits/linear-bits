package cache

import (
	"context"
	"errors"
	"sync/atomic"
	"testing"
	"testing/synctest"
)

func TestCancellableLoadsIsolateCancellation(t *testing.T) {
	for _, cancelLeader := range []bool{false, true} {
		synctest.Test(t, func(t *testing.T) {
			var group CancellableLoads[int]
			var calls atomic.Int32
			ready := make(chan struct{})
			load := func(ctx context.Context) (int, error) {
				if calls.Add(1) == 1 {
					select {
					case <-ctx.Done():
						return 0, ctx.Err()
					case <-ready:
					}
				}
				return 42, nil
			}
			start := func(ctx context.Context) <-chan error {
				done := make(chan error, 1)
				go func() {
					v, err := group.GetOrLoad(ctx, "key", func() (int, bool, uint64) { return 0, false, 0 }, load, func(_ uint64, _ int) bool { return true })
					if err == nil && v != 42 {
						t.Errorf("unexpected result %d", v)
					}
					done <- err
				}()
				synctest.Wait()
				return done
			}
			leaderCtx, cancelFirst := context.WithCancel(t.Context())
			defer cancelFirst()
			waiterCtx, cancelSecond := context.WithCancel(t.Context())
			defer cancelSecond()
			first := start(leaderCtx)
			second := start(waiterCtx)
			if cancelLeader {
				cancelFirst()
				if err := <-first; !errors.Is(err, context.Canceled) {
					t.Fatalf("leader error = %v", err)
				}
				if err := <-second; err != nil || calls.Load() != 2 {
					t.Fatalf("waiter error=%v calls=%d", err, calls.Load())
				}
			} else {
				cancelSecond()
				if err := <-second; !errors.Is(err, context.Canceled) {
					t.Fatalf("waiter error = %v", err)
				}
				close(ready)
				if err := <-first; err != nil || calls.Load() != 1 {
					t.Fatalf("leader error=%v calls=%d", err, calls.Load())
				}
			}
		})
	}
}

func TestCancellableLoadsReturnFetchErrorWithoutPublishing(t *testing.T) {
	var group CancellableLoads[string]
	want := errors.New("storage unavailable")
	_, err := group.GetOrLoad(t.Context(), "key", func() (string, bool, uint64) { return "", false, 0 },
		func(context.Context) (string, error) { return "", want },
		func(uint64, string) bool { t.Error("published failed read"); return false })
	if !errors.Is(err, want) {
		t.Fatalf("got %v, want %v", err, want)
	}
}
