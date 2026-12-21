// Package safe provides shared, stdlib-only runtime resilience primitives
// consumed across Pad (backend/internal) and embedded ERP (backend/erp):
//
//   - Panic-safe goroutine helpers (Go, GoWG, GoFunc, Recover) with a single
//     process-wide panic hook for structured logging / Sentry reporting.
//   - Leak-free, context-aware sleep helpers (SleepContext, SleepOrDone) that
//     use time.NewTimer + Stop instead of time.After in loops.
//   - Bounded HTTP body draining (DrainAndClose) so keep-alive reuse cannot be
//     abused by an unbounded upstream stream.
package safe

import (
	"context"
	"io"
	"log/slog"
	"runtime/debug"
	"sync"
	"sync/atomic"
	"time"
)

// DefaultMaxDrainBytes bounds how many unread bytes DrainAndClose will discard
// for HTTP/1.1 keep-alive connection reuse before closing the body.
const DefaultMaxDrainBytes int64 = 256 << 10

// PanicHandler receives panics recovered by Go / GoWG / GoFunc / Recover.
type PanicHandler func(ctx context.Context, name string, recovered any, stack []byte)

type panicHandlerHolder struct {
	fn PanicHandler
}

var panicHandler atomic.Value

// SetPanicHandler installs a process-wide callback invoked whenever a guarded
// goroutine recovers a panic (for example, forwarding to Sentry or an ERP
// structured panic logger). Passing nil restores the default slog logger only.
func SetPanicHandler(fn PanicHandler) {
	panicHandler.Store(panicHandlerHolder{fn: fn})
}

func reportPanic(ctx context.Context, name string, recovered any) {
	stack := debug.Stack()
	if ctx == nil {
		ctx = context.Background()
	}
	if h, ok := panicHandler.Load().(panicHandlerHolder); ok && h.fn != nil {
		defer func() {
			if hookPanic := recover(); hookPanic != nil {
				slog.ErrorContext(ctx, "panic handler itself panicked",
					"goroutine", name,
					"original_panic", recovered,
					"hook_panic", hookPanic,
				)
			}
		}()
		h.fn(ctx, name, recovered, stack)
		return
	}
	slog.ErrorContext(ctx, "recovered goroutine panic",
		"goroutine", name,
		"panic", recovered,
		"stack", string(stack),
	)
}

// Recover is meant to be called directly in a defer statement inside any
// goroutine: `defer safe.Recover(ctx, "worker.name")`.
func Recover(ctx context.Context, name string) {
	if r := recover(); r != nil {
		reportPanic(ctx, name, r)
	}
}

// Go launches fn in a new goroutine with panic recovery.
func Go(ctx context.Context, name string, fn func(context.Context)) {
	go func() {
		defer Recover(ctx, name)
		fn(ctx)
	}()
}

// GoWG adds 1 to wg, runs fn in a new goroutine with panic recovery, and calls
// wg.Done() when fn returns or panics.
func GoWG(ctx context.Context, wg *sync.WaitGroup, name string, fn func(context.Context)) {
	wg.Add(1)
	go func() {
		defer wg.Done()
		defer Recover(ctx, name)
		fn(ctx)
	}()
}

// GoFunc launches a zero-arg function in a new goroutine with panic recovery.
func GoFunc(name string, fn func()) {
	go func() {
		defer Recover(context.Background(), name)
		fn()
	}()
}

// SleepContext waits for d or until ctx is cancelled, returning ctx.Err() on
// cancellation and nil when the duration elapses. Unlike time.After, it stops
// its timer immediately so it never leaks timers inside loops.
func SleepContext(ctx context.Context, d time.Duration) error {
	if d <= 0 {
		if ctx != nil {
			return ctx.Err()
		}
		return nil
	}
	t := time.NewTimer(d)
	defer t.Stop()
	if ctx == nil {
		<-t.C
		return nil
	}
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-t.C:
		return nil
	}
}

// SleepOrDone waits for d or until either ctx is cancelled or done is closed.
// It returns true if the full duration elapsed and false if interrupted.
func SleepOrDone(ctx context.Context, done <-chan struct{}, d time.Duration) bool {
	if d <= 0 {
		if ctx != nil && ctx.Err() != nil {
			return false
		}
		select {
		case <-done:
			return false
		default:
			return true
		}
	}
	t := time.NewTimer(d)
	defer t.Stop()
	if ctx == nil {
		select {
		case <-done:
			return false
		case <-t.C:
			return true
		}
	}
	select {
	case <-ctx.Done():
		return false
	case <-done:
		return false
	case <-t.C:
		return true
	}
}

// DrainAndClose discards at most maxBytes of body (defaulting to
// DefaultMaxDrainBytes when maxBytes <= 0) and closes it, returning the first
// non-nil error.
func DrainAndClose(body io.ReadCloser, maxBytes int64) error {
	if body == nil {
		return nil
	}
	if maxBytes <= 0 {
		maxBytes = DefaultMaxDrainBytes
	}
	_, copyErr := io.Copy(io.Discard, io.LimitReader(body, maxBytes))
	closeErr := body.Close()
	if copyErr != nil {
		return copyErr
	}
	return closeErr
}
