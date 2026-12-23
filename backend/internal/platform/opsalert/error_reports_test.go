package opsalert

import (
	"context"
	"errors"
	"testing"
	"time"
)

type fakeErrorReports struct{ browser, backend int }

func (f *fakeErrorReports) RecentErrors(context.Context) (int, int, error) {
	return f.browser, f.backend, nil
}

func TestErrorSpikesNotifyDeduplicateAndRecover(t *testing.T) {
	sink := &fakeSink{}
	clock := &fakeClock{at: time.Now()}
	notifier := newTestNotifier(sink, NewMemoryStore(), clock, true)
	counts := &fakeErrorReports{browser: 20, backend: 21}
	worker := NewWorker(WorkerOptions{Notifier: notifier, Now: clock.now})
	worker.errorReports = counts
	worker.checkErrorReports(context.Background())
	worker.checkErrorReports(context.Background())
	if len(sink.keys()) != 2 {
		t.Fatalf("expected two debounced spikes, got %v", sink.keys())
	}
	counts.browser, counts.backend = 0, 0
	worker.checkErrorReports(context.Background())
	if len(sink.keys()) != 4 {
		t.Fatalf("expected recoveries, got %v", sink.keys())
	}
	worker.checkErrorReports(context.Background())
	if len(sink.keys()) != 4 {
		t.Fatal("healthy tick duplicated recovery")
	}
}

func TestDroppedErrorReportsAlertAndRecover(t *testing.T) {
	sink := &fakeSink{}
	clock := &fakeClock{at: time.Now()}
	var dropped uint64
	worker := NewWorker(WorkerOptions{
		Notifier:             newTestNotifier(sink, NewMemoryStore(), clock, true),
		ErrorCollectorHealth: func() uint64 { return dropped },
	})
	worker.checkErrorCollector(context.Background())
	if len(sink.keys()) != 0 {
		t.Fatal("healthy collector alerted")
	}
	dropped = 3
	worker.checkErrorCollector(context.Background())
	if len(sink.keys()) != 1 {
		t.Fatal("dropped reports did not alert")
	}
	worker.checkErrorCollector(context.Background())
	if len(sink.keys()) != 2 {
		t.Fatal("collector recovery was not sent")
	}
}

func TestCollectorRecoveryRetriesAfterAFailedSend(t *testing.T) {
	sink := &fakeSink{}
	clock := &fakeClock{at: time.Now()}
	var dropped uint64 = 3
	worker := NewWorker(WorkerOptions{
		Notifier:             newTestNotifier(sink, NewMemoryStore(), clock, true),
		ErrorCollectorHealth: func() uint64 { return dropped },
	})
	worker.checkErrorCollector(context.Background())
	sink.mu.Lock()
	sink.err = errors.New("webhook timeout")
	sink.mu.Unlock()
	worker.checkErrorCollector(context.Background())
	sink.mu.Lock()
	sink.err = nil
	sink.mu.Unlock()
	worker.checkErrorCollector(context.Background())
	if got := sink.keys(); len(got) != 2 || got[1] != "errors.collector_dropped.recovered" {
		t.Fatalf("a recovery that failed to send was not retried: %v", got)
	}
}

func TestFreshReplicaDoesNotAnnounceAnotherReplicasCollectorRecovery(t *testing.T) {
	sink := &fakeSink{}
	store := NewMemoryStore()
	clock := &fakeClock{at: time.Now()}
	var dropped uint64 = 3
	dropping := NewWorker(WorkerOptions{
		Notifier:             newTestNotifier(sink, store, clock, true),
		ErrorCollectorHealth: func() uint64 { return dropped },
	})
	dropping.checkErrorCollector(context.Background())
	if len(sink.keys()) != 1 {
		t.Fatalf("dropped reports did not alert: %v", sink.keys())
	}
	fresh := NewWorker(WorkerOptions{
		Notifier:             newTestNotifier(sink, store, clock, true),
		ErrorCollectorHealth: func() uint64 { return 0 },
	})
	fresh.checkErrorCollector(context.Background())
	if got := sink.keys(); len(got) != 1 {
		t.Fatalf("a replica that never dropped announced %v", got)
	}
	clock.advance(time.Minute)
	dropped = 5
	dropping.checkErrorCollector(context.Background())
	if got := sink.keys(); len(got) != 1 {
		t.Fatalf("the ongoing drop paged again inside its debounce: %v", got)
	}
}
