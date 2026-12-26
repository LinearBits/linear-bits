package problemcanvas

import (
	"context"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// PurgeVersions removes up to limit Study Canvas snapshots captured before cutoff.
func PurgeVersions(ctx context.Context, db *database.DB, cutoff time.Time, limit int) (int64, error) {
	return purgeVersions(ctx, db, nil, cutoff, limit)
}

// PurgeVersionsWithStorage returns a retention purge function that also deletes
// expired bucket-backed Study Canvas snapshots from shared object storage.
func PurgeVersionsWithStorage(store VersionStorage) func(ctx context.Context, db *database.DB, cutoff time.Time, limit int) (int64, error) {
	return func(ctx context.Context, db *database.DB, cutoff time.Time, limit int) (int64, error) {
		return purgeVersions(ctx, db, store, cutoff, limit)
	}
}

func purgeVersions(ctx context.Context, db *database.DB, store VersionStorage, cutoff time.Time, limit int) (int64, error) {
	pool := db.Pool()
	if pool == nil {
		return 0, errors.New("database pool unavailable")
	}
	rows, err := pool.Query(ctx, `
delete from learn.problem_canvas_versions
where ctid in (
  select ctid from learn.problem_canvas_versions
  where captured_at < $1
  limit $2
)
returning coalesce(storage_key, '')`, cutoff, limit)
	if err != nil {
		return 0, err
	}
	var (
		removed int64
		keys    []string
	)
	for rows.Next() {
		var key string
		if scanErr := rows.Scan(&key); scanErr != nil {
			rows.Close()
			return removed, scanErr
		}
		removed++
		if key != "" {
			keys = append(keys, key)
		}
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return removed, err
	}
	rows.Close()
	for _, key := range keys {
		deleteCanvasVersionObject(ctx, store, key)
	}
	return removed, nil
}
