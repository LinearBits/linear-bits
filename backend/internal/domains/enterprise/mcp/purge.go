package mcp

import (
	"context"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// PurgeExpiredCodes removes up to limit authorization codes that expired before
// cutoff. A redeemed code is deleted at once; an abandoned one is not.
func PurgeExpiredCodes(ctx context.Context, db *database.DB, cutoff time.Time, limit int) (int64, error) {
	return purge(ctx, db, `
		DELETE FROM platform.mcp_oauth_codes WHERE ctid IN (
			SELECT ctid FROM platform.mcp_oauth_codes WHERE expires_at < $1 LIMIT $2)`, cutoff, limit)
}

// PurgeExpiredTokens removes up to limit tokens that expired before cutoff.
// Every refresh adds a row and revokes the old one. The revoked row stays until
// its refresh token would have expired anyway: presenting it again is how a
// stolen token is noticed (RotateRefreshToken).
func PurgeExpiredTokens(ctx context.Context, db *database.DB, cutoff time.Time, limit int) (int64, error) {
	return purge(ctx, db, `
		DELETE FROM platform.mcp_oauth_tokens WHERE ctid IN (
			SELECT ctid FROM platform.mcp_oauth_tokens
			WHERE refresh_expires_at < $1 AND access_expires_at < $1 LIMIT $2)`, cutoff, limit)
}

// PurgeUnusedClients removes up to limit apps registered (or last refreshed)
// before cutoff that hold no code or token. Anyone can register an app, so
// abandoned ones would pile up. A grant being issued locks its app's row, and a
// locked row is skipped: the delete would take that grant with it.
func PurgeUnusedClients(ctx context.Context, db *database.DB, cutoff time.Time, limit int) (int64, error) {
	return purge(ctx, db, `
		DELETE FROM platform.mcp_oauth_clients WHERE client_id IN (
			SELECT c.client_id FROM platform.mcp_oauth_clients c
			WHERE greatest(c.created_at, c.refreshed_at) < $1
			  AND NOT EXISTS (SELECT 1 FROM platform.mcp_oauth_codes k WHERE k.client_id = c.client_id)
			  AND NOT EXISTS (SELECT 1 FROM platform.mcp_oauth_tokens t WHERE t.client_id = c.client_id)
			LIMIT $2 FOR UPDATE OF c SKIP LOCKED)`, cutoff, limit)
}

// PurgeAuditLogs removes up to limit MCP call records made before cutoff.
func PurgeAuditLogs(ctx context.Context, db *database.DB, cutoff time.Time, limit int) (int64, error) {
	return purge(ctx, db, `
		DELETE FROM platform.mcp_audit_logs WHERE ctid IN (
			SELECT ctid FROM platform.mcp_audit_logs WHERE created_at < $1 LIMIT $2)`, cutoff, limit)
}

func purge(ctx context.Context, db *database.DB, sql string, cutoff time.Time, limit int) (int64, error) {
	pool := db.Pool()
	if pool == nil {
		return 0, errors.New("database pool unavailable")
	}
	tag, err := pool.Exec(ctx, sql, cutoff, limit)
	return tag.RowsAffected(), err
}
