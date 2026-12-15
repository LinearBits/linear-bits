package feedback

import (
	"context"
	"errors"
	"testing"
	"time"
)

type fakePruner struct {
	// perCall is the row count each successive batch reports.
	perCall []int64
	calls   int
	cutoffs []time.Time
	limits  []int
	failAt  int
}

func (f *fakePruner) DeleteScreenshotsOlderThan(
	_ context.Context, cutoff time.Time, limit int,
) (int64, error) {
	f.calls++
	f.cutoffs = append(f.cutoffs, cutoff)
	f.limits = append(f.limits, limit)
	if f.failAt == f.calls {
		return 0, errors.New("boom")
	}
	if f.calls-1 < len(f.perCall) {
		return f.perCall[f.calls-1], nil
	}
	return 0, nil
}

func noPause(context.Context, time.Duration) {}

func testConfig() RetentionConfig {
	return RetentionConfig{Window: 90 * 24 * time.Hour, Interval: time.Hour, BatchSize: 100}
}

func fixedNow() time.Time {
	return time.Date(2026, 8, 25, 12, 0, 0, 0, time.UTC)
}

func TestSweepDeletesBehindTheWindowAndStopsOnAShortBatch(t *testing.T) {
	t.Parallel()
	store := &fakePruner{perCall: []int64{100, 100, 42}}
	removed := runScreenshotSweep(context.Background(), store, testConfig(), fixedNow, noPause)

	if removed != 242 {
		t.Fatalf("removed=%d want 242", removed)
	}
	// A short batch means the table is drained; asking again is a wasted query
	// against a table of multi-hundred-KB values.
	if store.calls != 3 {
		t.Fatalf("calls=%d want 3 (stop on the short batch)", store.calls)
	}
	want := fixedNow().Add(-90 * 24 * time.Hour)
	if !store.cutoffs[0].Equal(want) {
		t.Fatalf("cutoff=%s want %s", store.cutoffs[0], want)
	}
	if store.limits[0] != 100 {
		t.Fatalf("limit=%d want the configured batch size", store.limits[0])
	}
}

// A failing sweep must not spin: it runs every interval, and an error that kept
// retrying inside one pass would hammer a database that is already unhappy.
func TestSweepStopsOnError(t *testing.T) {
	t.Parallel()
	store := &fakePruner{perCall: []int64{100, 100}, failAt: 2}
	removed := runScreenshotSweep(context.Background(), store, testConfig(), fixedNow, noPause)
	if removed != 100 {
		t.Fatalf("removed=%d want the batches that succeeded before the failure", removed)
	}
	if store.calls != 2 {
		t.Fatalf("calls=%d want 2 (stop at the failure)", store.calls)
	}
}

// One pass is bounded so a first run against a large backlog drains over hours
// instead of holding locks for as long as it takes to delete everything.
func TestSweepIsBoundedPerPass(t *testing.T) {
	t.Parallel()
	full := make([]int64, maxScreenshotBatchesPerPass+10)
	for i := range full {
		full[i] = 100
	}
	store := &fakePruner{perCall: full}
	runScreenshotSweep(context.Background(), store, testConfig(), fixedNow, noPause)
	if store.calls != maxScreenshotBatchesPerPass {
		t.Fatalf("calls=%d want the per-pass cap of %d", store.calls, maxScreenshotBatchesPerPass)
	}
}

func TestSweepHonoursCancellation(t *testing.T) {
	t.Parallel()
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	store := &fakePruner{perCall: []int64{100, 100}}
	if removed := runScreenshotSweep(ctx, store, testConfig(), fixedNow, noPause); removed != 0 {
		t.Fatalf("removed=%d want 0 on a cancelled context", removed)
	}
	if store.calls != 0 {
		t.Fatalf("calls=%d want 0", store.calls)
	}
}

// A typo in an env var must not silently switch retention off.
func TestRetentionConfigFallsBackRatherThanDisabling(t *testing.T) {
	t.Setenv("FEEDBACK_SCREENSHOT_RETENTION_DAYS", "not-a-number")
	t.Setenv("FEEDBACK_SCREENSHOT_SWEEP_INTERVAL_MINUTES", "0")
	t.Setenv("FEEDBACK_SCREENSHOT_SWEEP_BATCH", "9999999")
	cfg := RetentionConfigFromEnv()
	if cfg.Window != defaultScreenshotRetentionDays*24*time.Hour {
		t.Fatalf("window=%s want the default", cfg.Window)
	}
	if cfg.Interval != defaultScreenshotSweepInterval {
		t.Fatalf("interval=%s want the default", cfg.Interval)
	}
	if cfg.BatchSize != defaultScreenshotSweepBatch {
		t.Fatalf("batch=%d want the default", cfg.BatchSize)
	}
}

func TestNilSweeperIsANoOp(t *testing.T) {
	t.Parallel()
	if NewSweeper(nil) != nil {
		t.Fatal("a sweeper without a database must be nil, not a live worker")
	}
	var s *Sweeper
	s.Run(context.Background()) // must not panic
}

type fakeScrubber struct {
	cutoffs []time.Time
}

func (f *fakeScrubber) ScrubRequestMetadataOlderThan(_ context.Context, cutoff time.Time, _ int) (int64, error) {
	f.cutoffs = append(f.cutoffs, cutoff)
	return 0, nil
}

// The request IP and user agent are for abuse triage; each sweep pass expires
// them on the capture window instead of keeping them forever.
func TestSweepPassAlsoScrubsRequestMetadata(t *testing.T) {
	scrubber := &fakeScrubber{}
	s := &Sweeper{store: &fakePruner{}, scrubber: scrubber, cfg: testConfig()}
	before := time.Now().UTC().Add(-testConfig().Window)
	s.pass(context.Background())
	if len(scrubber.cutoffs) != 1 {
		t.Fatalf("scrub calls=%d want 1", len(scrubber.cutoffs))
	}
	if got := scrubber.cutoffs[0]; got.Before(before) || got.After(time.Now().UTC().Add(-testConfig().Window)) {
		t.Fatalf("scrub cutoff %s is not the retention window", got)
	}
}
