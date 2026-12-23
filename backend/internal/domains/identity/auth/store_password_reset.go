package auth

import (
	"context"
	"fmt"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth/sqlcgen"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/jackc/pgx/v5/pgtype"
)

// PasswordResetToken is a one-time reset capability row.
type PasswordResetToken struct {
	ID        string
	ProfileID string
	TokenHash string
	ExpiresAt time.Time
	UsedAt    *time.Time
}

func (r *CredentialStore) InvalidatePasswordResetTokens(ctx context.Context, profileID string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	return sqlcgen.New(r.db.Pool()).InvalidatePasswordResetTokens(ctx, uid)
}

func (r *CredentialStore) InsertPasswordResetToken(ctx context.Context, profileID, tokenHash, userAgent string, expiresAt time.Time) (*PasswordResetToken, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	row, err := sqlcgen.New(r.db.Pool()).InsertPasswordResetToken(ctx, sqlcgen.InsertPasswordResetTokenParams{
		ProfileID: uid,
		TokenHash: tokenHash,
		ExpiresAt: pgtype.Timestamptz{Time: expiresAt, Valid: true},
		UserAgent: userAgent,
	})
	if err != nil {
		return nil, err
	}
	return &PasswordResetToken{
		ID:        row.ID,
		ProfileID: database.PgUUIDString(row.ProfileID),
		TokenHash: row.TokenHash,
		ExpiresAt: row.ExpiresAt.Time,
	}, nil
}

func (r *CredentialStore) ReplacePasswordResetToken(ctx context.Context, profileID, tokenHash, userAgent string, expiresAt time.Time) (*PasswordResetToken, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	profileID = database.PgUUIDString(uid)
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended($1, 0))`, authAdvisoryLockKey("password-reset", profileID)); err != nil {
		return nil, err
	}
	q := sqlcgen.New(tx)
	if err := q.InvalidatePasswordResetTokens(ctx, uid); err != nil {
		return nil, err
	}
	row, err := q.InsertPasswordResetToken(ctx, sqlcgen.InsertPasswordResetTokenParams{
		ProfileID: uid,
		TokenHash: tokenHash,
		ExpiresAt: pgtype.Timestamptz{Time: expiresAt, Valid: true},
		UserAgent: userAgent,
	})
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &PasswordResetToken{
		ID:        row.ID,
		ProfileID: database.PgUUIDString(row.ProfileID),
		TokenHash: row.TokenHash,
		ExpiresAt: row.ExpiresAt.Time,
	}, nil
}

func (r *CredentialStore) PasswordResetTokenByHash(ctx context.Context, tokenHash string) (*PasswordResetToken, error) {
	row, err := sqlcgen.New(r.db.Pool()).GetPasswordResetTokenByHash(ctx, tokenHash)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	tok := &PasswordResetToken{
		ID:        row.ID,
		ProfileID: database.PgUUIDString(row.ProfileID),
		TokenHash: row.TokenHash,
		ExpiresAt: row.ExpiresAt.Time,
	}
	if row.UsedAt.Valid {
		t := row.UsedAt.Time
		tok.UsedAt = &t
	}
	return tok, nil
}

func (r *CredentialStore) MarkPasswordResetTokenUsed(ctx context.Context, id string) (bool, error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		return false, err
	}
	n, err := sqlcgen.New(r.db.Pool()).MarkPasswordResetTokenUsed(ctx, uid)
	if err != nil {
		return false, err
	}
	return n > 0, nil
}

func (r *CredentialStore) ConsumePasswordReset(ctx context.Context, tokenHash, passwordHash string) (string, error) {
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return "", err
	}
	defer tx.Rollback(ctx)
	var profileID string
	err = tx.QueryRow(ctx, `
		update public.password_reset_tokens
		set used_at = now()
		where token_hash = $1 and used_at is null and expires_at > now()
		returning profile_id::text
	`, tokenHash).Scan(&profileID)
	if database.IsNoRows(err) {
		return "", nil
	}
	if err != nil {
		return "", fmt.Errorf("consume password reset token: %w", err)
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return "", err
	}
	// Lock the profile row and confirm it is still active before altering
	// identities or credentials (concurrent suspension/closure rolls back).
	var accountStatus string
	var isAnonymous bool
	if err := tx.QueryRow(ctx, `
		select account_status, is_anonymous
		from public.profiles
		where id = $1
		for update
	`, uid).Scan(&accountStatus, &isAnonymous); err != nil {
		if database.IsNoRows(err) {
			return "", nil
		}
		return "", fmt.Errorf("lock profile on reset: %w", err)
	}
	if accountStatus == "suspended" || isAnonymous {
		return "", nil
	}
	// Completing a reset proves ownership of the address the link was mailed to.
	// If the account had never confirmed it, any sign-in attached meanwhile was
	// attached by someone who had not proved that either: drop every linked
	// provider that does not vouch for this same address, or the previous holder
	// signs straight back in through it.
	if _, err := tx.Exec(ctx, `
		delete from public.auth_identities ai
		using public.profiles p
		where ai.profile_id = $1
		  and p.id = $1
		  and p.email is not null
		  and p.email_verified_at is null
		  and not (ai.email_verified and lower(ai.email) = lower(p.email))
	`, uid); err != nil {
		return "", fmt.Errorf("drop unproven identities on reset: %w", err)
	}
	result, err := tx.Exec(ctx, `
		update public.profiles
		set password_hash = $2, session_epoch = session_epoch + 1,
			email_verified_at = case
				when email is not null then coalesce(email_verified_at, now())
				else email_verified_at end,
			updated_at = now()
		where id = $1 and account_status <> 'suspended' and not is_anonymous
	`, uid, passwordHash)
	if err != nil {
		return "", fmt.Errorf("update reset password: %w", err)
	}
	if result.RowsAffected() != 1 {
		return "", fmt.Errorf("password reset profile not found")
	}
	if _, err := tx.Exec(ctx, `
		update public.password_reset_tokens
		set used_at = coalesce(used_at, now())
		where profile_id = $1 and used_at is null
	`, uid); err != nil {
		return "", fmt.Errorf("invalidate password reset tokens: %w", err)
	}
	if plan, ok := jobcontract.RegisteredPrivacyPlan(); ok && plan.RevokeConnectedApps != nil {
		if _, err := plan.RevokeConnectedApps(ctx, tx, profileID); err != nil {
			return "", fmt.Errorf("revoke connected apps on password reset: %w", err)
		}
	}
	if r.mcpTokenRevoker != nil {
		if _, err := r.mcpTokenRevoker(ctx, tx, profileID); err != nil {
			return "", fmt.Errorf("revoke MCP tokens on password reset: %w", err)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return "", err
	}
	return profileID, nil
}
