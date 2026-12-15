package aispend

import (
	"context"
	"errors"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestReservationsShareBudgetAcrossGuards(t *testing.T) {
	ledger := &MemoryLedger{}
	guards := []*Guard{NewGuard(GuardOptions{Ledger: ledger, CeilingCents: 10}), NewGuard(GuardOptions{Ledger: ledger, CeilingCents: 10})}
	var accepted atomic.Int32
	var wg sync.WaitGroup
	for i := 0; i < 100; i++ {
		wg.Go(func() {
			_, err := guards[i%2].ReserveSpend(context.Background(), "gpt-4o", "chat", "test", 4000, 0)
			if err == nil {
				accepted.Add(1)
			} else if !errors.Is(err, ErrSpendCeiling) {
				t.Errorf("reserve: %v", err)
			}
		})
	}
	wg.Wait()
	if accepted.Load() != 10 {
		t.Fatalf("accepted %d, want 10", accepted.Load())
	}
}

func TestReservationSettlesOnceAndUncertainCostsSurviveRestart(t *testing.T) {
	ctx := context.Background()
	ledger := &MemoryLedger{}
	g := NewGuard(GuardOptions{Ledger: ledger, CeilingCents: 2})
	settle, err := g.ReserveSpend(ctx, "gpt-4o", "chat", "test", 4000, 0)
	if err != nil {
		t.Fatal(err)
	}
	cancelled, cancel := context.WithCancel(ctx)
	cancel()
	if err := settle(cancelled, 1000, 0, true); err != nil {
		t.Fatal(err)
	}
	if err := settle(ctx, 0, 0, true); err != nil {
		t.Fatal(err)
	}
	if got, _ := ledger.MonthToDateCents(ctx, monthStart(time.Now())); got != .25 {
		t.Fatalf("settled %v", got)
	}
	unknown, err := g.ReserveSpend(ctx, "gpt-4o", "chat", "test", 4000, 0)
	if err != nil {
		t.Fatal(err)
	}
	if err := unknown(ctx, 0, 0, false); err != nil {
		t.Fatal(err)
	}
	restarted := NewGuard(GuardOptions{Ledger: ledger, CeilingCents: 2})
	if _, err := restarted.ReserveSpend(ctx, "gpt-4o", "chat", "test", 4000, 0); !errors.Is(err, ErrSpendCeiling) {
		t.Fatalf("uncertain hold lost: %v", err)
	}
}

func TestReservationFailsClosedAndRespectsKillSwitch(t *testing.T) {
	ctx := context.Background()
	for _, g := range []*Guard{
		NewGuard(GuardOptions{CeilingCents: 1}),
		NewGuard(GuardOptions{Ledger: &MemoryLedger{fail: errors.New("down")}, CeilingCents: 1}),
	} {
		if _, err := g.ReserveSpend(ctx, "gpt-4o", "chat", "test", 1, 1); !errors.Is(err, ErrSpendUnavailable) {
			t.Fatalf("failed open: %v", err)
		}
	}
	g := NewGuard(GuardOptions{Ledger: &MemoryLedger{}, KillSwitch: func() bool { return true }})
	if _, err := g.ReserveSpend(ctx, "gpt-4o", "chat", "test", 1, 1); !errors.Is(err, ErrKillSwitch) {
		t.Fatalf("ignored kill: %v", err)
	}
}

func TestAccountReservationsDoNotOverspendOrLeakAcrossDays(t *testing.T) {
	ctx := context.Background()
	ledger := &MemoryAccountLedger{}
	now := time.Date(2026, 11, 19, 23, 59, 0, 0, time.UTC)
	g := NewAccountGuard(AccountGuardOptions{Ledger: ledger, CeilingCents: 1, Now: func() time.Time { return now }})
	settle, err := g.ReserveSpend(ctx, "a", "gpt-4o", 4000, 0)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := g.ReserveSpend(ctx, "a", "gpt-4o", 1, 0); !errors.Is(err, ErrAccountDailyCeiling) {
		t.Fatalf("overspent: %v", err)
	}
	if _, err := g.ReserveSpend(ctx, "b", "gpt-4o", 4000, 0); err != nil {
		t.Fatal(err)
	}
	now = now.Add(time.Minute)
	if _, err := g.ReserveSpend(ctx, "a", "gpt-4o", 4000, 0); err != nil {
		t.Fatal(err)
	}
	if err := settle(ctx, 0, 0, true); err != nil {
		t.Fatal(err)
	}
	if spent, _ := ledger.AccountDayCents(ctx, "a", now); spent != 1 {
		t.Fatalf("old settlement changed today's budget: %v", spent)
	}
}

type droppedSettlementAck struct {
	*MemoryLedger
	writes atomic.Int32
}

func (l *droppedSettlementAck) Settle(ctx context.Context, id int64, u Usage, cost float64, known bool) error {
	if err := l.MemoryLedger.Settle(ctx, id, u, cost, known); err != nil {
		return err
	}
	if l.writes.Add(1) == 1 {
		return errors.New("connection closed after commit")
	}
	return nil
}

func TestSettlementRecoversAnAmbiguousLedgerWrite(t *testing.T) {
	ledger := &droppedSettlementAck{MemoryLedger: &MemoryLedger{}}
	g := NewGuard(GuardOptions{Ledger: ledger, CeilingCents: 4})
	settle, err := g.ReserveSpend(t.Context(), "gpt-4o", "chat", "test", 8000, 0)
	if err != nil {
		t.Fatal(err)
	}
	if err := settle(t.Context(), 1000, 0, true); err != nil {
		t.Fatalf("ambiguous write not reconciled: %v", err)
	}
	if got, err := ledger.MonthToDateCents(t.Context(), monthStart(time.Now())); err != nil || got != .25 || ledger.writes.Load() != 2 {
		t.Fatalf("cost=%v writes=%d error=%v", got, ledger.writes.Load(), err)
	}
}

func TestFinalUsageReconcilesPreviouslyUncertainHold(t *testing.T) {
	ledger := &MemoryLedger{}
	g := NewGuard(GuardOptions{Ledger: ledger, CeilingCents: 4})
	settle, err := g.ReserveSpend(t.Context(), "gpt-4o", "chat", "test", 8000, 0)
	if err != nil {
		t.Fatal(err)
	}
	for _, known := range []bool{false, true, true} {
		if err := settle(t.Context(), 1000, 0, known); err != nil {
			t.Fatal(err)
		}
	}
	if got, err := ledger.MonthToDateCents(t.Context(), monthStart(time.Now())); err != nil || got != .25 {
		t.Fatalf("settled cost=%v error=%v", got, err)
	}
}

type countingReservationLedger struct {
	*MemoryLedger
	mtdCalls atomic.Int32
}

func (l *countingReservationLedger) MonthToDateCents(ctx context.Context, m time.Time) (float64, error) {
	l.mtdCalls.Add(1)
	return l.MemoryLedger.MonthToDateCents(ctx, m)
}

type recordingAlerter struct {
	mu   sync.Mutex
	keys []string
}

func (a *recordingAlerter) Alert(_ context.Context, key, _, _, _ string) {
	a.mu.Lock()
	a.keys = append(a.keys, key)
	a.mu.Unlock()
}

// Regression test (F002): ReserveSpend and Settle must update the cached
// month-to-date total incrementally rather than invalidating the spend cache
// right before checkLevels and forcing a full-month ledger scan on every call.
func TestReservationSettlementAvoidsRedundantFullMonthScans(t *testing.T) {
	ctx := context.Background()
	now := time.Date(2026, 12, 10, 12, 0, 0, 0, time.UTC)
	ledger := &countingReservationLedger{MemoryLedger: &MemoryLedger{}}
	alerter := &recordingAlerter{}
	g := NewGuard(GuardOptions{
		Ledger:       ledger,
		Alerts:       alerter,
		CeilingCents: 10,
		Now:          func() time.Time { return now },
		CacheTTL:     time.Minute,
	})

	// Warm the cache once (1 MonthToDateCents call).
	if mtd, err := g.MonthToDateCents(ctx); err != nil || mtd != 0 {
		t.Fatalf("initial mtd=%v err=%v", mtd, err)
	}

	// Run 9 reservations of 1 cent each (gpt-4o: 4000 input tokens = 1 cent),
	// settling each to 1 cent (except one uncertain hold that keeps its 1-cent hold).
	for i := 0; i < 9; i++ {
		settle, err := g.ReserveSpend(ctx, "gpt-4o", "chat", "test", 4000, 0)
		if err != nil {
			t.Fatalf("reserve %d: %v", i, err)
		}
		if i == 4 {
			if err := settle(ctx, 0, 0, false); err != nil {
				t.Fatalf("uncertain settle %d: %v", i, err)
			}
			continue
		}
		if err := settle(ctx, 4000, 0, true); err != nil {
			t.Fatalf("settle %d: %v", i, err)
		}
	}

	if got := ledger.mtdCalls.Load(); got != 1 {
		t.Fatalf("MonthToDateCents scans = %d, want 1 (no per-settlement cache invalidation)", got)
	}
	if mtd, err := g.MonthToDateCents(ctx); err != nil || mtd != 9 {
		t.Fatalf("cached mtd = %v err=%v, want 9", mtd, err)
	}
	alerter.mu.Lock()
	alerts := append([]string(nil), alerter.keys...)
	alerter.mu.Unlock()
	if len(alerts) != 1 || alerts[0] != "aispend.ceiling.80.2026-12" {
		t.Fatalf("alerts = %v, want [aispend.ceiling.80.2026-12]", alerts)
	}
}
