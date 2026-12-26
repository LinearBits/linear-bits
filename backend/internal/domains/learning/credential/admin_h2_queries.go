package credential

import (
	"context"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
)

// AdminTableCredentials is the canonical table name for the admin resource explorer.
const AdminTableCredentials = "learn.credentials" //nolint:gosec // table identifier, not a credential

// CountForProfileIfExists returns the profile's credential count, or nil when
// the table has not been migrated yet.
func CountForProfileIfExists(ctx context.Context, pool *pgxpool.Pool, uid pgtype.UUID) (*int, error) {
	var exists bool
	if err := pool.QueryRow(ctx, `select to_regclass('learn.credentials') is not null`).Scan(&exists); err != nil {
		return nil, err
	}
	if !exists {
		return nil, nil
	}
	var n int
	if err := pool.QueryRow(ctx, `select count(*)::int from learn.credentials where profile_id = $1`, uid).Scan(&n); err != nil {
		return nil, err
	}
	return &n, nil
}
