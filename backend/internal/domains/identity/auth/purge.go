package auth

import (
	"context"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// PurgePasswordResetTokens removes up to limit spent or expired password reset
// tokens created before cutoff.
func PurgePasswordResetTokens(ctx context.Context, db *database.DB, cutoff time.Time, limit int) (int64, error) {
	return purgeTokenRows(ctx, db, `
delete from identity.password_reset_tokens
where ctid in (
  select ctid from identity.password_reset_tokens
  where (used_at is not null or expires_at < $1) and created_at < $1
  limit $2
)`, cutoff, limit)
}

// PurgeEmailActivationTokens removes up to limit spent or expired email
// activation tokens created before cutoff.
func PurgeEmailActivationTokens(ctx context.Context, db *database.DB, cutoff time.Time, limit int) (int64, error) {
	return purgeTokenRows(ctx, db, `
delete from identity.email_activation_tokens
where ctid in (
  select ctid from identity.email_activation_tokens
  where (used_at is not null or expires_at < $1) and created_at < $1
  limit $2
)`, cutoff, limit)
}

func purgeTokenRows(ctx context.Context, db *database.DB, sql string, cutoff time.Time, limit int) (int64, error) {
	pool := db.Pool()
	if pool == nil {
		return 0, errors.New("database pool unavailable")
	}
	tag, err := pool.Exec(ctx, sql, cutoff, limit)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}
