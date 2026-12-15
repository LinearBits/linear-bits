package app

import (
	"context"
	"sync/atomic"
	"testing"
	"time"
)

func runWorker(ctx context.Context, name string, fn func(context.Context)) {
	startWorker(ctx, nil, name, fn, nil)
}

// A panicking worker must be relaunched instead of dying silently (the old
// bare `go fn(ctx)` launches took the whole process down on the first panic).
func TestRunWorkerRelaunchesAfterPanic(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	var runs atomic.Int32
	done := make(chan struct{})
	runWorker(ctx, "test-panics-once", func(context.Context) {
		if runs.Add(1) == 1 {
			panic("worker exploded")
		}
		close(done)
	})

	select {
	case <-done:
	case <-time.After(10 * time.Second):
		t.Fatalf("worker was not relaunched after a panic (runs=%d)", runs.Load())
	}
	if got := runs.Load(); got != 2 {
		t.Fatalf("runs = %d, want 2 (initial + one relaunch)", got)
	}
}

// A worker that returns normally chose to stand down; relaunching it would
// turn every "mail not configured, exiting" into a hot loop.
func TestRunWorkerDoesNotRelaunchNormalReturn(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	var runs atomic.Int32
	ran := make(chan struct{}, 1)
	runWorker(ctx, "test-returns", func(context.Context) {
		runs.Add(1)
		ran <- struct{}{}
	})

	select {
	case <-ran:
	case <-time.After(5 * time.Second):
		t.Fatal("worker never ran")
	}
	// The relaunch backoff starts at 1s; if a relaunch were coming, 2s catches it.
	time.Sleep(2 * time.Second)
	if got := runs.Load(); got != 1 {
		t.Fatalf("runs = %d, want 1 (normal return must not relaunch)", got)
	}
}

// Cancellation during the backoff window must end the relaunch loop.
func TestRunWorkerStopsOnContextCancel(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())

	var runs atomic.Int32
	runWorker(ctx, "test-cancelled", func(context.Context) {
		runs.Add(1)
		panic("always panics")
	})

	// Let it panic at least once, then cancel inside the backoff.
	time.Sleep(200 * time.Millisecond)
	cancel()
	settled := runs.Load()
	time.Sleep(2 * time.Second)
	if got := runs.Load(); got > settled+1 {
		t.Fatalf("worker kept relaunching after cancel: %d → %d", settled, got)
	}
}

// Service-owned workers wrap the caller's context. Releasing that wrapper when
// the first run panicked cancelled the worker's own context, so the relaunch
// loop exited and the worker stayed dead until the next deploy.
func TestServiceRunWorkerRelaunchesAfterPanic(t *testing.T) {
	background, stopBackground := context.WithCancel(context.Background())
	defer stopBackground()
	s := &Service{backgroundCtx: background}

	var runs atomic.Int32
	done := make(chan struct{})
	s.runWorker(context.Background(), "test-service-panics-once", func(ctx context.Context) {
		if runs.Add(1) == 1 {
			panic("worker exploded")
		}
		if ctx.Err() != nil {
			t.Errorf("relaunched worker got a cancelled context: %v", ctx.Err())
		}
		close(done)
	})

	select {
	case <-done:
	case <-time.After(10 * time.Second):
		t.Fatalf("service worker was not relaunched after a panic (runs=%d)", runs.Load())
	}
	stopBackground()
	s.workers.Wait()
}
