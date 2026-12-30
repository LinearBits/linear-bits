package admin

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
)

const guestPurgeErrorBytes = 500

// GuestPurgeFailureStore manages the retention sweeper's retry ledger in
// platform.guest_purge_failures.
type GuestPurgeFailureStore struct{}

// SkippedIDs returns guest profile IDs that hit maxAttempts or failed inside
// retryAfter and must be skipped on the current purge pass.
func (GuestPurgeFailureStore) SkippedIDs(ctx context.Context, db interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
}, maxAttempts int, retryAfter time.Duration) ([]pgtype.UUID, error) {
	rows, err := db.Query(ctx, `
select profile_id from platform.guest_purge_failures
 where attempts >= $1 or last_failed_at > now() - $2::int * interval '1 second'`,
		maxAttempts, int(retryAfter/time.Second))
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[pgtype.UUID])
}

// RecordFailure increments the failure count and records the clipped error for
// an abandoned guest whose erasure transaction failed.
func (GuestPurgeFailureStore) RecordFailure(ctx context.Context, db interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
}, id pgtype.UUID, cause error) error {
	_, err := db.Exec(ctx, `
insert into platform.guest_purge_failures (profile_id, last_error) values ($1, $2)
on conflict (profile_id) do update
   set attempts = guest_purge_failures.attempts + 1, last_failed_at = now(), last_error = excluded.last_error`,
		id, audit.ClipUTF8(cause.Error(), guestPurgeErrorBytes))
	return err
}
