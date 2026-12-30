package auth

import (
	"context"
	"encoding/json"
	"fmt"
	"regexp"
	"strings"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

var externalPhonePattern = regexp.MustCompile(`^\+[1-9][0-9]{7,14}$`)

var walletSubjectPattern = regexp.MustCompile(`^0x[0-9a-f]{40}$`)

type ExternalIdentity struct {
	Provider      string
	Subject       string
	Email         string
	PhoneE164     string
	EmailVerified bool
	PhoneVerified bool
	DisplayName   string
	HostedDomain  string
	Claims        map[string]any
}

func normalizeExternalIdentity(identity ExternalIdentity) (ExternalIdentity, error) {
	identity.Provider = strings.ToLower(strings.TrimSpace(identity.Provider))
	if identity.Subject != strings.TrimSpace(identity.Subject) {
		return ExternalIdentity{}, fmt.Errorf("invalid external identity subject")
	}
	identity.Email = strings.ToLower(strings.TrimSpace(identity.Email))
	identity.PhoneE164 = strings.TrimSpace(identity.PhoneE164)
	identity.HostedDomain = strings.ToLower(strings.TrimSpace(identity.HostedDomain))
	identity.DisplayName = strings.TrimSpace(identity.DisplayName)
	if identity.Subject == "" || len(identity.Subject) > 255 || strings.IndexByte(identity.Subject, 0) >= 0 {
		return ExternalIdentity{}, fmt.Errorf("invalid external identity")
	}
	if len(identity.Email) > 254 || strings.IndexByte(identity.Email, 0) >= 0 {
		return ExternalIdentity{}, fmt.Errorf("invalid external identity email")
	}
	switch identity.Provider {
	case "google", "github":
		if identity.Email != "" && !identity.EmailVerified {
			return ExternalIdentity{}, fmt.Errorf("unverified %s email", identity.Provider)
		}
	case "phone":
		if !identity.PhoneVerified || identity.Subject != identity.PhoneE164 || !externalPhonePattern.MatchString(identity.PhoneE164) {
			return ExternalIdentity{}, fmt.Errorf("unverified phone identity")
		}
	case "wallet":
		if identity.Email != "" || identity.PhoneE164 != "" || identity.EmailVerified || identity.PhoneVerified {
			return ExternalIdentity{}, fmt.Errorf("invalid wallet identity")
		}
		if !walletSubjectPattern.MatchString(identity.Subject) {
			return ExternalIdentity{}, fmt.Errorf("invalid wallet address")
		}
	default:
		return ExternalIdentity{}, fmt.Errorf("invalid external identity")
	}
	return identity, nil
}

func createExternalProfileTx(ctx context.Context, tx pgx.Tx, port ProfileAuthPort, identity ExternalIdentity) (string, error) {
	if port == nil {
		return "", errProfileAuthPortUnavailable
	}
	profileID, emailTaken, err := port.CreateExternalProfileTx(ctx, tx, identity.Email, identity.DisplayName, identity.EmailVerified)
	if err != nil {
		return "", err
	}
	if emailTaken {
		return "", ErrAccountLinkRequired
	}
	return profileID, nil
}

// AuthenticateExternalIdentity returns the signed-in profile and whether this
// call created the account (a first-time sign-up) rather than signing an
// existing member back in or linking another provider to their account.
func (r *CredentialStore) AuthenticateExternalIdentity(ctx context.Context, identity ExternalIdentity, currentProfileID string) (*identitykit.Profile, bool, error) {
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, false, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	profileID, created, err := r.resolveIdentityTx(ctx, tx, identity, currentProfileID)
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

func (r *CredentialStore) resolveIdentityTx(ctx context.Context, tx pgx.Tx, identity ExternalIdentity, currentProfileID string) (string, bool, error) {
	var err error
	identity, err = normalizeExternalIdentity(identity)
	if err != nil {
		return "", false, err
	}
	lockKey := authAdvisoryLockKey("identity", identity.Provider, identity.Subject)
	if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended($1, 0))`, lockKey); err != nil {
		return "", false, err
	}

	if r.profileAuth == nil {
		return "", false, errProfileAuthPortUnavailable
	}
	currentAnonymous := false
	currentSuspended := false
	if currentProfileID != "" {
		uid, parseErr := database.ParseUUID(currentProfileID)
		if parseErr == nil {
			anon, status, found, statusErr := r.profileAuth.ProfileAuthStatusTx(ctx, tx, uid)
			if statusErr != nil {
				return "", false, statusErr
			}
			if !found {
				currentProfileID = ""
			} else {
				currentAnonymous = anon
				currentSuspended = strings.EqualFold(strings.TrimSpace(status), "suspended")
			}
		} else {
			currentProfileID = ""
		}
	}

	var existingProfileID string
	err = tx.QueryRow(ctx, `
		select profile_id::text from identity.auth_identities
		where provider = $1 and provider_subject = $2
	`, identity.Provider, identity.Subject).Scan(&existingProfileID)
	if err == nil {
		if currentProfileID != "" && !currentAnonymous && currentProfileID != existingProfileID {
			return "", false, ErrIdentityConflict
		}
		return existingProfileID, false, nil
	}
	if !database.IsNoRows(err) {
		return "", false, err
	}
	if currentSuspended {
		return currentProfileID, false, nil
	}

	// Whether this call turned somebody into a member for the first time, as
	// opposed to linking another provider to an account that already existed.
	// Only the former is a sign-up, and the callers report it as one.
	created := false
	targetProfileID := ""
	if identity.EmailVerified && identity.Email != "" {
		if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended($1, 0))`, authAdvisoryLockKey("email", identity.Email)); err != nil {
			return "", false, err
		}
		emailProfileID, found, err := r.profileAuth.ProfileIDByEmailTx(ctx, tx, identity.Email)
		if err != nil {
			return "", false, err
		}
		if found {
			sameAuthenticatedProfile := currentProfileID == emailProfileID && !currentAnonymous
			if currentProfileID != "" && !currentAnonymous && currentProfileID != emailProfileID {
				return "", false, ErrIdentityConflict
			}
			// Never auto-take over an existing email account from a new Google
			// sign-in — require an explicit authenticated link step instead.
			if !sameAuthenticatedProfile {
				return "", false, ErrAccountLinkRequired
			}
			// A signed-in member attaching this provider to the account they
			// already have: a link, never a new account. The provider verified
			// the exact address on the profile, which satisfies activation too.
			targetProfileID = emailProfileID
			uid, parseErr := database.ParseUUID(targetProfileID)
			if parseErr != nil {
				return "", false, parseErr
			}
			if err := r.profileAuth.MarkEmailVerifiedByIDTx(ctx, tx, uid); err != nil {
				return "", false, err
			}
		}
	}

	// A member may attach another sign-in only once they have proved they own
	// the account's address. An unconfirmed account is exactly what someone
	// registering with another person's email holds; a provider linked there
	// would outlive the owner's password reset.
	if targetProfileID == "" && currentProfileID != "" && !currentAnonymous {
		uid, err := database.ParseUUID(currentProfileID)
		if err != nil {
			return "", false, err
		}
		unconfirmed, err := r.profileAuth.ProfileEmailUnconfirmedTx(ctx, tx, uid)
		if err != nil {
			return "", false, err
		}
		if unconfirmed {
			return "", false, ErrAccountLinkRequired
		}
	}

	if targetProfileID == "" && currentProfileID != "" {
		if currentAnonymous && identitykit.SignupsPaused(ctx) {
			return "", false, identitykit.ErrSignupsPaused
		}
		// Only the anonymous case is a sign-up. A member who is already signed
		// in lands here too, when they add a second provider to their account.
		created = currentAnonymous
		targetProfileID = currentProfileID
		uid, _ := database.ParseUUID(targetProfileID)
		if err := r.profileAuth.PromoteOrFillProfileEmailTx(ctx, tx, uid, identity.Email, identity.EmailVerified); err != nil {
			return "", false, err
		}
	}

	if targetProfileID == "" {
		if identitykit.SignupsPaused(ctx) {
			return "", false, identitykit.ErrSignupsPaused
		}
		createdID, err := createExternalProfileTx(ctx, tx, r.profileAuth, identity)
		if err != nil {
			return "", false, err
		}
		created = true
		targetProfileID = createdID
	}

	profileUUID, err := database.ParseUUID(targetProfileID)
	if err != nil {
		return "", false, err
	}
	claims, err := json.Marshal(identity.Claims)
	if err != nil {
		return "", false, err
	}
	if len(claims) == 0 || string(claims) == "null" {
		claims = []byte("{}")
	}
	_, err = tx.Exec(ctx, `
		insert into identity.auth_identities (
			profile_id, provider, provider_subject, email, phone_e164,
			email_verified, phone_verified, claims
		) values ($1, $2, $3, nullif($4, ''), nullif($5, ''), $6, $7, $8::jsonb)
	`, profileUUID, identity.Provider, identity.Subject, identity.Email, identity.PhoneE164,
		identity.EmailVerified, identity.PhoneVerified, claims)
	if err != nil {
		return "", false, err
	}
	return targetProfileID, created, nil
}
