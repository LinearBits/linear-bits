package opsalert

import (
	"context"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/shared/erpcontract"
)

type fakeERP struct {
	ops erpcontract.OperationsSnapshot
}

func (f *fakeERP) Operations(context.Context) erpcontract.OperationsSnapshot { return f.ops }

func erpBacklog(at time.Time, ids ...string) erpcontract.OperationsBacklog {
	b := erpcontract.OperationsBacklog{Count: int64(len(ids))}
	for _, id := range ids {
		b.Items = append(b.Items, erpcontract.OperationsItem{ID: id, Label: "sale.completed", Since: at})
	}
	return b
}

func newERPWorker() (*Worker, *fakeERP, *fakeSink, *fakeClock) {
	sink, clock, erp := &fakeSink{}, &fakeClock{at: time.Date(2026, 12, 22, 9, 0, 0, 0, time.UTC)}, &fakeERP{}
	w := NewWorker(WorkerOptions{Notifier: newTestNotifier(sink, NewMemoryStore(), clock, true), Now: clock.now, ERP: erp})
	return w, erp, sink, clock
}

func TestERPDeadLetterPagesOncePerItemAndRecovers(t *testing.T) {
	w, erp, sink, clock := newERPWorker()
	ctx := context.Background()
	w.checkERP(ctx)
	if got := sink.keys(); len(got) != 0 {
		t.Fatalf("a healthy ERP paged: %v", got)
	}

	erp.ops.DeadLetters = erpBacklog(clock.at, "one")
	w.checkERP(ctx)
	clock.advance(2 * time.Hour)
	w.checkERP(ctx)
	if got := sink.keys(); !slices.Equal(got, []string{"erp.dead_letters"}) {
		t.Fatalf("one dead letter paged %v, want once", got)
	}

	erp.ops.DeadLetters = erpBacklog(clock.at, "one", "two")
	w.checkERP(ctx)
	if got := sink.keys(); len(got) != 2 {
		t.Fatalf("a new dead letter did not page: %v", got)
	}
	if msg := sink.events[1].Message; !strings.HasPrefix(msg, "2 ") || strings.Count(msg, "sale.completed") != 1 {
		t.Fatalf("message = %q, want both counted and only the new one named", msg)
	}

	// Still waiting the next day: reminded.
	clock.advance(25 * time.Hour)
	w.checkERP(ctx)
	if got := sink.keys(); len(got) != 3 {
		t.Fatalf("a day later: %v", got)
	}

	erp.ops.DeadLetters = erpcontract.OperationsBacklog{}
	w.checkERP(ctx)
	w.checkERP(ctx)
	if len(sink.events) != 4 || sink.events[3].Severity != SeverityRecovered {
		t.Fatalf("after replay: %+v", sink.events)
	}
}

func TestERPChecksEachSignal(t *testing.T) {
	w, erp, sink, clock := newERPWorker()
	ctx := context.Background()
	erp.ops = erpcontract.OperationsSnapshot{
		JournalRequests:    erpBacklog(clock.at, "j"),
		FailedJobs:         erpBacklog(clock.at, "revenue-recognition@2026-12-22T00:45:00Z"),
		OldestEventSeconds: 301,
		AuditRowsLost:      2,
	}
	w.checkERP(ctx)
	want := []string{"erp.journal_requests", "erp.failed_jobs", "erp.events_late", "erp.audit_lost"}
	if got := sink.keys(); !slices.Equal(got, want) {
		t.Fatalf("paged %v, want %v", got, want)
	}

	// The lost rows stay in the counter: only a further loss pages again.
	erp.ops = erpcontract.OperationsSnapshot{AuditRowsLost: 2, OldestEventSeconds: 300}
	w.checkERP(ctx)
	for _, e := range sink.events[len(want):] {
		if e.Severity != SeverityRecovered {
			t.Fatalf("unexpected page after recovery: %+v", e)
		}
	}
	if len(sink.events) != 2*len(want) {
		t.Fatalf("%d events, want a recovery for each", len(sink.events))
	}
}

func TestERPBackupPagesOnceADayWhileLate(t *testing.T) {
	w, erp, sink, clock := newERPWorker()
	ctx := context.Background()
	w.checkERP(ctx)
	if len(sink.events) != 0 {
		t.Fatalf("a server no backup reported to paged: %+v", sink.events)
	}
	made := clock.at.Add(-50 * time.Hour)
	erp.ops.Backup = erpcontract.OperationsBackup{LastGoodAt: &made, LimitHours: 36, Late: true, LastError: "the disk is full"}
	w.checkERP(ctx)
	clock.at = clock.at.Add(time.Hour)
	w.checkERP(ctx)
	if got := sink.keys(); !slices.Equal(got, []string{"erp.backup_late"}) {
		t.Fatalf("paged %v", got)
	}
	if msg := sink.events[0].Message; !strings.Contains(msg, "less than 36 hours old. The last try failed: the disk is full.") {
		t.Fatalf("message = %s", msg)
	}
	clock.at = clock.at.Add(24 * time.Hour)
	w.checkERP(ctx)
	if got := sink.keys(); len(got) != 2 {
		t.Fatalf("a day later: %v", got)
	}
	erp.ops.Backup = erpcontract.OperationsBackup{LastGoodAt: &clock.at, LimitHours: 36}
	w.checkERP(ctx)
	if last := sink.events[len(sink.events)-1]; last.Severity != SeverityRecovered {
		t.Fatalf("after a new backup: %+v", last)
	}
}

// A part that could not be read is unknown: it neither pages nor recovers.
func TestERPUnreadPartKeepsItsState(t *testing.T) {
	w, erp, sink, clock := newERPWorker()
	ctx := context.Background()
	erp.ops.DeadLetters = erpBacklog(clock.at, "one")
	w.checkERP(ctx)
	erp.ops = erpcontract.OperationsSnapshot{Unavailable: []string{"dead_letters", "oldest_event", "journal_requests", "jobs"}}
	w.checkERP(ctx)
	if got := sink.keys(); len(got) != 1 {
		t.Fatalf("an unread part changed the alert: %v", got)
	}
}
