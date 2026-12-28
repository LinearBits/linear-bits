package aispend

import (
	"context"
	"errors"
	"math"
	"strings"
	"testing"
	"time"
)

type fakeAlerter struct{ keys []string }

func (f *fakeAlerter) Alert(_ context.Context, key, _, _, _ string) { f.keys = append(f.keys, key) }

func TestPriceTableResolvesDatedVariantsAndFallsBackHigh(t *testing.T) {
	table := NewPriceTable()
	if got := table.Price("gpt-4o-2024-08-06"); got != DefaultPrices["gpt-4o"] {
		t.Fatalf("dated variant priced %+v", got)
	}
	if got := table.Price("GPT-4O-MINI"); got != DefaultPrices["gpt-4o-mini"] {
		t.Fatalf("case-insensitive lookup priced %+v", got)
	}
	if got := table.Price("some-new-model"); got != FallbackPrice {
		t.Fatalf("unknown model priced %+v, want the fallback", got)
	}
	for _, p := range DefaultPrices {
		if p.InputCentsPerMillion > FallbackPrice.InputCentsPerMillion ||
			p.OutputCentsPerMillion > FallbackPrice.OutputCentsPerMillion {
			t.Fatalf("fallback must be at least as expensive as every known model: %+v", p)
		}
	}
	// A premium sibling is not a dated variant of its base row.
	for _, model := range []string{"gpt-5-pro-2025-10-06", "gpt-4.5-preview"} {
		if got := table.Price(model); got == DefaultPrices["gpt-5"] || got == DefaultPrices["gpt-4o"] {
			t.Fatalf("%s priced as a cheaper base model: %+v", model, got)
		}
	}
	if got := table.Price("gpt-4o-audio-preview"); got != FallbackPrice {
		t.Fatalf("an unlisted gpt-4o sibling priced %+v, want the fallback", got)
	}
	if got := table.Price("o3-mini-2025-01-31"); got != DefaultPrices["o3-mini"] {
		t.Fatalf("dated o3-mini priced %+v", got)
	}
	if err := table.ApplyOverrides(`{"gpt-4o":{"input":1,"output":2},"bad":{"input":-1}}`); err != nil {
		t.Fatal(err)
	}
	if got := table.Price("gpt-4o"); got.InputCentsPerMillion != 1 || got.OutputCentsPerMillion != 2 {
		t.Fatalf("override not applied: %+v", got)
	}
	if got := table.Price("bad"); got != FallbackPrice {
		t.Fatal("a negative override must be ignored")
	}
	if err := table.ApplyOverrides(`{" GPT-5-Mini ":{"input":3,"output":4}}`); err != nil {
		t.Fatal(err)
	}
	if got := table.Price("gpt-5-mini"); got.InputCentsPerMillion != 3 || got.OutputCentsPerMillion != 4 {
		t.Fatalf("mixed-case override key not applied: %+v", got)
	}
	if got := (ModelPrice{InputCentsPerMillion: 100, OutputCentsPerMillion: 100}).Cost(-1_000_000, 1_000_000); math.Abs(got-100) > 1e-9 {
		t.Fatalf("negative token count must not discount cost: %v", got)
	}
	if err := table.ApplyOverrides(`not json`); err == nil {
		t.Fatal("malformed overrides must error")
	}
}

func TestCostIsCentsPerMillionTokens(t *testing.T) {
	p := ModelPrice{InputCentsPerMillion: 250, OutputCentsPerMillion: 1000}
	if got := p.Cost(1_000_000, 500_000); math.Abs(got-750) > 1e-9 {
		t.Fatalf("cost = %v, want 750", got)
	}
	if got := p.Cost(0, 0); got != 0 {
		t.Fatalf("zero usage cost %v", got)
	}
	if got := DefaultPrices["text-embedding-3-small"].Cost(10_000, 0); math.Abs(got-0.02) > 1e-9 {
		t.Fatalf("embedding cost = %v", got)
	}
}

