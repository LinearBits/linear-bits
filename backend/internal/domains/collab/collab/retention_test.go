package collab

import (
	"context"
	"errors"
	"testing"
	"time"
)

type fakeYjsPruner struct {
	calls   []int
	cutoffs []time.Time
	// remaining rows that qualify; each call takes up to limit of them.
	remaining int
	err       error
	errAfter  int
}

func (p *fakeYjsPruner) DeleteDocumentsIdleSince(
	_ context.Context,
	cutoff time.Time,
	limit int,
) (int64, error) {
	p.cutoffs = append(p.cutoffs, cutoff)
	if p.err != nil && len(p.calls) >= p.errAfter {
		p.calls = append(p.calls, limit)
		return 0, p.err
	}
	p.calls = append(p.calls, limit)
	removed := limit
	if p.remaining < removed {
		removed = p.remaining
	}
	p.remaining -= removed
	return int64(removed), nil
}

func neverPause(context.Context, time.Duration) {}

func fixedNow() time.Time { return time.Date(2026, 8, 28, 12, 0, 0, 0, time.UTC) }

func testCfg() YjsRetentionConfig {
	return YjsRetentionConfig{Window: 90 * 24 * time.Hour, Interval: time.Hour, BatchSize: 10}
}

func TestSweepDeletesInBatchesAndStopsWhenTheBacklogIsDrained(t *testing.T) {
	// An unbounded `delete ... where updated_at < cutoff` would hold row locks
	// over a bytea table for its whole run, and the writer contending for them
	// is the relay's persist path — a stalled persist is a room whose edits are
	// not being saved.
	store := &fakeYjsPruner{remaining: 25}
	total := runYjsSweep(context.Background(), store, testCfg(), fixedNow, neverPause)

	if total != 25 {
		t.Fatalf("removed %d documents, want 25", total)
	}
	if len(store.calls) != 3 {
		t.Fatalf("took %d batches, want 3 (10+10+5, then stop on the short one)", len(store.calls))
	}
	for i, limit := range store.calls {
		if limit != 10 {
			t.Fatalf("batch %d asked for %d rows, want the configured 10", i, limit)
		}
	}
}

func TestSweepMeasuresIdlenessFromTheConfiguredWindow(t *testing.T) {
	store := &fakeYjsPruner{}
	runYjsSweep(context.Background(), store, testCfg(), fixedNow, neverPause)

	want := fixedNow().Add(-90 * 24 * time.Hour)
	if len(store.cutoffs) != 1 || !store.cutoffs[0].Equal(want) {
		t.Fatalf("cutoff = %v, want %v", store.cutoffs, want)
	}
}

func TestSweepStopsOnErrorRatherThanSpinning(t *testing.T) {
	store := &fakeYjsPruner{remaining: 1_000_000, err: errors.New("pool exhausted"), errAfter: 2}
	total := runYjsSweep(context.Background(), store, testCfg(), fixedNow, neverPause)

	if len(store.calls) != 3 {
		t.Fatalf("kept sweeping after a failure: %d batches", len(store.calls))
	}
	if total != 20 {
		t.Fatalf("total = %d, want the 20 committed before the failure", total)
	}
}

func TestSweepIsBoundedPerPassSoAFirstRunDoesNotRunAway(t *testing.T) {
	// Years of never-reclaimed rooms is the expected starting state. Draining it
	// over successive passes beats one pass that holds the table all day.
	store := &fakeYjsPruner{remaining: 1_000_000}
	total := runYjsSweep(context.Background(), store, testCfg(), fixedNow, neverPause)

	if len(store.calls) != maxYjsBatchesPerPass {
		t.Fatalf("took %d batches, want the %d-batch cap", len(store.calls), maxYjsBatchesPerPass)
	}
	if total != int64(maxYjsBatchesPerPass*10) {
		t.Fatalf("total = %d, want %d", total, maxYjsBatchesPerPass*10)
	}
}

func TestSweepHonoursCancellation(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	store := &fakeYjsPruner{remaining: 1_000_000}

	if total := runYjsSweep(ctx, store, testCfg(), fixedNow, neverPause); total != 0 {
		t.Fatalf("total = %d, want 0 — a cancelled sweep must not delete", total)
	}
	if len(store.calls) != 0 {
		t.Fatalf("a cancelled sweep issued %d deletes", len(store.calls))
	}
}

// This sweep deletes the only copy of a board. A window read from a misconfigured
// or empty environment variable must never come out short enough to mean "delete
// everything that is not being edited right now".
func TestRetentionConfigRefusesADangerouslyShortWindow(t *testing.T) {
	for _, value := range []string{"", "0", "-1", "3", "not-a-number"} {
		t.Run("YJS_RETENTION_DAYS="+value, func(t *testing.T) {
			t.Setenv("YJS_RETENTION_DAYS", value)
			if got := YjsRetentionConfigFromEnv().Window; got != defaultYjsRetentionDays*24*time.Hour {
				t.Fatalf("window = %v, want the %d-day default", got, defaultYjsRetentionDays)
			}
		})
	}

	t.Setenv("YJS_RETENTION_DAYS", "30")
	if got := YjsRetentionConfigFromEnv().Window; got != 30*24*time.Hour {
		t.Fatalf("a legitimate override was ignored: window = %v", got)
	}
}

// A nil sweeper is what NewYjsSweeper returns without a database, and main calls
// Run unconditionally.
func TestSweeperWithoutADatabaseIsANoOp(t *testing.T) {
	NewYjsSweeper(nil).Run(context.Background())

	if _, err := (*YjsStore)(nil).DeleteDocumentsIdleSince(context.Background(), fixedNow(), 10); err == nil {
		t.Fatal("a store with no database reported a successful delete")
	}
}
