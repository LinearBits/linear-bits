package profile

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"
)

// Terms acceptance (migration 288).
//
// One statement records the acceptance in the history table and stamps the
// profile, reading the current version server-side via the auth domain's
// TermsVersionReader so the value recorded is never a client-supplied string.

// TermsSurface names where an acceptance was collected.
const (
	TermsSurfaceSignup     = "signup"
	TermsSurfaceProfile    = "profile"
	TermsSurfaceOnboarding = "onboarding"
	TermsSurfaceCheckout   = "checkout"
)

var termsSurfaces = map[string]bool{
	TermsSurfaceSignup: true, TermsSurfaceProfile: true, TermsSurfaceOnboarding: true, TermsSurfaceCheckout: true,
}

// ErrInvalidTermsSurface rejects a surface the schema does not allow.
var ErrInvalidTermsSurface = errors.New("profile: unknown terms surface")

// TermsAcceptance is what RecordTermsAcceptance returns and what the profile
// endpoint answers with.
type TermsAcceptance struct {
	Version    string    `json:"version"`
	AcceptedAt time.Time `json:"accepted_at"`
	Surface    string    `json:"surface"`
}

const recordTermsAcceptanceQuery = `
with ins as (
  insert into identity.terms_acceptances (profile_id, version, surface)
  values ($1::uuid, $3, $2)
  returning version, accepted_at
), stamped as (
  update identity.users p
     set terms_accepted_at = ins.accepted_at, terms_version = ins.version, updated_at = now()
    from ins where p.id = $1::uuid
  returning p.id
)
select ins.version, ins.accepted_at from ins`

// RecordTermsAcceptance appends an acceptance of the current terms version
// for the profile and stamps the profile row.
func (r *Repository) RecordTermsAcceptance(ctx context.Context, profileID, surface string) (TermsAcceptance, error) {
	surface = strings.TrimSpace(surface)
	if !termsSurfaces[surface] {
		return TermsAcceptance{}, ErrInvalidTermsSurface
	}
	version, err := r.CurrentTermsVersion(ctx)
	if err != nil {
		return TermsAcceptance{}, fmt.Errorf("read current terms version for %s: %w", profileID, err)
	}
	out := TermsAcceptance{Surface: surface}
	if err := r.db.Pool().QueryRow(ctx, recordTermsAcceptanceQuery, profileID, surface, version).Scan(&out.Version, &out.AcceptedAt); err != nil {
		return TermsAcceptance{}, fmt.Errorf("record terms acceptance for %s: %w", profileID, err)
	}
	out.AcceptedAt = out.AcceptedAt.UTC()
	return out, nil
}

// CurrentTermsVersion reads the published terms version ("1" when unset).
func (r *Repository) CurrentTermsVersion(ctx context.Context) (string, error) {
	if r.termsVersionReader == nil {
		return "", errors.New("profile: terms version reader is not configured")
	}
	return r.termsVersionReader(ctx)
}
