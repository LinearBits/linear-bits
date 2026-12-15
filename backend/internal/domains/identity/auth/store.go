package auth

import (
	"context"
	"errors"
	"strconv"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// The store_*.go files hold auth's own sign-in records: OAuth and native-app
// handoff state (store_oauth.go), phone OTP challenges (store_otp.go), SIWE
// nonces (store_siwe.go), linked provider identities (store_identity.go) and
// password reset tokens (store_password_reset.go). The profiles rows those
// flows create or update stay with domains/identity/profile, which auth reads
// through ProfileStore.

// CredentialStore persists auth's own sign-in records.
type CredentialStore struct {
	db       *database.DB
	profiles ProfileLoader
}

// ProfileLoader loads the profile a sign-in resolved to.
type ProfileLoader interface {
	ProfileByID(ctx context.Context, id string) (*identitykit.Profile, error)
}

// NewCredentialStore returns the credential store on db. profiles loads the
// profile an external sign-in or OTP completion resolved to.
func NewCredentialStore(db *database.DB, profiles ProfileLoader) *CredentialStore {
	return &CredentialStore{db: db, profiles: profiles}
}

// ProfileStore is what auth needs from the profiles rows themselves.
type ProfileStore interface {
	profileRows
	authFieldsLoader
}

// Accounts is the Store the server runs on: the profile rows from the
// identity profile store and auth's own credential records. It also serves
// the optional provider, native-app and auth-fields lookups the handlers
// probe for.
type Accounts struct {
	ProfileStore
	*CredentialStore
}

// NewAccounts joins the profile store with a credential store on db.
func NewAccounts(db *database.DB, profiles ProfileStore) Accounts {
	return Accounts{ProfileStore: profiles, CredentialStore: NewCredentialStore(db, profiles)}
}

var (
	ErrIdentityConflict        = errors.New("identity already linked to another account")
	ErrAccountLinkRequired     = errors.New("account_link_required")
	ErrOTPStartRateLimited     = errors.New("OTP start rate limited")
	ErrOTPChallengeUnavailable = errors.New("OTP challenge unavailable")
)

func authAdvisoryLockKey(parts ...string) string {
	var key strings.Builder
	for _, part := range parts {
		key.WriteString(strconv.Itoa(len(part)))
		key.WriteByte(':')
		key.WriteString(part)
	}
	return key.String()
}
