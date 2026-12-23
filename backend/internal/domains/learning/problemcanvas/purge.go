package problemcanvas

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// PurgeVersions removes up to limit Study Canvas snapshots captured before cutoff.
func PurgeVersions(ctx context.Context, db *database.DB, cutoff time.Time, limit int) (int64, error) {
	pool, err := db.BypassPool(ctx)
	if err != nil {
		return 0, err
	}
	tag, err := pool.Exec(ctx, `
delete from public.problem_canvas_versions
where ctid in (
  select ctid from public.problem_canvas_versions
  where captured_at < $1
  limit $2
)`, cutoff, limit)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}
