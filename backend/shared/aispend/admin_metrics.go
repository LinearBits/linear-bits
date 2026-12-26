package aispend

import (
	"context"

	"github.com/jackc/pgx/v5"
)

// Queryer is satisfied by *pgxpool.Pool and pgx.Tx.
type Queryer interface {
	QueryRow(context.Context, string, ...any) pgx.Row
	Query(context.Context, string, ...any) (pgx.Rows, error)
}

// DailySpendRow is one aggregated row from platform.ai_usage_ledger.
type DailySpendRow struct {
	Day              string
	Source           string
	Model            string
	Kind             string
	Calls            int64
	PromptTokens     int64
	CompletionTokens int64
	CostCents        float64
}

// HasUsageLedger reports whether platform.ai_usage_ledger exists in the database.
func HasUsageLedger(ctx context.Context, q Queryer) (bool, error) {
	var ok bool
	err := q.QueryRow(ctx, `select to_regclass('platform.ai_usage_ledger') is not null`).Scan(&ok)
	return ok, err
}

// MonthToDateCostCents returns total AI usage cost in cents since UTC month start.
func MonthToDateCostCents(ctx context.Context, q Queryer) (float64, error) {
	var cents float64
	err := q.QueryRow(ctx, `
select coalesce((select sum(cost_cents) from platform.ai_usage_ledger
  where occurred_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc'), 0)::float8`).Scan(&cents)
	return cents, err
}

// QueryDailySpend returns day x source x model x kind totals for the last days UTC days.
func QueryDailySpend(ctx context.Context, q Queryer, days, limit int) ([]DailySpendRow, error) {
	rows, err := q.Query(ctx, `select
  to_char((occurred_at at time zone 'utc')::date, 'YYYY-MM-DD') as day,
  coalesce(nullif(btrim(source), ''), 'unattributed') as source,
  model, kind, count(*)::bigint,
  coalesce(sum(prompt_tokens), 0)::bigint, coalesce(sum(completion_tokens), 0)::bigint,
  coalesce(sum(cost_cents), 0)::float8
  from platform.ai_usage_ledger
  where occurred_at >= (((now() at time zone 'utc')::date - ($1::int - 1))::timestamp at time zone 'utc')
  group by 1, 2, 3, 4
  order by 1 desc, 8 desc
  limit $2`, days, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []DailySpendRow{}
	for rows.Next() {
		var row DailySpendRow
		if err := rows.Scan(&row.Day, &row.Source, &row.Model, &row.Kind, &row.Calls,
			&row.PromptTokens, &row.CompletionTokens, &row.CostCents); err != nil {
			return nil, err
		}
		out = append(out, row)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return out, nil
}
