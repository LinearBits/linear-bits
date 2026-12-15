package aispend

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
)

func (l *PostgresLedger) Reserve(ctx context.Context, u Usage, cost float64, ceiling int64, at time.Time) (int64, error) {
	if l == nil || l.pool == nil {
		return 0, errNoPool
	}
	tx, err := l.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return 0, err
	}
	defer tx.Rollback(ctx)
	month := monthStart(at)
	lockSQL := `select pg_advisory_xact_lock_shared(hashtextextended($1, 0))`
	if ceiling > 0 {
		lockSQL = `select pg_advisory_xact_lock(hashtextextended($1, 0))`
	}
	if _, err = tx.Exec(ctx, lockSQL, "ai-spend:"+month.Format("2006-01")); err != nil {
		return 0, err
	}
	if ceiling > 0 {
		var fits bool
		err = tx.QueryRow(ctx, `select coalesce(sum(cost_cents), 0) + $3::numeric <= $4::numeric
			from public.ai_usage_ledger where occurred_at >= $1 and occurred_at < $2`,
			month, month.AddDate(0, 1, 0), cost, ceiling).Scan(&fits)
		if err != nil {
			return 0, err
		}
		if !fits {
			return 0, ErrSpendCeiling
		}
	}
	var id int64
	err = tx.QueryRow(ctx, `insert into public.ai_usage_ledger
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
		_, err := l.pool.Exec(ctx, `update public.ai_usage_ledger set usage_status = 'uncertain' where id = $1 and usage_status = 'reserved'`, id)
		return err
	}
	_, err := l.pool.Exec(ctx, `update public.ai_usage_ledger
		set prompt_tokens = $2, completion_tokens = $3, cost_cents = $4, usage_status = 'recorded'
		where id = $1 and usage_status in ('reserved', 'uncertain')`, id, max(u.PromptTokens, 0), max(u.CompletionTokens, 0), cost)
	return err
}
