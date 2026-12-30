package admin

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/telemetry"
)

type recordedTelemetryLogs struct {
	mu      sync.Mutex
	rows    []telemetryLogRow
	batches []int
}

func (r *recordedTelemetryLogs) write(_ context.Context, rows []telemetryLogRow) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.rows = append(r.rows, rows...)
	r.batches = append(r.batches, len(rows))
	return nil
}

func (r *recordedTelemetryLogs) snapshot() ([]telemetryLogRow, []int) {
	r.mu.Lock()
	defer r.mu.Unlock()
	return append([]telemetryLogRow(nil), r.rows...), append([]int(nil), r.batches...)
}

func within(t *testing.T, limit time.Duration, what string, fn func()) {
	t.Helper()
	done := make(chan struct{})
	go func() {
		fn()
		close(done)
	}()
	select {
	case <-done:
	case <-time.After(limit):
		t.Fatalf("%s did not return within %s", what, limit)
	}
}

// The DB sink used to insert on the request goroutine, so every billing or
// quota event waited on Postgres. With the database stuck inside a write,
// emitting more events still returns at once, and the rows land once it frees.
func TestTelemetryEmitDoesNotWaitOnASlowDatabase(t *testing.T) {
	inWrite := make(chan struct{}, 1)
	release := make(chan struct{})
	recorded := &recordedTelemetryLogs{}
	w := newTelemetryLogWriter(telemetryLogQueueSize, func(ctx context.Context, rows []telemetryLogRow) error {
		select {
		case inWrite <- struct{}{}:
		default:
		}
		<-release
		return recorded.write(ctx, rows)
	}, nil)
	h := &Handler{telemetryLogs: w}
	h.StartTelemetryLogs()
	telemetry.SetDBSink(h.RecordDomainTelemetryLog)
	t.Cleanup(func() { telemetry.SetDBSink(nil) })

	telemetry.BillingEvent(context.Background(), "billing_usage_read", "pro", "ok")
	select {
	case <-inWrite:
	case <-time.After(2 * time.Second):
		t.Fatal("the writer never picked up the first row")
	}
	within(t, time.Second, "emitting while the database is stuck", func() {
		for i := 0; i < 20; i++ {
			telemetry.BillingEvent(context.Background(), "billing_usage_read", "pro", "ok", "owner", "me@example.com")
		}
	})

	close(release)
	h.CloseTelemetryLogs(2 * time.Second)
	rows, _ := recorded.snapshot()
	if len(rows) < 21 {
		t.Fatalf("wrote %d rows, want the 21 emitted", len(rows))
	}
	scrubbed := 0
	for _, row := range rows {
		var meta map[string]any
		if json.Unmarshal(row.Metadata, &meta) != nil || meta["owner"] == nil {
			continue
		}
		if row.Category != "billing" || row.EventName != "billing_usage_read" || row.Outcome != "ok" ||
			row.PlanID != "pro" || meta["owner"] != "[email]" {
			t.Fatalf("row = %+v metadata %s, want the event's scrubbed fields", row, row.Metadata)
		}
		scrubbed++
	}
	if scrubbed != 20 {
		t.Fatalf("found %d of the 20 rows emitted while the database was stuck", scrubbed)
	}
}

// Nobody draining the queue (a stuck database) must not turn into blocked
// requests: past capacity, rows are dropped and counted.
func TestTelemetryLogFullQueueDropsInsteadOfBlocking(t *testing.T) {
	w := newTelemetryLogWriter(4, (&recordedTelemetryLogs{}).write, nil)
	within(t, time.Second, "enqueue past capacity", func() {
		for i := 0; i < 10; i++ {
			w.enqueue(telemetryLogRow{Category: "quota", EventName: fmt.Sprint("e", i)})
		}
	})
	if got := w.dropped.Load(); got != 6 {
		t.Fatalf("dropped %d rows, want 6", got)
	}
	if got := len(w.queue); got != 4 {
		t.Fatalf("queued %d rows, want 4", got)
	}
}

// Shutdown writes what is still queued, oldest first and in bounded batches,
// whether or not the writer goroutine ever ran.
func TestTelemetryLogCloseDrainsWhatIsQueued(t *testing.T) {
	for _, started := range []bool{false, true} {
		t.Run(fmt.Sprintf("started=%v", started), func(t *testing.T) {
			recorded := &recordedTelemetryLogs{}
			w := newTelemetryLogWriter(telemetryLogQueueSize, recorded.write, nil)
			if started {
				w.start()
			}
			for i := 0; i < 250; i++ {
				w.enqueue(telemetryLogRow{Category: "billing", EventName: fmt.Sprint("e", i)})
			}
			w.close(2 * time.Second)
			rows, batches := recorded.snapshot()
			if len(rows) != 250 {
				t.Fatalf("wrote %d rows, want 250", len(rows))
			}
			for i, row := range rows {
				if row.EventName != fmt.Sprint("e", i) {
					t.Fatalf("row %d = %q, want queue order", i, row.EventName)
				}
			}
			for _, n := range batches {
				if n > telemetryLogBatchSize {
					t.Fatalf("batch of %d rows exceeds %d", n, telemetryLogBatchSize)
				}
			}
			w.enqueue(telemetryLogRow{EventName: "after-close"})
			if len(w.queue) != 0 {
				t.Fatal("a closed writer still queued a row")
			}
		})
	}
}

