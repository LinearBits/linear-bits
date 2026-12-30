package engagement

import (
	"context"
	"fmt"
	"log/slog"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/shared/pgkit"
)

// Queryer is satisfied by *pgxpool.Pool and pgx.Tx.
type Queryer interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}

// EventMetricQuery describes one metric aggregated over platform.product_engagement_events.
type EventMetricQuery struct {
	MetricKey   string
	WindowHours int
}

// QueryEventMetrics aggregates requested engagement-event metrics in one scan.
// For checkout_to_purchase_rate, starts == 0 reports 1 (healthy empty denominator),
// and query errors preserve the historical fallback of 1 for rate metrics.
func QueryEventMetrics(ctx context.Context, q Queryer, queries []EventMetricQuery, maxWindowHours int) ([]float64, bool) {
	if len(queries) == 0 {
		return nil, true
	}
	type slot struct {
		rateIdx   int
		secondIdx int
	}
	args := []any{maxWindowHours}
	exprs := make([]pgkit.SafeFragment, 0, len(queries)*2)
	slots := make([]slot, len(queries))
	dest := make([]float64, 0, len(queries)*2)
	for i, mq := range queries {
		args = append(args, mq.WindowHours)
		winIdx := len(args)
		if mq.MetricKey == "checkout_to_purchase_rate" {
			idxStart := len(dest)
			dest = append(dest, 0, 0)
			exprs = append(exprs,
				pgkit.LiteralSQL(fmt.Sprintf("count(*) filter (where name = 'checkout_start' and created_at >= now() - ($%d::int * interval '1 hour'))::float8", winIdx)),
				pgkit.LiteralSQL(fmt.Sprintf("count(*) filter (where name = 'purchase' and created_at >= now() - ($%d::int * interval '1 hour'))::float8", winIdx)),
			)
			slots[i] = slot{rateIdx: idxStart, secondIdx: idxStart + 1}
		} else if mq.MetricKey == "run_quota_exhausted_count" {
			idx := len(dest)
			dest = append(dest, 0)
			exprs = append(exprs,
				pgkit.LiteralSQL(fmt.Sprintf("count(*) filter (where name = 'run_quota_exhausted' and created_at >= now() - ($%d::int * interval '1 hour'))::float8", winIdx)),
			)
			slots[i] = slot{rateIdx: idx, secondIdx: -1}
		} else {
			args = append(args, mq.MetricKey)
			nameIdx := len(args)
			idx := len(dest)
			dest = append(dest, 0)
			exprs = append(exprs,
				pgkit.LiteralSQL(fmt.Sprintf("count(*) filter (where name = $%d and created_at >= now() - ($%d::int * interval '1 hour'))::float8", nameIdx, winIdx)),
			)
			slots[i] = slot{rateIdx: idx, secondIdx: -1}
		}
	}
	sqlText := pgkit.JoinFragments([]pgkit.SafeFragment{
		pgkit.LiteralSQL("select "),
		pgkit.JoinFragments(exprs, ", "),
		pgkit.LiteralSQL(" from platform.product_engagement_events where created_at >= now() - ($1::int * interval '1 hour')"),
	}, "").SQL()
	ptrs := make([]any, len(dest))
	for i := range dest {
		ptrs[i] = &dest[i]
	}
	if err := q.QueryRow(ctx, sqlText, args...).Scan(ptrs...); err != nil {
		slog.WarnContext(ctx, "engagement: alert metrics unreadable", "error", err)
		return nil, false
	}
	out := make([]float64, len(queries))
	for i, s := range slots {
		if s.secondIdx >= 0 {
			starts, purchases := dest[s.rateIdx], dest[s.secondIdx]
			if starts == 0 {
				out[i] = 1
			} else {
				out[i] = purchases / starts
			}
			continue
		}
		out[i] = dest[s.rateIdx]
	}
	return out, true
}
