package mcp

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// PurgeExpiredCodes removes up to limit authorization codes that expired before
// cutoff. A redeemed code is deleted at once; an abandoned one is not.
func PurgeExpiredCodes(ctx context.Context, db *database.DB, cutoff time.Time, limit int) (int64, error) {
	return purge(ctx, db, `
		DELETE FROM public.mcp_oauth_codes WHERE ctid IN (
			SELECT ctid FROM public.mcp_oauth_codes WHERE expires_at < $1 LIMIT $2)`, cutoff, limit)
}

// PurgeExpiredTokens removes up to limit tokens that expired before cutoff.
// Every refresh adds a row and revokes the old one. The revoked row stays until
// its refresh token would have expired anyway: presenting it again is how a
// stolen token is noticed (RotateRefreshToken).
func PurgeExpiredTokens(ctx context.Context, db *database.DB, cutoff time.Time, limit int) (int64, error) {
	return purge(ctx, db, `
		DELETE FROM public.mcp_oauth_tokens WHERE ctid IN (
			SELECT ctid FROM public.mcp_oauth_tokens
			WHERE refresh_expires_at < $1 AND access_expires_at < $1 LIMIT $2)`, cutoff, limit)
}

func purge(ctx context.Context, db *database.DB, sql string, cutoff time.Time, limit int) (int64, error) {
	pool, err := db.BypassPool(ctx)
	if err != nil {
		return 0, err
	}
	tag, err := pool.Exec(ctx, sql, cutoff, limit)
	return tag.RowsAffected(), err
}
