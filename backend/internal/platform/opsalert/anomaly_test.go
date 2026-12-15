package opsalert

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"
)

type fakeAnomalySource struct {
	scan  AnomalyScan
	err   error
	days  []string
	calls int
}

func (f *fakeAnomalySource) ScanDay(_ context.Context, day time.Time) (AnomalyScan, error) {
	f.calls++
	f.days = append(f.days, day.Format(time.DateOnly))
	return f.scan, f.err
}

// lockHeld is a scanLocker whose lock another replica holds.
type lockHeld struct{}

func (lockHeld) TryRun(context.Context, func(context.Context)) (bool, error) { return false, nil }

func signupSpike(day string) MetricAnomaly {
	return MetricAnomaly{Metric: "signups", Day: day, Value: 117, Expected: 42, Z: 6.7, Direction: "spike"}
}

func newAnomalyWorker(n *Notifier, clock *fakeClock, source AnomalySource) *Worker {
	w := NewWorker(WorkerOptions{Notifier: n, Now: clock.now})
	w.SetAnomalySource(source)
	return w
}

func TestAnomalyScanPagesOncePerMetricAndDay(t *testing.T) {
	sink := &fakeSink{}
	store := NewMemoryStore()
	clock := &fakeClock{at: time.Date(2026, 11, 2, 0, 10, 0, 0, time.UTC)}
	source := &fakeAnomalySource{scan: AnomalyScan{Scored: 5, Findings: []MetricAnomaly{
		signupSpike("2026-11-01"),
		// The model's answer can carry older anomalies; only the day pages.
		{Metric: "attempts", Day: "2026-10-20", Value: 1, Expected: 40, Z: -5, Direction: "drop"},
	}}}
	w := newAnomalyWorker(newTestNotifier(sink, store, clock, true), clock, source)
	ctx := context.Background()

	w.Tick(ctx)
	if source.calls != 0 {
		t.Fatal("scanned inside the grace period after midnight")
	}
	clock.advance(25 * time.Minute)
	w.Tick(ctx)
	if source.calls != 1 || source.days[0] != "2026-11-01" {
		t.Fatalf("scan calls %d days %v", source.calls, source.days)
	}
	if got := sink.keys(); len(got) != 1 || got[0] != "ml.anomaly.signups" {
		t.Fatalf("paged %v", got)
	}
	e := sink.events[0]
	if e.Severity != SeverityWarning || e.Title != "Signups spiked" ||
		!strings.HasPrefix(e.Message, "Signups spiked: 117 vs 42 expected (z 6.7) on 2026-11-01.") {
		t.Fatalf("event = %+v", e)
	}

	// The day is done for this process.
	clock.advance(2 * time.Hour)
	w.Tick(ctx)
	if source.calls != 1 {
		t.Fatalf("rescanned a finished day: %d", source.calls)
	}

	// A restart (or another replica) sharing the ledger rescans but stays quiet.
	again := newAnomalyWorker(newTestNotifier(sink, store, clock, true), clock, source)
	again.Tick(ctx)
	if source.calls != 2 || len(sink.events) != 1 {
		t.Fatalf("rerun paged again: calls %d events %d", source.calls, len(sink.events))
	}

	// The next day flags the same metric again: a new page on the same key.
	clock.at = time.Date(2026, 11, 3, 0, 45, 0, 0, time.UTC)
	source.scan.Findings = []MetricAnomaly{signupSpike("2026-11-02")}
	w.Tick(ctx)
	if got := sink.keys(); len(got) != 2 || got[1] != "ml.anomaly.signups" {
		t.Fatalf("next day paged %v", got)
	}
	if !strings.Contains(sink.events[1].Message, "on 2026-11-02") {
		t.Fatalf("next day message %q", sink.events[1].Message)
	}
}

