package aispend

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

func (l *PostgresLedger) Reserve(ctx context.Context, u Usage, cost float64, ceiling int64, at time.Time) (int64, error) {
	if l == nil || l.pool == nil {
		return 0, errNoPool
	}
	if ceiling > 0 && cost > float64(ceiling) {
		return 0, ErrSpendCeiling
	}
	tx, err := l.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return 0, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	month := monthStart(at).UTC().Format(time.DateOnly)
	tag, err := tx.Exec(ctx, `
		insert into platform.ai_spend_months (spend_month, cost_cents, updated_at)
		values ($1::date, $2::numeric, now())
		on conflict (spend_month) do update
		set cost_cents = platform.ai_spend_months.cost_cents + excluded.cost_cents,
		    updated_at = now()
		where $3::bigint <= 0
		   or platform.ai_spend_months.cost_cents + excluded.cost_cents <= $3::bigint`,
		month, cost, ceiling)
	if err != nil {
		return 0, err
	}
	if tag.RowsAffected() == 0 {
		return 0, ErrSpendCeiling
	}
	var id int64
	err = tx.QueryRow(ctx, `insert into platform.ai_usage_ledger
		(occurred_at, provider, model, kind, prompt_tokens, completion_tokens, cost_cents, source, usage_status)
		values ($1, $2, $3, $4, $5, $6, $7, $8, 'reserved') returning id`,
		at, u.Provider, u.Model, u.Kind, u.PromptTokens, u.CompletionTokens, cost, u.Source).Scan(&id)
	if err != nil {
		return 0, err
	}
	return id, tx.Commit(ctx)
}

func (l *PostgresLedger) Settle(ctx context.Context, id int64, u Usage, cost float64, known bool) error {
	if l == nil || l.pool == nil {
		return errNoPool
	}
	if !known {
		_, err := l.pool.Exec(ctx, `update platform.ai_usage_ledger set usage_status = 'uncertain' where id = $1 and usage_status = 'reserved'`, id)
		return err
	}
	tx, err := l.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var occurredAt time.Time
	var prevCost float64
	err = tx.QueryRow(ctx, `
		select occurred_at, cost_cents::float8
		from platform.ai_usage_ledger
		where id = $1 and usage_status in ('reserved', 'uncertain')
		for update`, id).Scan(&occurredAt, &prevCost)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
		update platform.ai_usage_ledger
		set prompt_tokens = $2, completion_tokens = $3, cost_cents = $4, usage_status = 'recorded'
		where id = $1`, id, max(u.PromptTokens, 0), max(u.CompletionTokens, 0), cost); err != nil {
		return err
	}
	delta := cost - prevCost
	if delta != 0 {
		month := monthStart(occurredAt).UTC().Format(time.DateOnly)
		if _, err := tx.Exec(ctx, `
			update platform.ai_spend_months
			set cost_cents = greatest(0, cost_cents + $2::numeric), updated_at = now()
			where spend_month = $1::date`, month, delta); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

// ReserveAccountReservation atomically increments the per-account daily counter
// and records an idempotent reservation row in one transaction.
func (l *PostgresLedger) ReserveAccountReservation(ctx context.Context, account string, day time.Time, cost float64, ceiling int64) (string, error) {
	if l == nil || l.pool == nil {
		return "", errNoPool
	}
	if ceiling > 0 && cost > float64(ceiling) {
		return "", ErrAccountDailyCeiling
	}
	tx, err := l.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return "", err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	dayStr := day.UTC().Format(time.DateOnly)
	tag, err := tx.Exec(ctx, `
		insert into platform.ai_account_spend_days (profile_id, spend_date, cost_cents)
		values ($1::uuid, $2::date, $3::numeric)
		on conflict (profile_id, spend_date) do update
		set cost_cents = ai_account_spend_days.cost_cents + excluded.cost_cents
		where $4::bigint <= 0 or ai_account_spend_days.cost_cents + excluded.cost_cents <= $4::bigint`,
		account, dayStr, cost, ceiling)
	if err != nil {
		return "", err
	}
	if tag.RowsAffected() == 0 {
		return "", ErrAccountDailyCeiling
	}
	var id string
	if err := tx.QueryRow(ctx, `
		insert into platform.ai_account_reservations (profile_id, spend_date, reserved_cents, status)
		values ($1::uuid, $2::date, $3::numeric, 'reserved')
		returning id::text`, account, dayStr, cost).Scan(&id); err != nil {
		return "", err
	}
	if err := tx.Commit(ctx); err != nil {
		return "", err
	}
	return id, nil
}

// SettleAccountReservation settles one reservation ID exactly once, applying
// the delta against platform.ai_account_spend_days inside the same transaction.
func (l *PostgresLedger) SettleAccountReservation(ctx context.Context, id string, cost float64, known bool) error {
	if l == nil || l.pool == nil {
		return errNoPool
	}
	if !known {
		_, err := l.pool.Exec(ctx, `
			update platform.ai_account_reservations
			set status = 'uncertain', updated_at = now()
			where id = $1::uuid and status = 'reserved'`, id)
		return err
	}
	tx, err := l.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var profileID string
	var spendDate time.Time
	var reserved float64
	err = tx.QueryRow(ctx, `
		select profile_id::text, spend_date, reserved_cents::float8
		from platform.ai_account_reservations
		where id = $1::uuid and status in ('reserved', 'uncertain')
		for update`, id).Scan(&profileID, &spendDate, &reserved)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	actual := max(cost, 0)
	if _, err := tx.Exec(ctx, `
		update platform.ai_account_reservations
		set settled_cents = $2::numeric, status = 'settled', updated_at = now()
		where id = $1::uuid`, id, actual); err != nil {
		return err
	}
	delta := actual - reserved
	if delta != 0 {
		if _, err := tx.Exec(ctx, `
			update platform.ai_account_spend_days
			set cost_cents = greatest(0, cost_cents + $3::numeric)
			where profile_id = $1::uuid and spend_date = $2::date`,
			profileID, spendDate.UTC().Format(time.DateOnly), delta); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}
