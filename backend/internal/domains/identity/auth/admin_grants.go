package auth

import (
	"context"
	"database/sql"
	"encoding/json"
	"log/slog"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// hydrateAccountFlags fills the two profile fields sqlc does not carry:
// per-module admin grants, and when the address was verified.
//
// It runs in the one place every authenticated request already funnels through
// (profileAndEpoch), rather than in the admin package, because the
// CanManage*/CanAccessModule predicates are called from twenty files across
// billing, content, learning and feedback. Hydrating only at the admin
// package's own gate would leave those call sites reading an empty grant map
// and — since the model fails closed — silently 403 every granted admin
// outside /api/admin.
//
// One query for both, and only for real accounts: a guest has neither, and the
// result rides the 5s auth cache, so a signed-in user pays this once per
// window rather than once per request.
func (s *Handler) hydrateAccountFlags(ctx context.Context, p *identitykit.Profile) {
	if p == nil || p.IsAnonymous || p.ID == "" {
		return
	}
	isAdminShaped := p.AdminRole != "" || p.IsAdmin
	if isAdminShaped {
		// Set before the query so a failed read is "no grants", never "grants
		// unknown" — the access model fails closed and needs a map to read.
		p.AdminModules = map[string]string{}
	}
	port := s.requireProfileAuth()
	if s == nil || s.sqlDB == nil || port == nil {
		if isAdminShaped {
			slog.WarnContext(ctx, "auth: admin module grants unavailable (no db handle or profile port)", "profile", p.ID)
		}
		return
	}
	raw, verifiedAt, termsVersion, found, err := port.AccountFlagsByIDSQL(ctx, s.sqlDB, p.ID)
	if err != nil {
		slog.ErrorContext(ctx, "auth: account flag lookup failed", "error", err, "profile", p.ID)
		return
	}
	if !found {
		return
	}
	p.TermsVersion = termsVersion.String
	applyAccountFlags(p, raw, verifiedAt)
}

// epochAndAccountFlags is SessionEpoch + hydrateAccountFlags in one round trip
// on the auth cache miss path. A failed read is an error (the epoch decides
// revocation, so it must not be guessed); a missing row is epoch 0 and no
// grants, matching the two separate reads it replaces.
func (s *Handler) epochAndAccountFlags(ctx context.Context, p *identitykit.Profile) (int, error) {
	port := s.requireProfileAuth()
	if s.sqlDB == nil || port == nil {
		epoch, err := s.profiles.SessionEpoch(ctx, p.ID)
		if err != nil {
			return 0, err
		}
		s.hydrateAccountFlags(ctx, p)
		return epoch, nil
	}
	if !p.IsAnonymous && (p.AdminRole != "" || p.IsAdmin) {
		p.AdminModules = map[string]string{}
	}
	epoch, raw, verifiedAt, termsVersion, found, err := port.EpochAndAccountFlagsByIDSQL(ctx, s.sqlDB, p.ID)
	if err != nil {
		return 0, err
	}
	if !found {
		return 0, nil
	}
	if !p.IsAnonymous {
		p.TermsVersion = termsVersion.String
		applyAccountFlags(p, raw, verifiedAt)
	}
	return epoch, nil
}

// authFieldsLoader reads the profile and its auth columns in one query.
// *profile.Repository implements it; a Store without it falls back to
// ProfileByID + epochAndAccountFlags (two round trips).
type authFieldsLoader interface {
	ProfileWithAuthFields(ctx context.Context, id string) (*identitykit.Profile, identitykit.AuthFields, error)
}

// applyAuthFields hydrates p from a one-query read exactly as
// epochAndAccountFlags does from its own.
func applyAuthFields(p *identitykit.Profile, f identitykit.AuthFields) {
	if p.IsAnonymous {
		return
	}
	if p.AdminRole != "" || p.IsAdmin {
		p.AdminModules = map[string]string{}
	}
	var verifiedAt sql.NullTime
	if f.EmailVerifiedAt != nil {
		verifiedAt = sql.NullTime{Time: *f.EmailVerifiedAt, Valid: true}
	}
	p.TermsVersion = f.TermsVersion
	applyAccountFlags(p, f.AdminModules, verifiedAt)
}

func applyAccountFlags(p *identitykit.Profile, raw []byte, verifiedAt sql.NullTime) {
	if verifiedAt.Valid {
		t := verifiedAt.Time
		p.EmailVerifiedAt = &t
	}
	if p.AdminRole == "" && !p.IsAdmin {
		return
	}
	var parsed map[string]string
	if err := json.Unmarshal(raw, &parsed); err != nil {
		// A hand-edited or legacy blob whose values are not strings. Treating
		// it as "no grants" is the safe reading; treating it as "unknown, so
		// allow" is not.
		slog.Error("auth: admin module grants malformed", "error", err, "profile", p.ID)
		return
	}
	p.AdminModules = identitykit.NormalizeModuleGrants(parsed)
}

// EmailVerified reports whether the account has proved it owns its address.
// An account with no address at all (phone or wallet sign-in) is not blocked by
// an email gate it can never satisfy.
func EmailVerified(p *identitykit.Profile) bool {
	if p == nil {
		return false
	}
	if p.Email == "" {
		return true
	}
	return p.EmailVerifiedAt != nil && !p.EmailVerifiedAt.IsZero()
}
