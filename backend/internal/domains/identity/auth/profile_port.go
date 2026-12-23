package auth

import (
	"context"
	"database/sql"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// ResetProfileState carries the locked profile row checked during password reset.
type ResetProfileState struct {
	AccountStatus string
	IsAnonymous   bool
	Email         string
	EmailVerified bool
}

// ProfileAuthPort abstracts every direct read/write of public.profiles (owned
// by domains/identity/profile) that auth's sign-in, activation, grant-flag, and
// password-reset flows execute inside their own transactions.
type ProfileAuthPort interface {
	MarkEmailVerifiedSQLTx(ctx context.Context, tx *sql.Tx, profileID, email string) (int64, error)
	AccountFlagsByIDSQL(ctx context.Context, db *sql.DB, profileID string) (raw []byte, verifiedAt sql.NullTime, termsVersion sql.NullString, found bool, err error)
	EpochAndAccountFlagsByIDSQL(ctx context.Context, db *sql.DB, profileID string) (epoch int, raw []byte, verifiedAt sql.NullTime, termsVersion sql.NullString, found bool, err error)
	CreateExternalProfileTx(ctx context.Context, tx pgx.Tx, email, displayName string, emailVerified bool) (profileID string, emailTaken bool, err error)
	ProfileAuthStatusTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) (isAnonymous bool, accountStatus string, found bool, err error)
	ProfileIDByEmailTx(ctx context.Context, tx pgx.Tx, email string) (string, bool, error)
	MarkEmailVerifiedByIDTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) error
	ProfileEmailUnconfirmedTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) (bool, error)
	PromoteOrFillProfileEmailTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID, email string, emailVerified bool) error
	LockProfileForResetTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) (ResetProfileState, bool, error)
	UpdateResetPasswordTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID, passwordHash string) (int64, error)
}

var errProfileAuthPortUnavailable = errors.New("auth: profile auth port not configured")

// WithProfileAuthPort wires the public.profiles auth adapter into CredentialStore.
func WithProfileAuthPort(port ProfileAuthPort) CredentialStoreOption {
	return func(s *CredentialStore) {
		s.profileAuth = port
	}
}

// WithHandlerProfileAuthPort wires the public.profiles auth adapter into Handler.
func WithHandlerProfileAuthPort(port ProfileAuthPort) Option {
	return func(s *Handler) {
		s.profileAuth = port
	}
}

func (s *Handler) requireProfileAuth() ProfileAuthPort {
	if s == nil {
		return nil
	}
	return s.profileAuth
}