// A database that never answers cannot hold shutdown past the drain deadline.
func TestTelemetryLogCloseGivesUpAtItsDeadline(t *testing.T) {
	w := newTelemetryLogWriter(telemetryLogQueueSize, func(ctx context.Context, _ []telemetryLogRow) error {
		<-ctx.Done()
		return ctx.Err()
	}, nil)
	for i := 0; i < 5; i++ {
		w.enqueue(telemetryLogRow{EventName: "stuck"})
	}
	within(t, time.Second, "close with a stuck database", func() { w.close(100 * time.Millisecond) })
}

// One row the table rejects used to cost only that row; batching must not
// make it cost the whole batch.
func TestTelemetryLogRejectedRowDoesNotLoseItsBatch(t *testing.T) {
	recorded := &recordedTelemetryLogs{}
	w := newTelemetryLogWriter(telemetryLogQueueSize, func(ctx context.Context, rows []telemetryLogRow) error {
		for _, row := range rows {
			if row.EventName == "bad" {
				return &pgconn.PgError{Code: "23514"}
			}
		}
		return recorded.write(ctx, rows)
	}, nil)
	for _, name := range []string{"a", "bad", "b"} {
		w.enqueue(telemetryLogRow{EventName: name})
	}
	w.close(time.Second)
	rows, _ := recorded.snapshot()
	if len(rows) != 2 || rows[0].EventName != "a" || rows[1].EventName != "b" {
		t.Fatalf("wrote %+v, want the two good rows", rows)
	}
}

// Retention used to be pruned inside whichever request's event came first
// each hour. It now runs on the writer's ticker, and close cancels it.
func TestTelemetryLogPruneRunsOnATickerUntilClose(t *testing.T) {
	var calls atomic.Int32
	blocked := make(chan struct{})
	w := newTelemetryLogWriter(telemetryLogQueueSize, (&recordedTelemetryLogs{}).write, func(ctx context.Context) error {
		if calls.Add(1) == 3 {
			close(blocked)
			<-ctx.Done()
		}
		return ctx.Err()
	})
	w.pruneEvery = 5 * time.Millisecond
	w.start()
	select {
	case <-blocked:
	case <-time.After(2 * time.Second):
		t.Fatalf("prune ran %d times, want a ticking prune", calls.Load())
	}
	within(t, time.Second, "close during a prune", func() { w.close(time.Second) })
	after := calls.Load()
	time.Sleep(30 * time.Millisecond)
	if calls.Load() != after {
		t.Fatal("prune kept running after close")
	}
}

// Against Postgres: the batch insert keeps every field, a row the table's
// checks reject costs only itself, and the prune removes rows past retention.
func TestTelemetryLogWriterAgainstPostgres(t *testing.T) {
	pool := referralTestPool(t)
	ctx := context.Background()
	clean := func() {
		_, _ = pool.Exec(ctx, `delete from platform.analytics_telemetry_logs where event_name like 'tlw_test_%'`)
	}
	clean()
	t.Cleanup(clean)

	h := NewHandler(database.NewDB(pool), nil, nil, nil, nil, TestOwnership(database.NewDB(pool)))
	h.StartTelemetryLogs()
	h.RecordDomainTelemetryLog(ctx, "quota", "tlw_test_denied", "denied", "pro", "code_execution", "sandbox_runs", json.RawMessage(`{"limit":5}`))
	h.RecordDomainTelemetryLog(ctx, "billing", "tlw_test_too_long_plan", "ok", strings.Repeat("p", 41), "", "", nil)
	h.RecordDomainTelemetryLog(ctx, "billing", "tlw_test_usage_read", "ok", "free", "", "", nil)
	h.CloseTelemetryLogs(2 * time.Second)

	type stored struct {
		Category, EventName, Outcome, PlanID, FeatureKey, MeterKey, Metadata string
	}
	rows, err := pool.Query(ctx, `
select category, event_name, outcome, plan_id, feature_key, meter_key, metadata::text
from platform.analytics_telemetry_logs where event_name like 'tlw_test_%' order by id`)
	if err != nil {
		t.Fatal(err)
	}
	got, err := pgx.CollectRows(rows, pgx.RowToStructByPos[stored])
	if err != nil {
		t.Fatal(err)
	}
	want := []stored{
		{"quota", "tlw_test_denied", "denied", "pro", "code_execution", "sandbox_runs", `{"limit": 5}`},
		{"billing", "tlw_test_usage_read", "ok", "free", "", "", `{}`},
	}
	if fmt.Sprint(got) != fmt.Sprint(want) {
		t.Fatalf("stored rows = %+v, want %+v", got, want)
	}

	// More than one batch past retention: a single tick catches up.
	if _, err := pool.Exec(ctx, `
insert into platform.analytics_telemetry_logs (category, event_name, created_at)
select 'billing', 'tlw_test_expired', now() - interval '91 days'
from generate_series(1, $1::int)`, telemetryLogPruneBatch*2+5); err != nil {
		t.Fatal(err)
	}
	if err := h.pruneTelemetryLogs(ctx); err != nil {
		t.Fatal(err)
	}
	var expired, kept int
	if err := pool.QueryRow(ctx, `
select count(*) filter (where event_name = 'tlw_test_expired'), count(*) filter (where event_name <> 'tlw_test_expired')
from platform.analytics_telemetry_logs where event_name like 'tlw_test_%'`).Scan(&expired, &kept); err != nil {
		t.Fatal(err)
	}
	if expired != 0 || kept != 2 {
		t.Fatalf("after prune: expired %d (want 0), kept %d (want 2)", expired, kept)
	}
}
