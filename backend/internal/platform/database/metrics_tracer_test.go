package database

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/shared/metrics"
)

func TestMetricsQueryTracerRecordsOutcomeAndLatency(t *testing.T) {
	t.Parallel()
	reg := metrics.NewRegistry()
	tr := newMetricsQueryTracer(reg)

	ctx := tr.TraceQueryStart(context.Background(), nil, pgx.TraceQueryStartData{SQL: "SELECT 1"})
	tr.TraceQueryEnd(ctx, nil, pgx.TraceQueryEndData{})

	ctx = tr.TraceQueryStart(context.Background(), nil, pgx.TraceQueryStartData{SQL: "SELECT 2"})
	tr.TraceQueryEnd(ctx, nil, pgx.TraceQueryEndData{Err: context.Canceled})

	ctx = tr.TraceQueryStart(context.Background(), nil, pgx.TraceQueryStartData{SQL: "SELECT 3"})
	tr.TraceQueryEnd(ctx, nil, pgx.TraceQueryEndData{Err: errors.New("deadlock detected")})

	var out strings.Builder
	reg.WriteText(&out)
	got := out.String()
	for _, want := range []string{
		`db_queries_total{status="ok"} 1`,
		`db_queries_total{status="canceled"} 1`,
		`db_queries_total{status="error"} 1`,
		`db_query_duration_seconds_count 3`,
	} {
		if !strings.Contains(got, want) {
			t.Errorf("metrics missing %q:\n%s", want, got)
		}
	}
}