func TestGuardCeilingKillSwitchAndAlerts(t *testing.T) {
	ledger := &MemoryLedger{}
	alerts := &fakeAlerter{}
	clock := time.Date(2026, 10, 15, 12, 0, 0, 0, time.UTC)
	killed := false
	g := NewGuard(GuardOptions{
		Ledger: ledger, Alerts: alerts, CeilingCents: 1000,
		KillSwitch: func() bool { return killed },
		Now:        func() time.Time { return clock },
		CacheTTL:   time.Nanosecond,
	})
	ctx := context.Background()
	if err := g.Allow(ctx); err != nil {
		t.Fatalf("fresh month refused: %v", err)
	}
	// 3M input tokens of gpt-4o = 750 cents = 75%: no alert yet.
	g.Record(ctx, Usage{Model: "gpt-4o", Kind: "chat", PromptTokens: 3_000_000, Source: "resume"})
	if len(alerts.keys) != 0 {
		t.Fatalf("alerted below 80%%: %v", alerts.keys)
	}
	// +100 cents = 85%: one 80% alert, once.
	g.Record(ctx, Usage{Model: "gpt-4o", Kind: "chat", PromptTokens: 400_000})
	g.Record(ctx, Usage{Model: "gpt-4o", Kind: "chat", PromptTokens: 1})
	if len(alerts.keys) != 1 || alerts.keys[0] != "aispend.ceiling.80.2026-10" {
		t.Fatalf("80%% alert = %v", alerts.keys)
	}
	if err := g.Allow(ctx); err != nil {
		t.Fatalf("below ceiling refused: %v", err)
	}
	g.Record(ctx, Usage{Model: "gpt-4o", Kind: "chat", PromptTokens: 1_000_000})
	if err := g.Allow(ctx); !errors.Is(err, ErrSpendCeiling) {
		t.Fatalf("over ceiling allowed: %v", err)
	}
	if len(alerts.keys) != 2 || alerts.keys[1] != "aispend.ceiling.100.2026-10" {
		t.Fatalf("100%% alert = %v", alerts.keys)
	}
	if mtd, _ := g.MonthToDateCents(ctx); mtd < 1000 {
		t.Fatalf("mtd = %v", mtd)
	}
	// A new month rolls the ledger window and re-arms the alerts.
	clock = time.Date(2026, 11, 1, 0, 0, 1, 0, time.UTC)
	if err := g.Allow(ctx); err != nil {
		t.Fatalf("new month still refused: %v", err)
	}
	killed = true
	if err := g.Allow(ctx); !errors.Is(err, ErrKillSwitch) {
		t.Fatalf("kill switch ignored: %v", err)
	}
	killed = false
	if rows := ledger.Rows(); len(rows) != 4 || rows[0].Source != "resume" {
		t.Fatalf("ledger rows %+v", rows)
	}
}

func TestGuardFailsClosedOnLedgerErrorsAndIsOptional(t *testing.T) {
	ledger := &MemoryLedger{fail: errors.New("db down")}
	g := NewGuard(GuardOptions{Ledger: ledger, CeilingCents: 1, CacheTTL: time.Nanosecond})
	if err := g.Allow(context.Background()); !errors.Is(err, ErrSpendUnavailable) {
		t.Fatalf("unreadable ledger must block paid calls: %v", err)
	}
	if err := NewGuard(GuardOptions{CeilingCents: 1}).Allow(context.Background()); !errors.Is(err, ErrSpendUnavailable) {
		t.Fatalf("missing ledger must block capped calls: %v", err)
	}
	g.Record(context.Background(), Usage{Model: "gpt-4o", PromptTokens: 10})
	var nilGuard *Guard
	if err := nilGuard.Allow(context.Background()); err != nil {
		t.Fatal("nil guard must allow")
	}
	nilGuard.Record(context.Background(), Usage{})
	uncapped := NewGuard(GuardOptions{Ledger: &MemoryLedger{}})
	uncapped.Record(context.Background(), Usage{Model: "gpt-4o", PromptTokens: 100_000_000})
	if err := uncapped.Allow(context.Background()); err != nil {
		t.Fatalf("no ceiling must allow: %v", err)
	}
}

func TestNewGuardFromEnvReadsCeilingAndKillSwitch(t *testing.T) {
	t.Setenv("OPENAI_MONTHLY_CEILING_CENTS", "2500")
	t.Setenv("OPENAI_KILL_SWITCH", "true")
	g := NewGuardFromEnv(&MemoryLedger{}, nil)
	if g.CeilingCents() != 2500 {
		t.Fatalf("ceiling = %d", g.CeilingCents())
	}
	if err := g.Allow(context.Background()); !errors.Is(err, ErrKillSwitch) {
		t.Fatalf("kill switch env ignored: %v", err)
	}
	t.Setenv("OPENAI_KILL_SWITCH", "")
	if err := g.Allow(context.Background()); err != nil {
		t.Fatalf("kill switch off still refused: %v", err)
	}
}

func TestFormatCents(t *testing.T) {
	if got := formatCents(123456); !strings.HasPrefix(got, "$1234.56") {
		t.Fatalf("formatCents = %s", got)
	}
}

