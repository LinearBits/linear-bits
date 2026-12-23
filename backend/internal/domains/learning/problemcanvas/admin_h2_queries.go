package problemcanvas

import (
	"context"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
)

// CountForProfileIfExists returns the profile's study-canvas count, or nil when
// the table has not been migrated yet.
func CountForProfileIfExists(ctx context.Context, pool *pgxpool.Pool, uid pgtype.UUID) (*int, error) {
	var exists bool
	if err := pool.QueryRow(ctx, `select to_regclass('public.problem_canvases') is not null`).Scan(&exists); err != nil {
		return nil, err
	}
	if !exists {
		return nil, nil
	}
	var n int
	if err := pool.QueryRow(ctx, `select count(*)::int from public.problem_canvases where profile_id = $1`, uid).Scan(&n); err != nil {
		return nil, err
	}
	return &n, nil
}
