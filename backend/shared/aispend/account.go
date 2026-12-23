package aispend

import (
	"context"
	"errors"
	"log/slog"
	"strconv"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/shared/config"
)

// ErrAccountDailyCeiling is the answer once one account's priced spend for the
// UTC day has reached its AccountGuard ceiling. The platform-wide Guard can
// still have budget left: this stops one account from spending it all.
var ErrAccountDailyCeiling = errors.New("aispend: daily AI spend ceiling reached for this account")

// AccountLedger keeps each account's priced spend per UTC day.
type AccountLedger interface {
	AddAccountDay(ctx context.Context, account string, day time.Time, costCents float64) error
	AccountDayCents(ctx context.Context, account string, day time.Time) (float64, error)
}

// AccountGuard caps what one account may spend of the platform's AI budget in
// a UTC day. An unreadable ledger blocks paid calls when a ceiling is enabled.
// Calls on the account's own key (BYOK) are never routed here.
type AccountGuard struct {
	ledger  AccountLedger
	prices  *PriceTable
	ceiling int64
	now     func() time.Time
}

// AccountGuardOptions configures an AccountGuard. CeilingCents <= 0 means no
// ceiling; usage is still recorded.
type AccountGuardOptions struct {
	Ledger       AccountLedger
	Prices       *PriceTable
	CeilingCents int64
	Now          func() time.Time
}

// NewAccountGuard builds an account guard. A capped guard requires a ledger.
func NewAccountGuard(opts AccountGuardOptions) *AccountGuard {
	g := &AccountGuard{ledger: opts.Ledger, prices: opts.Prices, ceiling: opts.CeilingCents, now: opts.Now}
	if g.prices == nil {
		g.prices = NewPriceTable()
	}
	if g.now == nil {
		g.now = time.Now
	}
	return g
}

// AccountDailyCeilingFromEnv reads a per-account daily ceiling in cents from
// the named variable. Unset or invalid is def; an explicit 0 turns the ceiling
// off.
func AccountDailyCeilingFromEnv(name string, def int64) int64 {
	raw := config.String(name)
	if raw == "" {
		return def
	}
	n, err := strconv.ParseInt(raw, 10, 64)
	if err != nil || n < 0 {
		slog.Warn("aispend: ignoring an invalid per-account daily ceiling", "var", name)
		return def
	}
	if n == 0 {
		slog.Warn("aispend: per-account daily AI ceiling turned off", "var", name)
	}
	return n
}

// CeilingCents is the configured daily ceiling, 0 when uncapped.
func (g *AccountGuard) CeilingCents() int64 {
	if g == nil {
		return 0
	}
	return g.ceiling
}

// Allow reports whether account may make another call today.
func (g *AccountGuard) Allow(ctx context.Context, account string) error {
	if g == nil || g.ceiling <= 0 {
		return nil
	}
	if g.ledger == nil {
		return ErrSpendUnavailable
	}
	spent, err := g.ledger.AccountDayCents(ctx, account, dayStart(g.now()))
	if err != nil {
		slog.Warn("aispend: account daily spend read failed; refusing paid AI call", "error", err)
		return ErrSpendUnavailable
	}
	if spent >= float64(g.ceiling) {
		return ErrAccountDailyCeiling
	}
	return nil
}

// Record prices one usage and adds it to account's day. Like Guard.Record it
// never fails the caller and is not dropped on cancellation: the money is
// already spent.
func (g *AccountGuard) Record(ctx context.Context, account string, u Usage) {
	if g == nil || g.ledger == nil {
		return
	}
	cost := g.prices.Price(u.Model).Cost(u.PromptTokens, u.CompletionTokens)
	writeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), ledgerWriteTimeout)
	defer cancel()
	if err := g.ledger.AddAccountDay(writeCtx, account, dayStart(g.now()), cost); err != nil {
		slog.Warn("aispend: account daily spend write failed", "model", u.Model, "error", err)
	}
}

func dayStart(t time.Time) time.Time {
	t = t.UTC()
	return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, time.UTC)
}

// MemoryAccountLedger is the in-process AccountLedger for tests and for a
// server running without a database.
type MemoryAccountLedger struct {
	mu   sync.Mutex
	days map[string]float64
}

func memoryAccountKey(account string, day time.Time) string {
	return dayStart(day).Format("2006-01-02") + "\x00" + account
}

// AddAccountDay implements AccountLedger.
func (m *MemoryAccountLedger) AddAccountDay(_ context.Context, account string, day time.Time, costCents float64) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.days == nil {
		m.days = map[string]float64{}
	}
	m.days[memoryAccountKey(account, day)] += max(costCents, 0)
	return nil
}

// AccountDayCents implements AccountLedger.
func (m *MemoryAccountLedger) AccountDayCents(_ context.Context, account string, day time.Time) (float64, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.days[memoryAccountKey(account, day)], nil
}