func TestAnomalyScanRetriesWhenTheModelDidNotAnswer(t *testing.T) {
	sink := &fakeSink{}
	clock := &fakeClock{at: time.Date(2026, 11, 2, 1, 0, 0, 0, time.UTC)}
	source := &fakeAnomalySource{scan: AnomalyScan{Failed: 6}}
	w := newAnomalyWorker(newTestNotifier(sink, NewMemoryStore(), clock, true), clock, source)
	ctx := context.Background()

	w.Tick(ctx)
	clock.advance(30 * time.Minute)
	w.Tick(ctx)
	if source.calls != 1 {
		t.Fatalf("retried before the back-off: %d", source.calls)
	}
	clock.advance(31 * time.Minute)
	source.scan = AnomalyScan{Scored: 6, Findings: []MetricAnomaly{signupSpike("2026-11-01")}}
	w.Tick(ctx)
	if source.calls != 2 || len(sink.events) != 1 {
		t.Fatalf("retry: calls %d events %d", source.calls, len(sink.events))
	}

	source.err = errors.New("db down")
	clock.at = time.Date(2026, 11, 3, 1, 0, 0, 0, time.UTC)
	w.Tick(ctx)
	clock.advance(time.Minute)
	w.Tick(ctx)
	if source.calls != 3 {
		t.Fatalf("a failed scan was retried every tick: %d", source.calls)
	}
}

func TestAnomalyScanRetriesAnUndeliveredPage(t *testing.T) {
	sink := &fakeSink{err: errors.New("webhook down")}
	clock := &fakeClock{at: time.Date(2026, 11, 2, 1, 0, 0, 0, time.UTC)}
	source := &fakeAnomalySource{scan: AnomalyScan{Scored: 6, Findings: []MetricAnomaly{signupSpike("2026-11-01")}}}
	w := newAnomalyWorker(newTestNotifier(sink, NewMemoryStore(), clock, true), clock, source)
	ctx := context.Background()

	w.Tick(ctx)
	sink.err = nil
	clock.advance(anomalyRetryAfter)
	w.Tick(ctx)
	if source.calls != 2 || len(sink.events) != 1 {
		t.Fatalf("undelivered page: calls %d events %d", source.calls, len(sink.events))
	}
}

func TestAnomalyScanWaitsForAnotherReplicasLock(t *testing.T) {
	clock := &fakeClock{at: time.Date(2026, 11, 2, 1, 0, 0, 0, time.UTC)}
	source := &fakeAnomalySource{scan: AnomalyScan{Scored: 6}}
	w := newAnomalyWorker(newTestNotifier(&fakeSink{}, NewMemoryStore(), clock, true), clock, source)
	w.anomalyLock = lockHeld{}
	ctx := context.Background()

	w.Tick(ctx)
	clock.advance(time.Minute)
	w.Tick(ctx)
	if source.calls != 0 {
		t.Fatalf("scanned while another replica held the lock: %d", source.calls)
	}
	if w.anomalyRetryAt.Sub(clock.at) > anomalyLockedRetry {
		t.Fatalf("retry at %s, more than %s away", w.anomalyRetryAt, anomalyLockedRetry)
	}
}

func TestAnomalyScanIsOffWithoutASource(t *testing.T) {
	clock := &fakeClock{at: time.Date(2026, 11, 2, 1, 0, 0, 0, time.UTC)}
	w := NewWorker(WorkerOptions{Notifier: newTestNotifier(&fakeSink{}, NewMemoryStore(), clock, true), Now: clock.now})
	w.Tick(context.Background()) // must not panic
	if w.anomalyDone != "" {
		t.Fatal("a worker without a source scanned")
	}
}

func TestAnomalyEventWording(t *testing.T) {
	drop := anomalyEvent(MetricAnomaly{Metric: "active_learners", Day: "2026-11-01", Value: 3, Expected: 4.44, Z: -4.25, Direction: "drop"})
	if drop.Key != "ml.anomaly.active_learners" || drop.Title != "Active learners dropped" ||
		!strings.HasPrefix(drop.Message, "Active learners dropped: 3 vs 4.4 expected (z -4.2) on 2026-11-01.") {
		t.Fatalf("drop = %+v", drop)
	}
	odd := anomalyEvent(MetricAnomaly{Metric: "new_metric", Day: "2026-11-01", Value: 41.6, Expected: 12.2, Z: 3})
	if odd.Title != "New metric spiked" || !strings.Contains(odd.Message, "42 vs 12 expected") {
		t.Fatalf("odd = %+v", odd)
	}
}
