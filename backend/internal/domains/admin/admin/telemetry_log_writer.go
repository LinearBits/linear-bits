package admin

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"sync"
	"sync/atomic"
	"time"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/LinearBits/linear-bits/shared/safe"
)

// Telemetry log rows (the Admin Integrations & Logging panel) are written off
// the request goroutine. Emitting billing_usage_read or a quota denial only
// queues the row; one writer goroutine inserts queued rows in batches, and a
// full queue drops the row rather than making the request wait for the
// database. The same lifecycle owns the hourly retention prune.

const (
	telemetryLogQueueSize     = 1024
	telemetryLogBatchSize     = 100
	telemetryLogWriteTimeout  = 1500 * time.Millisecond
	telemetryLogPruneTimeout  = 3 * time.Second
	telemetryLogDropWarnEvery = time.Minute

	// TelemetryLogDrainTimeout bounds how long CloseTelemetryLogs spends writing
	// what is still queued at shutdown.
	TelemetryLogDrainTimeout = 2 * time.Second
)

type telemetryLogRow struct {
	Category, EventName, Outcome, PlanID, FeatureKey, MeterKey string
	Metadata                                                   json.RawMessage
}

type telemetryLogWriter struct {
	write      func(context.Context, []telemetryLogRow) error
	prune      func(context.Context) error
	pruneEvery time.Duration

	queue chan telemetryLogRow
	// ctx is cancelled by close; it stops the writer loop and any running prune.
	ctx       context.Context
	cancel    context.CancelFunc
	running   sync.WaitGroup
	startOnce sync.Once
	closeOnce sync.Once
	closed    atomic.Bool

	dropped      atomic.Int64
	lastDropWarn atomic.Int64
}

func newTelemetryLogWriter(
	queueSize int, write func(context.Context, []telemetryLogRow) error, prune func(context.Context) error,
) *telemetryLogWriter {
	ctx, cancel := context.WithCancel(context.Background())
	return &telemetryLogWriter{
		write:      write,
		prune:      prune,
		pruneEvery: telemetryPruneInterval,
		queue:      make(chan telemetryLogRow, queueSize),
		ctx:        ctx,
		cancel:     cancel,
	}
}

// enqueue never blocks: a full queue (or a closed writer) drops the row.
func (w *telemetryLogWriter) enqueue(row telemetryLogRow) {
	if w.closed.Load() {
		return
	}
	select {
	case w.queue <- row:
	default:
		dropped := w.dropped.Add(1)
		now := time.Now().UnixNano()
		last := w.lastDropWarn.Load()
		if now-last >= int64(telemetryLogDropWarnEvery) && w.lastDropWarn.CompareAndSwap(last, now) {
			slog.Warn("admin: telemetry log queue full; dropping events", "dropped_total", dropped)
		}
	}
}

// start launches the writer and the prune ticker once. Both run until close.
func (w *telemetryLogWriter) start() {
	w.startOnce.Do(func() {
		if w.closed.Load() {
			return
		}
		w.running.Add(2)
		safe.GoFunc("admin.telemetry_log.writer", w.runWriter)
		safe.GoFunc("admin.telemetry_log.prune", w.runPrune)
	})
}

func (w *telemetryLogWriter) runWriter() {
	defer w.running.Done()
	for {
		select {
		case <-w.ctx.Done():
			return
		case row := <-w.queue:
			w.flush(context.Background(), w.batchAfter(row))
		}
	}
}

func (w *telemetryLogWriter) runPrune() {
	defer w.running.Done()
	if w.prune == nil {
		return
	}
	ticker := time.NewTicker(w.pruneEvery)
	defer ticker.Stop()
	for {
		ctx, cancel := context.WithTimeout(w.ctx, telemetryLogPruneTimeout)
		err := w.prune(ctx)
		cancel()
		if err != nil && w.ctx.Err() == nil && !isMissingRelationError(err) {
			slog.Warn("admin: telemetry log prune failed", "error", err)
		}
		select {
		case <-w.ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

// batchAfter returns first plus whatever else is already queued, up to one batch.
func (w *telemetryLogWriter) batchAfter(first telemetryLogRow) []telemetryLogRow {
	batch := []telemetryLogRow{first}
	for len(batch) < telemetryLogBatchSize {
		select {
		case row := <-w.queue:
			batch = append(batch, row)
		default:
			return batch
		}
	}
	return batch
}

func (w *telemetryLogWriter) flush(parent context.Context, batch []telemetryLogRow) {
	ctx, cancel := context.WithTimeout(parent, telemetryLogWriteTimeout)
	defer cancel()
	err := w.write(ctx, batch)
	if err == nil || isMissingRelationError(err) {
		return
	}
	// A row the table rejects (a check constraint) fails its whole batch. That
	// is a server-side error, so the rows are retried one by one and only the
	// bad one is lost; a connection error is not retried row by row.
	var pgErr *pgconn.PgError
	if len(batch) > 1 && errors.As(err, &pgErr) {
		for _, row := range batch {
			if err := w.write(ctx, []telemetryLogRow{row}); err != nil {
				slog.WarnContext(parent, "admin: telemetry log insert failed", "error", err, "event", row.EventName)
			}
		}
		return
	}
	slog.WarnContext(parent, "admin: telemetry log insert failed", "error", err, "rows", len(batch), "event", batch[0].EventName)
}

// close stops the prune and the writer loop, then writes what is still queued
// until the queue is empty or timeout passes. Rows still queued after that are
// dropped.
func (w *telemetryLogWriter) close(timeout time.Duration) {
	w.closeOnce.Do(func() {
		ctx, cancel := context.WithTimeout(context.Background(), timeout)
		defer cancel()
		w.closed.Store(true)
		w.cancel()
		stopped := make(chan struct{})
		safe.GoFunc("admin.telemetry_log.close_wait", func() {
			defer close(stopped)
			w.running.Wait()
		})
		select {
		case <-stopped:
		case <-ctx.Done():
			slog.Warn("admin: telemetry log writer still busy at shutdown", "queued", len(w.queue))
			return
		}
		for ctx.Err() == nil {
			select {
			case row := <-w.queue:
				w.flush(ctx, w.batchAfter(row))
			default:
				return
			}
		}
		if queued := len(w.queue); queued > 0 {
			slog.Warn("admin: telemetry log rows dropped at shutdown", "queued", queued)
		}
	})
}
