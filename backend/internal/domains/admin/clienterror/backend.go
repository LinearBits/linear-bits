package clienterror

import (
	"context"
	"errors"
	"sync"
	"sync/atomic"
	"time"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/observability"
	"github.com/LinearBits/linear-bits/shared/safe"
)

// BackendReporter keeps database writes and collector failures off request and log paths.
type BackendReporter struct {
	ctx     context.Context
	cancel  context.CancelFunc
	store   Store
	queue   chan capturedError
	done    chan struct{}
	mu      sync.RWMutex
	closed  bool
	dropped atomic.Uint64
}

type capturedError struct {
	observability.ErrorEvent
	at time.Time
}

const (
	// Buffer large enough to absorb backend error spikes (130+ events) without dropping.
	reporterQueueCapacity = 512
	// Allow brief Postgres pauses or deploy locks to complete rather than timing out at 1s.
	persistAttemptTimeout = 5 * time.Second
)

func NewBackendReporter(store Store) *BackendReporter {
	ctx, cancel := context.WithCancel(context.Background())
	r := &BackendReporter{ctx: ctx, cancel: cancel, store: store, queue: make(chan capturedError, reporterQueueCapacity), done: make(chan struct{})}
	safe.GoFunc("clienterror.backend_reporter", r.run)
	return r
}

func (r *BackendReporter) Capture(event observability.ErrorEvent) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	if r.closed {
		return
	}
	select {
	case r.queue <- capturedError{ErrorEvent: event, at: time.Now().UTC()}:
	default:
		r.dropped.Add(1)
	}
}

func (r *BackendReporter) Dropped() uint64 { return r.dropped.Load() }

// ReporterCloseTimeout bounds how long Close keeps writing queued reports
// before it cancels the rest.
const ReporterCloseTimeout = 3 * time.Second

func (r *BackendReporter) Close() {
	r.mu.Lock()
	if !r.closed {
		r.closed = true
		close(r.queue)
	}
	r.mu.Unlock()
	timer := time.AfterFunc(ReporterCloseTimeout, r.cancel)
	<-r.done
	timer.Stop()
	r.cancel()
}

func (r *BackendReporter) run() {
	defer close(r.done)
	for event := range r.queue {
		report, err := normalize(ReportInput{V: 1, At: event.at.UnixMilli(), Name: event.Name, Message: event.Message,
			Stack: event.Stack, Where: event.Tags["source"], Tags: event.Tags, Extra: event.Extra,
			App: "backend", Release: config.LoadRelease().CommitSHA}, time.Now().UTC())
		if err != nil {
			r.dropped.Add(1)
			continue
		}
		if !r.persist(report) {
			r.dropped.Add(1)
		}
	}
}

func (r *BackendReporter) persist(report Report) bool {
	if r.store == nil {
		return false
	}
	ctx, cancel := context.WithTimeout(r.ctx, 5*time.Minute)
	defer cancel()
	for delay := 100 * time.Millisecond; ; {
		attempt, stop := context.WithTimeout(ctx, persistAttemptTimeout)
		err := r.store.Create(attempt, report, nil, "", "")
		stop()
		if err == nil {
			return true
		}
		if ctx.Err() != nil || !retryableCollectorWrite(err) {
			return false
		}
		timer := time.NewTimer(delay)
		select {
		case <-ctx.Done():
			timer.Stop()
			return false
		case <-timer.C:
		}
		if delay < 5*time.Second {
			delay = min(delay*2, 5*time.Second)
		}
	}
}

func retryableCollectorWrite(err error) bool {
	// Retry only failures known not to have committed, avoiding duplicate reports
	// when a connection disappears after the server accepted an insert.
	if pgconn.SafeToRetry(err) {
		return true
	}
	var acquireErr *acquireError
	if errors.As(err, &acquireErr) && errors.Is(acquireErr, context.DeadlineExceeded) {
		return true
	}
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		switch pgErr.Code {
		case "57P01", "57P02", "57P03", "40001", "40P01", "53300":
			return true
		}
		return false
	}
	var connectErr *pgconn.ConnectError
	return errors.As(err, &connectErr)
}
