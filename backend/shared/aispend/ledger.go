package aispend

import (
	"context"
	"errors"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// PostgresLedger writes platform.ai_usage_ledger.
type PostgresLedger struct{ pool *pgxpool.Pool }

// NewPostgresLedger wraps a pool.
func NewPostgresLedger(pool *pgxpool.Pool) *PostgresLedger { return &PostgresLedger{pool: pool} }

var errNoPool = errors.New("aispend: no database pool")

// Append implements Ledger.
func (l *PostgresLedger) Append(ctx context.Context, u Usage, costCents float64, at time.Time) error {
	if l == nil || l.pool == nil {
		return errNoPool
	}
	kind := u.Kind
	if kind != "embedding" {
		kind = "chat"
	}
	provider := u.Provider
	if provider == "" {
		provider = "openai"
	}
	tx, err := l.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if _, err := tx.Exec(ctx, `
insert into platform.ai_usage_ledger
  (occurred_at, provider, model, kind, prompt_tokens, completion_tokens, cost_cents, source)
values ($1, $2, $3, $4, $5, $6, $7, $8)`,
		at.UTC(), provider, u.Model, kind, max(u.PromptTokens, 0), max(u.CompletionTokens, 0), costCents, u.Source); err != nil {
		return err
	}
	if costCents > 0 {
		month := monthStart(at).UTC().Format(time.DateOnly)
		if _, err := tx.Exec(ctx, `
insert into platform.ai_spend_months (spend_month, cost_cents, updated_at)
values ($1::date, $2::numeric, now())
on conflict (spend_month) do update
set cost_cents = platform.ai_spend_months.cost_cents + excluded.cost_cents,
    updated_at = now()`, month, costCents); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

// MonthToDateCents implements Ledger.
func (l *PostgresLedger) MonthToDateCents(ctx context.Context, monthStart time.Time) (float64, error) {
	if l == nil || l.pool == nil {
		return 0, errNoPool
	}
	var cents float64
	err := l.pool.QueryRow(ctx,
		`select coalesce(sum(cost_cents), 0)::float8 from platform.ai_usage_ledger where occurred_at >= $1 and occurred_at < $2`,
		monthStart.UTC(), monthStart.UTC().AddDate(0, 1, 0)).Scan(&cents)
	return cents, err
}

func (l *PostgresLedger) ReserveAccountDay(ctx context.Context, account string, day time.Time, cost float64, ceiling int64) error {
	if l == nil || l.pool == nil {
		return errNoPool
	}
	if ceiling > 0 && cost > float64(ceiling) {
		return ErrAccountDailyCeiling
	}
	tag, err := l.pool.Exec(ctx, `
insert into platform.ai_account_spend_days (profile_id, spend_date, cost_cents)
values ($1::uuid, $2::date, $3::numeric)
on conflict (profile_id, spend_date) do update
set cost_cents = ai_account_spend_days.cost_cents + excluded.cost_cents
where $4::bigint <= 0 or ai_account_spend_days.cost_cents + excluded.cost_cents <= $4::bigint`,
		account, day.UTC().Format(time.DateOnly), cost, ceiling)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrAccountDailyCeiling
	}
	return nil
}

func (l *PostgresLedger) AdjustAccountDay(ctx context.Context, account string, day time.Time, delta float64) error {
	if l == nil || l.pool == nil {
		return errNoPool
	}
	_, err := l.pool.Exec(ctx, `
update platform.ai_account_spend_days set cost_cents = greatest(0, cost_cents + $3::numeric)
where profile_id = $1::uuid and spend_date = $2::date`, account, day.UTC().Format(time.DateOnly), delta)
	return err
}

func (l *PostgresLedger) AddAccountDay(ctx context.Context, account string, day time.Time, cost float64) error {
	return l.ReserveAccountDay(ctx, account, day, cost, 0)
}

func (l *PostgresLedger) AccountDayCents(ctx context.Context, account string, day time.Time) (float64, error) {
	if l == nil || l.pool == nil {
		return 0, errNoPool
	}
	var cents float64
	err := l.pool.QueryRow(ctx, `
select coalesce(sum(cost_cents), 0)::float8 from platform.ai_account_spend_days
where profile_id = $1::uuid and spend_date = $2::date`, account, day.UTC().Format(time.DateOnly)).Scan(&cents)
	return cents, err
}

// MemoryLedger is the in-process ledger for tests.
type MemoryLedger struct {
	mu   sync.Mutex
	rows []memoryRow
	fail error
}

type memoryRow struct {
	at     time.Time
	cost   float64
	u      Usage
	status string
}

// Append implements Ledger.
func (m *MemoryLedger) Append(_ context.Context, u Usage, costCents float64, at time.Time) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.fail != nil {
		return m.fail
	}
	m.rows = append(m.rows, memoryRow{at: at, cost: costCents, u: u})
	return nil
}

// MonthToDateCents implements Ledger.
func (m *MemoryLedger) MonthToDateCents(_ context.Context, monthStart time.Time) (float64, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.fail != nil {
		return 0, m.fail
	}
	var total float64
	nextMonth := monthStart.UTC().AddDate(0, 1, 0)
	for _, r := range m.rows {
		if !r.at.Before(monthStart) && r.at.Before(nextMonth) {
			total += r.cost
		}
	}
	return total, nil
}

// Rows returns a copy of what was appended, for assertions.
func (m *MemoryLedger) Rows() []Usage {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := make([]Usage, 0, len(m.rows))
	for _, r := range m.rows {
		out = append(out, r.u)
	}
	return out
}
