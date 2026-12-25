package notificationemail

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// PurgeFinishedOutbox removes up to limit delivered, dead-lettered, or
// suppressed outbox rows finished before cutoff. Queued or retrying rows are
// never touched.
func PurgeFinishedOutbox(ctx context.Context, db *database.DB, cutoff time.Time, limit int) (int64, error) {
	pool, err := db.BypassPool(ctx)
	if err != nil {
		return 0, err
	}
	tag, err := pool.Exec(ctx, `
delete from platform.notification_email_outbox
where ctid in (
  select ctid from platform.notification_email_outbox
  where coalesce(delivered_at, dead_lettered_at, suppressed_at) < $1
  limit $2
)`, cutoff, limit)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}
