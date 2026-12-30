package auth

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// ReserveSIWEChallenge stores a single-use EIP-4361 nonce bound to a session and
// domain. Expired challenges are pruned opportunistically.
func (r *CredentialStore) ReserveSIWEChallenge(ctx context.Context, profileID string, nonceHash, bindingHash []byte, domain string, expiresAt time.Time) error {
	if len(nonceHash) != 32 || len(bindingHash) != 32 {
		return fmt.Errorf("invalid SIWE challenge")
	}
	if _, err := r.db.Pool().Exec(ctx, `delete from identity.auth_siwe_challenges where expires_at <= now()`); err != nil {
		return fmt.Errorf("prune SIWE challenges: %w", err)
	}
	var pid pgtype.UUID
	if profileID != "" {
		if parsed, err := database.ParseUUID(profileID); err == nil {
			pid = parsed
		}
	}
	_, err := r.db.Pool().Exec(ctx, `
		insert into identity.auth_siwe_challenges (profile_id, nonce_hash, session_binding_hash, domain, expires_at)
		values ($1, $2, $3, $4, $5)`,
		pid, nonceHash, bindingHash, domain, pgtype.Timestamptz{Time: expiresAt, Valid: true})
	if err != nil {
		return fmt.Errorf("reserve SIWE challenge: %w", err)
	}
	return nil
}

// ConsumeSIWEChallenge atomically claims a matching unexpired nonce (single use)
// and returns the domain and bound profile ID it was issued for. ok is false when none matches.
func (r *CredentialStore) ConsumeSIWEChallenge(ctx context.Context, nonceHash, bindingHash []byte) (string, string, bool, error) {
	var (
		domain    string
		profileID string
	)
	err := r.db.Pool().QueryRow(ctx, `
		delete from identity.auth_siwe_challenges
		where nonce_hash = $1 and session_binding_hash = $2 and consumed_at is null and expires_at > now()
		returning domain, coalesce(profile_id::text, '')`, nonceHash, bindingHash).Scan(&domain, &profileID)
	if database.IsNoRows(err) {
		return "", "", false, nil
	}
	if err != nil {
		return "", "", false, err
	}
	return domain, profileID, true, nil
}
