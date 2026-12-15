package aispend

import (
	"context"
	"errors"
	"testing"
	"time"
)

type failingAccountLedger struct{}

func (failingAccountLedger) AddAccountDay(context.Context, string, time.Time, float64) error {
	return errors.New("ledger down")
}

func (failingAccountLedger) AccountDayCents(context.Context, string, time.Time) (float64, error) {
	return 0, errors.New("ledger down")
}

// One account reaching its daily ceiling must not stop another account, and
// the ceiling lifts when the UTC day rolls over.
func TestAccountGuardCapsEachAccountPerUTCDay(t *testing.T) {
	now := time.Date(2026, 11, 1, 23, 30, 0, 0, time.UTC)
	ledger := &MemoryAccountLedger{}
	g := NewAccountGuard(AccountGuardOptions{
		Ledger: ledger, CeilingCents: 5, Now: func() time.Time { return now },
	})
	ctx := context.Background()
	// gpt-4o: 1M prompt tokens = 250 cents; 10k prompt tokens = 2.5 cents.
	usage := Usage{Model: "gpt-4o", PromptTokens: 10_000}

	if err := g.Allow(ctx, "admin-a"); err != nil {
		t.Fatalf("fresh account refused: %v", err)
	}
	g.Record(ctx, "admin-a", usage)
	if err := g.Allow(ctx, "admin-a"); err != nil {
		t.Fatalf("2.5 of 5 cents refused: %v", err)
	}
	g.Record(ctx, "admin-a", usage)
	if err := g.Allow(ctx, "admin-a"); !errors.Is(err, ErrAccountDailyCeiling) {
		t.Fatalf("at the ceiling Allow = %v, want ErrAccountDailyCeiling", err)
	}
	if err := g.Allow(ctx, "admin-b"); err != nil {
		t.Fatalf("another account was capped by admin-a's spend: %v", err)
	}

	now = now.Add(time.Hour) // 00:30 UTC the next day
	if err := g.Allow(ctx, "admin-a"); err != nil {
		t.Fatalf("the ceiling did not lift on the next UTC day: %v", err)
	}
}

func TestAccountGuardIsOptionalButCappedCallsRequireLedger(t *testing.T) {
	ctx := context.Background()
	ledger := &MemoryAccountLedger{}
	uncapped := NewAccountGuard(AccountGuardOptions{Ledger: ledger})
	uncapped.Record(ctx, "a", Usage{Model: "gpt-4o", PromptTokens: 10_000_000})
	if err := uncapped.Allow(ctx, "a"); err != nil {
		t.Fatalf("an uncapped guard refused: %v", err)
	}
	if spent, _ := ledger.AccountDayCents(ctx, "a", time.Now()); spent <= 0 {
		t.Fatal("an uncapped guard still has to record usage")
	}
	var nilGuard *AccountGuard
	nilGuard.Record(ctx, "a", Usage{Model: "gpt-4o", PromptTokens: 1})
	if err := nilGuard.Allow(ctx, "a"); err != nil {
		t.Fatal(err)
	}
	broken := NewAccountGuard(AccountGuardOptions{Ledger: failingAccountLedger{}, CeilingCents: 1})
	broken.Record(ctx, "a", Usage{Model: "gpt-4o", PromptTokens: 1})
	if err := broken.Allow(ctx, "a"); !errors.Is(err, ErrSpendUnavailable) {
		t.Fatalf("an unreadable ledger must block paid calls: %v", err)
	}
	if err := NewAccountGuard(AccountGuardOptions{CeilingCents: 1}).Allow(ctx, "a"); !errors.Is(err, ErrSpendUnavailable) {
		t.Fatalf("missing ledger must block capped calls: %v", err)
	}
}

func TestAccountDailyCeilingFromEnv(t *testing.T) {
	const name = "AISPEND_TEST_ACCOUNT_DAILY_CEILING"
	for _, tc := range []struct {
		raw  string
		want int64
	}{{"", 500}, {"250", 250}, {"0", 0}, {"-3", 500}, {"lots", 500}} {
		t.Setenv(name, tc.raw)
		if got := AccountDailyCeilingFromEnv(name, 500); got != tc.want {
			t.Fatalf("%q -> %d, want %d", tc.raw, got, tc.want)
		}
	}
}

type deadlineLedger struct{ sawDeadline, sawCancelled bool }

func (l *deadlineLedger) Append(ctx context.Context, _ Usage, _ float64, _ time.Time) error {
	_, l.sawDeadline = ctx.Deadline()
	l.sawCancelled = ctx.Err() != nil
	return nil
}

func (*deadlineLedger) MonthToDateCents(context.Context, time.Time) (float64, error) { return 0, nil }

func (l *deadlineLedger) AddAccountDay(ctx context.Context, _ string, _ time.Time, _ float64) error {
	_, l.sawDeadline = ctx.Deadline()
	l.sawCancelled = ctx.Err() != nil
	return nil
}

func (*deadlineLedger) AccountDayCents(context.Context, string, time.Time) (float64, error) {
	return 0, nil
}

// Spend writes outlive the caller's cancellation, but a stalled ledger held
// them forever: WithoutCancel also dropped every deadline.
func TestSpendWritesSurviveCancellationButAreBounded(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()

	platform := &deadlineLedger{}
	NewGuard(GuardOptions{Ledger: platform}).Record(ctx, Usage{Model: "gpt-4o-mini", PromptTokens: 10})
	if !platform.sawDeadline || platform.sawCancelled {
		t.Fatalf("platform write deadline=%v cancelled=%v, want a bounded, uncancelled write", platform.sawDeadline, platform.sawCancelled)
	}
	account := &deadlineLedger{}
	NewAccountGuard(AccountGuardOptions{Ledger: account}).Record(ctx, "acct", Usage{Model: "gpt-4o-mini", PromptTokens: 10})
	if !account.sawDeadline || account.sawCancelled {
		t.Fatalf("account write deadline=%v cancelled=%v, want a bounded, uncancelled write", account.sawDeadline, account.sawCancelled)
	}
}
