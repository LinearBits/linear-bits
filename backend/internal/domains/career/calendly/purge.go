package calendly

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// PurgeFinishedBookingOutbox removes up to limit delivered or dead-lettered
// booking notices finished before cutoff. Queued or retrying rows are untouched.
func PurgeFinishedBookingOutbox(ctx context.Context, db *database.DB, cutoff time.Time, limit int) (int64, error) {
	pool, err := db.BypassPool(ctx)
	if err != nil {
		return 0, err
	}
	tag, err := pool.Exec(ctx, `
delete from crm_ops.calendly_booking_outbox
where ctid in (
  select ctid from crm_ops.calendly_booking_outbox
  where coalesce(delivered_at, dead_lettered_at) < $1
  limit $2
)`, cutoff, limit)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}