type gatedRefreshLedger struct {
	*MemoryLedger
	inRead  chan struct{}
	release chan struct{}
	once    bool
}

func (l *gatedRefreshLedger) MonthToDateCents(ctx context.Context, start time.Time) (float64, error) {
	v, err := l.MemoryLedger.MonthToDateCents(ctx, start)
	if !l.once {
		l.once = true
		close(l.inRead)
		<-l.release
	}
	return v, err
}

func TestGuardConcurrentRefreshPreservesRecordedSpend(t *testing.T) {
	ctx := context.Background()
	now := time.Date(2026, 10, 14, 12, 0, 0, 0, time.UTC)
	base := &MemoryLedger{}
	// Seed 900 cents (~3.6M prompt tokens on gpt-4o @ $2.50 / 1M = 250 cents / 1M).
	_ = base.Append(ctx, Usage{Model: "gpt-4o"}, 900, now)
	gated := &gatedRefreshLedger{
		MemoryLedger: base,
		inRead:       make(chan struct{}),
		release:      make(chan struct{}),
	}
	alerts := &fakeAlerter{}
	g := NewGuard(GuardOptions{
		Ledger:       gated,
		Alerts:       alerts,
		CeilingCents: 1000,
		Now:          func() time.Time { return now },
		CacheTTL:     time.Minute,
	})

	allowDone := make(chan error, 1)
	go func() {
		allowDone <- g.Allow(ctx)
	}()
	// Wait until Goroutine A has read 900 cents and is paused before caching it.
	<-gated.inRead

	// Record 200 cents (800k prompt tokens @ 250 cents/1M = 200 cents -> total 1100 >= 1000 ceiling).
	recordDone := make(chan struct{})
	go func() {
		g.Record(ctx, Usage{Model: "gpt-4o", Kind: "chat", PromptTokens: 800_000})
		close(recordDone)
	}()
	// Give Record time to append to base.MemoryLedger before releasing Goroutine A.
	for len(base.Rows()) < 2 {
		time.Sleep(time.Millisecond)
	}
	close(gated.release)

	if err := <-allowDone; err != nil && !errors.Is(err, ErrSpendCeiling) {
		t.Fatalf("unexpected first Allow error: %v", err)
	}
	<-recordDone

	if err := g.Allow(ctx); !errors.Is(err, ErrSpendCeiling) {
		t.Fatalf("expected spend ceiling after concurrent Record, got %v", err)
	}
}

func TestMonthTotalExcludesNextMonthAtYearBoundary(t *testing.T) {
	ctx := context.Background()
	month := time.Date(2025, 12, 1, 0, 0, 0, 0, time.UTC)
	ledger := &MemoryLedger{}
	for i, when := range []time.Time{month, month.AddDate(0, 1, 0)} {
		if err := ledger.Append(ctx, Usage{}, float64(i+1), when); err != nil {
			t.Fatal(err)
		}
	}
	if got, err := ledger.MonthToDateCents(ctx, month); err != nil || got != 1 {
		t.Fatalf("December total=%v err=%v", got, err)
	}
}

func TestCanceledSpendReaderCanLeaveDuringAnotherRefresh(t *testing.T) {
	ledger := &gatedRefreshLedger{MemoryLedger: &MemoryLedger{}, inRead: make(chan struct{}), release: make(chan struct{})}
	g := NewGuard(GuardOptions{Ledger: ledger})
	finished := make(chan struct{})
	go func() { defer close(finished); _, _ = g.MonthToDateCents(context.Background()) }()
	<-ledger.inRead
	defer func() { close(ledger.release); <-finished }()
	ctx, cancel := context.WithCancel(context.Background())
	res := make(chan error, 1)
	go func() { _, err := g.MonthToDateCents(ctx); res <- err }()
	cancel()
	select {
	case err := <-res:
		if !errors.Is(err, context.Canceled) {
			t.Fatal(err)
		}
	case <-time.After(time.Second):
		t.Fatal("canceled reader waited behind an unrelated database query")
	}
}

func TestIncompletePriceOverridesPreserveMetering(t *testing.T) {
	table := NewPriceTable()
	before := table.Price("gpt-4o")
	if err := table.ApplyOverrides(`{"gpt-4o":{"output":4},"unpriced":null}`); err != nil {
		t.Fatal(err)
	}
	if got := table.Price("gpt-4o"); got != before {
		t.Errorf("incomplete override replaced a configured price: %#v", got)
	}
	if got := table.Price("unpriced"); got != FallbackPrice {
		t.Errorf("null entry disabled fallback metering: %#v", got)
	}
}
