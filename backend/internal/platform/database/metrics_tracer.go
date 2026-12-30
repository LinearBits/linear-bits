package database

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/shared/metrics"
)

type queryStartKey struct{}

// metricsQueryTracer records Postgres query count and latency into
// shared/metrics so /metrics exposes database RED signals alongside HTTP and
// egress metrics. It labels only by status ("ok", "canceled", "error") to keep
// cardinality constant regardless of SQL shape.
type metricsQueryTracer struct {
	queries  *metrics.Counter
	duration *metrics.Histogram
}

func newMetricsQueryTracer(registry *metrics.Registry) *metricsQueryTracer {
	if registry == nil {
		registry = metrics.Default()
	}
	return &metricsQueryTracer{
		queries: registry.Counter("db_queries_total",
			"PostgreSQL queries executed through pgx pools by outcome.", "status"),
		duration: registry.Histogram("db_query_duration_seconds",
			"PostgreSQL query latency in seconds.", nil),
	}
}

func (t *metricsQueryTracer) TraceQueryStart(ctx context.Context, _ *pgx.Conn, _ pgx.TraceQueryStartData) context.Context {
	return context.WithValue(ctx, queryStartKey{}, time.Now())
}

func (t *metricsQueryTracer) TraceQueryEnd(ctx context.Context, _ *pgx.Conn, data pgx.TraceQueryEndData) {
	status := "ok"
	if data.Err != nil {
		if errors.Is(data.Err, context.Canceled) {
			status = "canceled"
		} else {
			status = "error"
		}
	}
	t.queries.Inc(status)
	if start, ok := ctx.Value(queryStartKey{}).(time.Time); ok {
		t.duration.Observe(time.Since(start).Seconds())
	}
}
