package interview

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"
)

type fakeIdleCloser struct {
	calls     []int
	cutoffs   []time.Time
	remaining int
	err       error
	errAfter  int
}

func (p *fakeIdleCloser) EndSessionsIdleSince(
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
	closed := limit
	if p.remaining < closed {
		closed = p.remaining
	}
	p.remaining -= closed
	return int64(closed), nil
}

func neverPause(context.Context, time.Duration) {}

func fixedNow() time.Time { return time.Date(2026, 8, 28, 12, 0, 0, 0, time.UTC) }

func testIdleCfg() IdleConfig {
	return IdleConfig{Window: 7 * 24 * time.Hour, Interval: time.Hour, BatchSize: 10}
}

func TestIdleSweepClosesInBatchesAndStopsWhenDrained(t *testing.T) {
	store := &fakeIdleCloser{remaining: 25}
	total := runIdleSweep(context.Background(), store, testIdleCfg(), fixedNow, neverPause)

	if total != 25 {
		t.Fatalf("closed %d sessions, want 25", total)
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

func TestIdleSweepMeasuresIdlenessFromTheConfiguredWindow(t *testing.T) {
	store := &fakeIdleCloser{}
	runIdleSweep(context.Background(), store, testIdleCfg(), fixedNow, neverPause)

	want := fixedNow().Add(-7 * 24 * time.Hour)
	if len(store.cutoffs) != 1 || !store.cutoffs[0].Equal(want) {
		t.Fatalf("cutoff = %v, want %v", store.cutoffs, want)
	}
}

func TestIdleSweepStopsOnErrorRatherThanSpinning(t *testing.T) {
	store := &fakeIdleCloser{remaining: 1_000_000, err: errors.New("pool exhausted"), errAfter: 2}
	total := runIdleSweep(context.Background(), store, testIdleCfg(), fixedNow, neverPause)

	if len(store.calls) != 3 {
		t.Fatalf("kept sweeping after a failure: %d batches", len(store.calls))
	}
	if total != 20 {
		t.Fatalf("total = %d, want the 20 committed before the failure", total)
	}
}

func TestIdleSweepIsBoundedPerPass(t *testing.T) {
	store := &fakeIdleCloser{remaining: 1_000_000}
	total := runIdleSweep(context.Background(), store, testIdleCfg(), fixedNow, neverPause)

	if len(store.calls) != maxInterviewIdleBatches {
		t.Fatalf("took %d batches, want the %d-batch cap", len(store.calls), maxInterviewIdleBatches)
	}
	if total != int64(maxInterviewIdleBatches*10) {
		t.Fatalf("total = %d, want %d", total, maxInterviewIdleBatches*10)
	}
}

func TestIdleSweepHonoursCancellation(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	store := &fakeIdleCloser{remaining: 1_000_000}

	if total := runIdleSweep(ctx, store, testIdleCfg(), fixedNow, neverPause); total != 0 {
		t.Fatalf("total = %d, want 0 — a cancelled sweep must not close", total)
	}
	if len(store.calls) != 0 {
		t.Fatalf("a cancelled sweep issued %d updates", len(store.calls))
	}
}

func TestIdleConfigRefusesAZeroDayWindow(t *testing.T) {
	for _, value := range []string{"", "0", "-1", "not-a-number"} {
		t.Run("INTERVIEW_IDLE_DAYS="+value, func(t *testing.T) {
			t.Setenv("INTERVIEW_IDLE_DAYS", value)
			if got := IdleConfigFromEnv().Window; got != defaultInterviewIdleDays*24*time.Hour {
				t.Fatalf("window = %v, want the %d-day default", got, defaultInterviewIdleDays)
			}
		})
	}

	t.Setenv("INTERVIEW_IDLE_DAYS", "14")
	if got := IdleConfigFromEnv().Window; got != 14*24*time.Hour {
		t.Fatalf("a legitimate override was ignored: window = %v", got)
	}
}

func TestIdleConfigFallsBackRatherThanDisabling(t *testing.T) {
	t.Setenv("INTERVIEW_IDLE_SWEEP_INTERVAL_MINUTES", "0")
	t.Setenv("INTERVIEW_IDLE_SWEEP_BATCH", "9999999")
	cfg := IdleConfigFromEnv()
	if cfg.Interval != defaultInterviewIdleInterval {
		t.Fatalf("interval=%s want the default", cfg.Interval)
	}
	if cfg.BatchSize != defaultInterviewIdleBatch {
		t.Fatalf("batch=%d want the default", cfg.BatchSize)
	}
}

func TestIdleClosePredicateSparesUpcomingBookings(t *testing.T) {
	got := idleCloseWhere("s", "$1")
	if !strings.Contains(got, "crm_ops.appointments") || !strings.Contains(got, "appointment_end") {
		t.Fatal("idle close must spare a confirmed booking that has not finished")
	}
	if !strings.Contains(got, "interview_participants") || !strings.Contains(got, "last_seen_at") {
		t.Fatal("idle close must spare a session a participant is still in")
	}
}

func TestSweeperWithoutADatabaseIsANoOp(t *testing.T) {
	if NewSweeper(nil) != nil {
		t.Fatal("a sweeper without a database must be nil, not a live worker")
	}
	NewSweeper(nil).Run(context.Background())

	if _, err := (*Repository)(nil).EndSessionsIdleSince(context.Background(), fixedNow(), 10); err == nil {
		t.Fatal("a store with no database reported a successful close")
	}
}

func TestSessionMayBeIdle(t *testing.T) {
	cutoff := fixedNow().Add(-7 * 24 * time.Hour)
	fresh := &InterviewSession{Status: "active", UpdatedAt: cutoff.Add(time.Hour)}
	stale := &InterviewSession{Status: "active", UpdatedAt: cutoff.Add(-time.Hour)}
	ended := &InterviewSession{Status: "ended", UpdatedAt: cutoff.Add(-time.Hour)}

	if sessionMayBeIdle(nil, cutoff) {
		t.Fatal("nil session must not look idle")
	}
	if sessionMayBeIdle(fresh, cutoff) {
		t.Fatal("a session updated inside the window must stay open")
	}
	if !sessionMayBeIdle(stale, cutoff) {
		t.Fatal("a session untouched past the window must be a close candidate")
	}
	if sessionMayBeIdle(ended, cutoff) {
		t.Fatal("an already-ended session must not be a close candidate")
	}
}
