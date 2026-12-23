package reminders

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// PurgeEmailPreferenceChanges removes up to limit email preference transition
// audit rows created before cutoff.
func PurgeEmailPreferenceChanges(ctx context.Context, db *database.DB, cutoff time.Time, limit int) (int64, error) {
	pool, err := db.BypassPool(ctx)
	if err != nil {
		return 0, err
	}
	tag, err := pool.Exec(ctx, `
delete from public.learning_email_preference_changes
where ctid in (
  select ctid from public.learning_email_preference_changes
  where created_at < $1
  limit $2
)`, cutoff, limit)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}
