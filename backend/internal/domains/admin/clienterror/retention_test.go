package clienterror

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	embeddeddb "github.com/LinearBits/linear-bits/db"
)

type fakePruner struct {
	// remaining is how many expired rows the fake still holds.
	remaining int64
	calls     []int
	cutoffs   []time.Time
	err       error
	errAfter  int
}

func (p *fakePruner) DeleteOlderThan(
	_ context.Context,
	cutoff time.Time,
	limit int,
) (int64, error) {
	p.calls = append(p.calls, limit)
	p.cutoffs = append(p.cutoffs, cutoff)
	if p.err != nil && len(p.calls) > p.errAfter {
		return 0, p.err
	}
	removed := int64(limit)
	if p.remaining < removed {
		removed = p.remaining
	}
	p.remaining -= removed
	return removed, nil
}

func testRetentionConfig() RetentionConfig {
	return RetentionConfig{
		Window:    30 * 24 * time.Hour,
		Interval:  6 * time.Hour,
		BatchSize: 100,
	}
}

func noPause(context.Context, time.Duration) {}

func TestSweepDeletesInBoundedBatchesUntilDrained(t *testing.T) {
	store := &fakePruner{remaining: 250}
	now := time.Date(2026, time.August, 5, 12, 0, 0, 0, time.UTC)

	removed := runSweep(
		t.Context(), store, testRetentionConfig(), func() time.Time { return now }, noPause,
	)

	if removed != 250 {
		t.Fatalf("removed = %d, want 250", removed)
	}
	// 100 + 100 + 50: the short third batch is the stop signal, so there is no
	// fourth round-trip.
	if len(store.calls) != 3 {
		t.Fatalf("delete calls = %v, want three bounded batches", store.calls)
	}
	for _, limit := range store.calls {
		if limit != 100 {
			t.Fatalf("batch limit = %d, want the configured 100", limit)
		}
	}
	if want := now.Add(-30 * 24 * time.Hour); !store.cutoffs[0].Equal(want) {
		t.Fatalf("cutoff = %s, want %s", store.cutoffs[0], want)
	}
	// One cutoff for the whole pass: rows that expire mid-sweep wait for the
	// next one rather than making the pass unbounded.
	for _, cutoff := range store.cutoffs {
		if !cutoff.Equal(store.cutoffs[0]) {
			t.Fatalf("cutoff drifted within a pass: %v", store.cutoffs)
		}
	}
}

func TestSweepStopsAtTheBatchCeilingSoOnePassCannotRunForever(t *testing.T) {
	cfg := testRetentionConfig()
	store := &fakePruner{remaining: int64(cfg.BatchSize) * (maxBatchesPerPass + 10)}

	removed := runSweep(t.Context(), store, cfg, time.Now, noPause)

	if len(store.calls) != maxBatchesPerPass {
		t.Fatalf("delete calls = %d, want the %d-batch ceiling", len(store.calls), maxBatchesPerPass)
	}
	if want := int64(cfg.BatchSize) * maxBatchesPerPass; removed != want {
		t.Fatalf("removed = %d, want %d", removed, want)
	}
	if store.remaining == 0 {
		t.Fatal("a capped pass should leave the backlog for the next one")
	}
}

func TestSweepStopsOnTheFirstError(t *testing.T) {
	store := &fakePruner{remaining: 10_000, err: errors.New("statement timeout"), errAfter: 2}

	removed := runSweep(t.Context(), store, testRetentionConfig(), time.Now, noPause)

	if len(store.calls) != 3 {
		t.Fatalf("delete calls = %d, want the failing pass to stop immediately", len(store.calls))
	}
	if removed != 200 {
		t.Fatalf("removed = %d, want the two batches that succeeded", removed)
	}
}

func TestSweepStopsWhenTheContextIsCancelled(t *testing.T) {
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	store := &fakePruner{remaining: 10_000}

	removed := runSweep(ctx, store, testRetentionConfig(), time.Now, noPause)

	if len(store.calls) != 0 || removed != 0 {
		t.Fatalf("cancelled sweep still deleted: calls=%v removed=%d", store.calls, removed)
	}
}

