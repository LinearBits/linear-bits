package auth

import (
	"context"
	"encoding/hex"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/domains/identity/auth/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type OTPChallenge struct {
	ID                  string
	PhoneE164           string
	Channel             string
	ProviderChallengeID string
	Attempts            int
	ExpiresAt           time.Time
	ConsumedAt          *time.Time
	CreatedAt           time.Time
}

func otpChallengeFromReserveRow(row sqlcgen.ReserveAuthOTPChallengeRow) OTPChallenge {
	challenge := OTPChallenge{
		ID: row.ID, PhoneE164: row.PhoneE164, Channel: row.Channel,
		ProviderChallengeID: row.ProviderChallengeID, Attempts: int(row.Attempts),
		ExpiresAt: row.ExpiresAt.Time, CreatedAt: row.CreatedAt.Time,
	}
	if row.ConsumedAt.Valid {
		consumed := row.ConsumedAt.Time
		challenge.ConsumedAt = &consumed
	}
	return challenge
}

func otpChallengeFromBeginRow(row sqlcgen.BeginAuthOTPVerificationRow) OTPChallenge {
	challenge := OTPChallenge{
		ID: row.ID, PhoneE164: row.PhoneE164, Channel: row.Channel,
		ProviderChallengeID: row.ProviderChallengeID, Attempts: int(row.Attempts),
		ExpiresAt: row.ExpiresAt.Time, CreatedAt: row.CreatedAt.Time,
	}
	if row.ConsumedAt.Valid {
		consumed := row.ConsumedAt.Time
		challenge.ConsumedAt = &consumed
	}
	return challenge
}

func (r *CredentialStore) ReserveOTPChallenge(ctx context.Context, profileID, phone, channel string, bindingHash []byte, expiresAt time.Time) (*OTPChallenge, error) {
	if len(bindingHash) != 32 {
		return nil, fmt.Errorf("invalid OTP session binding")
	}
	uid := pgtype.UUID{}
	if profileID != "" {
		parsed, err := database.ParseUUID(profileID)
		if err != nil {
			return nil, err
		}
		uid = parsed
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended($1, 0))`, authAdvisoryLockKey("otp-start", phone)); err != nil {
		return nil, err
	}
	if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended($1, 0))`, authAdvisoryLockKey("otp-session", hex.EncodeToString(bindingHash))); err != nil {
		return nil, err
	}
	q := sqlcgen.New(tx)
	if err := q.PruneAuthOTPChallenges(ctx); err != nil {
		return nil, fmt.Errorf("prune OTP challenges: %w", err)
	}
	row, err := q.ReserveAuthOTPChallenge(ctx, sqlcgen.ReserveAuthOTPChallengeParams{
		ProfileID: uid, PhoneE164: phone, Channel: channel, SessionBindingHash: bindingHash,
		ExpiresAt: pgtype.Timestamptz{Time: expiresAt, Valid: true},
	})
	if database.IsNoRows(err) {
		return nil, ErrOTPStartRateLimited
	}
	if err != nil {
		return nil, fmt.Errorf("reserve OTP challenge: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	challenge := otpChallengeFromReserveRow(row)
	return &challenge, nil
}

func (r *CredentialStore) ActivateOTPChallenge(ctx context.Context, challengeID, providerID string) error {
	id, err := database.ParseUUID(challengeID)
	if err != nil {
		return ErrOTPChallengeUnavailable
	}
	n, err := sqlcgen.New(r.db.Pool()).ActivateAuthOTPChallenge(ctx, sqlcgen.ActivateAuthOTPChallengeParams{
		ID: id, ProviderChallengeID: providerID,
	})
	if err != nil {
		return fmt.Errorf("activate OTP challenge: %w", err)
	}
	if n != 1 {
		return ErrOTPChallengeUnavailable
	}
	return nil
}

func (r *CredentialStore) CancelOTPChallenge(ctx context.Context, challengeID string) error {
	id, err := database.ParseUUID(challengeID)
	if err != nil {
		// A malformed id cannot name a live challenge, so there is nothing to cancel.
		return nil //nolint:nilerr
	}
	return sqlcgen.New(r.db.Pool()).CancelAuthOTPChallenge(ctx, id)
}

func (r *CredentialStore) BeginOTPVerification(ctx context.Context, challengeID, profileID string, bindingHash []byte, maxAttempts int) (*OTPChallenge, error) {
	id, err := database.ParseUUID(challengeID)
	if err != nil {
		return nil, ErrOTPChallengeUnavailable
	}
	if len(bindingHash) != 32 {
		return nil, ErrOTPChallengeUnavailable
	}
	uid := pgtype.UUID{}
	if profileID != "" {
		uid, err = database.ParseUUID(profileID)
		if err != nil {
			return nil, ErrOTPChallengeUnavailable
		}
	}
	row, err := sqlcgen.New(r.db.Pool()).BeginAuthOTPVerification(ctx, sqlcgen.BeginAuthOTPVerificationParams{
		ID: id, ProfileID: uid, SessionBindingHash: bindingHash, MaxAttempts: int32(maxAttempts),
	})
	if database.IsNoRows(err) {
		return nil, ErrOTPChallengeUnavailable
	}
	if err != nil {
		return nil, fmt.Errorf("begin OTP verification: %w", err)
	}
	challenge := otpChallengeFromBeginRow(row)
	return &challenge, nil
}

// CompleteOTPAuthentication reports account creation on the same terms as
// AuthenticateExternalIdentity.
func (r *CredentialStore) CompleteOTPAuthentication(ctx context.Context, challengeID, currentProfileID string) (*identitykit.Profile, bool, error) {
	id, err := database.ParseUUID(challengeID)
	if err != nil {
		return nil, false, ErrOTPChallengeUnavailable
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, false, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	row, err := sqlcgen.New(tx).ConsumeAuthOTPChallenge(ctx, id)
	if database.IsNoRows(err) {
		return nil, false, ErrOTPChallengeUnavailable
	}
	if err != nil {
		return nil, false, fmt.Errorf("consume OTP challenge: %w", err)
	}
	// A stored phone shorter than the suffix would panic the slice; such a row
	// cannot pass normalizeExternalIdentity anyway.
	if len(row.PhoneE164) < 4 {
		return nil, false, ErrOTPChallengeUnavailable
	}
	profileID, created, err := r.resolveIdentityTx(ctx, tx, ExternalIdentity{
		Provider: "phone", Subject: row.PhoneE164, PhoneE164: row.PhoneE164,
		PhoneVerified: true, DisplayName: "Member " + row.PhoneE164[len(row.PhoneE164)-4:],
		Claims: map[string]any{"channel": row.Channel},
	}, currentProfileID)
	if err != nil {
		return nil, false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, false, err
	}
	p, err := r.profiles.ProfileByID(ctx, profileID)
	if err != nil {
		return nil, false, err
	}
	return p, created, nil
}
