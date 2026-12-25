package calendly

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
)

// Admin table constants for generic admin explorer resolution.
const (
	AdminTableEventTypes        = "collab.calendly_event_types"
	AdminTableAppointments      = "collab.appointments"
	AdminTableAvailabilityRules = "collab.calendly_availability_rules"
)

// AdminQueryer is satisfied by *pgxpool.Pool and pgx.Tx.
type AdminQueryer interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}

// OutboxBacklog summarizes collab.calendly_booking_outbox queue health.
type OutboxBacklog struct {
	Available       bool
	Pending         int64
	Retrying        int64
	DeadLettered7d  int64
	Delivered24h    int64
	OldestPendingAt *time.Time
	LastError       string
}

// QueryOutboxBacklog returns backlog stats for collab.calendly_booking_outbox.
func QueryOutboxBacklog(ctx context.Context, q AdminQueryer) (OutboxBacklog, error) {
	out := OutboxBacklog{}
	var exists bool
	if err := q.QueryRow(ctx, `select to_regclass('collab.calendly_booking_outbox') is not null`).Scan(&exists); err != nil || !exists {
		return out, err
	}
	const open = "delivered_at is null and dead_lettered_at is null"
	var lastError *string
	err := q.QueryRow(ctx, `select
  count(*) filter (where `+open+` and attempts = 0),
  count(*) filter (where `+open+` and attempts > 0),
  count(*) filter (where dead_lettered_at >= now() - interval '7 days'),
  count(*) filter (where delivered_at >= now() - interval '24 hours'),
  min(created_at) filter (where `+open+`),
  (select last_error from collab.calendly_booking_outbox where coalesce(last_error, '') <> '' order by updated_at desc limit 1)
  from collab.calendly_booking_outbox`).Scan(&out.Pending, &out.Retrying, &out.DeadLettered7d, &out.Delivered24h, &out.OldestPendingAt, &lastError)
	if err != nil {
		return out, err
	}
	out.Available = true
	if lastError != nil {
		out.LastError = *lastError
	}
	return out, nil
}