func TestRetentionConfigFromEnvClampsAndFallsBack(t *testing.T) {
	for _, tc := range []struct {
		name      string
		days      string
		interval  string
		batch     string
		wantDays  int
		wantMins  int
		wantBatch int
	}{
		{
			name: "unset uses defaults", wantDays: defaultRetentionDays,
			wantMins: int(defaultSweepInterval / time.Minute), wantBatch: defaultSweepBatchSize,
		},
		{
			name: "explicit values", days: "7", interval: "60", batch: "500",
			wantDays: 7, wantMins: 60, wantBatch: 500,
		},
		{
			// A zero window would delete everything the moment the worker starts,
			// and a negative one is nonsense; both fall back rather than apply.
			name: "out of range falls back", days: "0", interval: "1", batch: "1",
			wantDays: defaultRetentionDays,
			wantMins: int(defaultSweepInterval / time.Minute), wantBatch: defaultSweepBatchSize,
		},
		{
			name: "garbage falls back", days: "thirty", interval: "soon", batch: "lots",
			wantDays: defaultRetentionDays,
			wantMins: int(defaultSweepInterval / time.Minute), wantBatch: defaultSweepBatchSize,
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Setenv("CLIENT_ERROR_RETENTION_DAYS", tc.days)
			t.Setenv("CLIENT_ERROR_SWEEP_INTERVAL_MINUTES", tc.interval)
			t.Setenv("CLIENT_ERROR_SWEEP_BATCH", tc.batch)

			cfg := RetentionConfigFromEnv()
			if got := int(cfg.Window / (24 * time.Hour)); got != tc.wantDays {
				t.Errorf("window days = %d, want %d", got, tc.wantDays)
			}
			if got := int(cfg.Interval / time.Minute); got != tc.wantMins {
				t.Errorf("interval minutes = %d, want %d", got, tc.wantMins)
			}
			if cfg.BatchSize != tc.wantBatch {
				t.Errorf("batch = %d, want %d", cfg.BatchSize, tc.wantBatch)
			}
		})
	}
}

func TestRetentionSweepsOnTheIndexedServerClock(t *testing.T) {
	body, err := embeddeddb.Migrations.ReadFile("migrations/platform/001_platform_schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	sql := strings.ToLower(string(body))
	// The sweep's WHERE clause and its supporting index have to stay in step; a
	// sweep on occurred_at would trust the reporting browser's clock and would
	// have no index behind it.
	if !strings.Contains(sql, "client_error_reports_received_idx") ||
		!strings.Contains(sql, "(received_at desc)") {
		t.Fatal("retention index on received_at is missing from platform migration")
	}
}

type fakeMapPruner struct {
	fakePruner
	mapCutoffs []time.Time
}

func (p *fakeMapPruner) DeleteOrphanSourceMaps(_ context.Context, cutoff time.Time, _ int) (int64, error) {
	p.mapCutoffs = append(p.mapCutoffs, cutoff)
	return 0, nil
}

// The orphan-map delete anti-joins the whole report table, so a pass that
// drains a backlog in many batches must still run it once, not once per batch.
func TestSweepPrunesOrphanSourceMapsOncePerPass(t *testing.T) {
	store := &fakeMapPruner{fakePruner: fakePruner{remaining: 450}}
	now := time.Date(2026, time.November, 18, 12, 0, 0, 0, time.UTC)

	runSweep(t.Context(), store, testRetentionConfig(), func() time.Time { return now }, noPause)

	if len(store.calls) != 5 {
		t.Fatalf("report batches = %d, want 5", len(store.calls))
	}
	if len(store.mapCutoffs) != 1 {
		t.Fatalf("source-map prunes = %d, want 1 per pass", len(store.mapCutoffs))
	}
	if !store.mapCutoffs[0].Equal(store.cutoffs[0]) {
		t.Fatalf("map cutoff %s, report cutoff %s", store.mapCutoffs[0], store.cutoffs[0])
	}
}
