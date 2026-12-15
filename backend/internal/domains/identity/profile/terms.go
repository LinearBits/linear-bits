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
// profile, reading the current version server-side so the value recorded is
// never a client-supplied string.
//
// The version is the one the learner app compares a profile against: the
// `legalTerms` block of the siteLayout document, which is what the admin
// Config workbench edits and /api/config/site publishes. Migration 288's
// standalone `legalTerms` row is only the fallback for a site that has never
// stamped one there. Reading that row alone recorded its seeded version after
// an operator bumped the terms, so every member was re-prompted on every visit
// and the history said they accepted a revision they were never shown.
const currentTermsVersionSQL = `coalesce(
    (select nullif(btrim(value->'legalTerms'->>'version'), '') from public.site_config where key = 'siteLayout'),
    (select nullif(btrim(value->>'version'), '') from public.site_config where key = 'legalTerms'),
    '1')`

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
with current as (
  select ` + currentTermsVersionSQL + ` as version
), ins as (
  insert into public.terms_acceptances (profile_id, version, surface)
  select $1::uuid, current.version, $2 from current
  returning version, accepted_at
), stamped as (
  update public.profiles p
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
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return TermsAcceptance{}, errors.New("profile: terms store unavailable")
	}
	out := TermsAcceptance{Surface: surface}
	if err := r.db.Pool().QueryRow(ctx, recordTermsAcceptanceQuery, profileID, surface).Scan(&out.Version, &out.AcceptedAt); err != nil {
		return TermsAcceptance{}, fmt.Errorf("record terms acceptance for %s: %w", profileID, err)
	}
	out.AcceptedAt = out.AcceptedAt.UTC()
	return out, nil
}

// CurrentTermsVersion reads the published terms version ("1" when unset).
func (r *Repository) CurrentTermsVersion(ctx context.Context) (string, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return "", errors.New("profile: terms store unavailable")
	}
	var version string
	err := r.db.Pool().QueryRow(ctx, `select `+currentTermsVersionSQL).Scan(&version)
	return version, err
}
