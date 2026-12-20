package identitykit

import (
	"context"
	"errors"
	"strings"
	"time"
)

// Profile is a user profile row.
type Profile struct {
	ID               string `json:"id"`
	DisplayName      string `json:"display_name"`
	AvatarSeed       string `json:"avatar_seed"`
	PersonalRoomCode string `json:"personal_room_code"`
	Email            string `json:"email,omitempty"`
	Username         string `json:"username,omitempty"`
	IsAdmin          bool   `json:"is_admin"`
	IsTest           bool   `json:"is_test,omitempty"`
	AdminRole        string `json:"admin_role,omitempty"`
	AdminEmailDomain string `json:"admin_email_domain,omitempty"`
	// Per-module admin grants, {moduleId: "view"|"manage"}. Hydrated for admin
	// profiles only (see auth.hydrateAdminModules) — it is dead weight on the
	// millions of learner requests that never touch a console route, and an
	// empty map on a non-admin is indistinguishable from the truth.
	AdminModules map[string]string `json:"admin_modules,omitempty"`
	// When the account proved it owns its email address. Nil means unverified.
	// Hydrated alongside the admin grants (auth.hydrateAccountFlags) because,
	// like them, it is not carried by the sqlc profile row.
	EmailVerifiedAt *time.Time `json:"email_verified_at,omitempty"`
	// TermsVersion is the site_config.legalTerms version this member last
	// accepted (migration 288); empty means never recorded. The client
	// compares it with the current version to decide whether to re-prompt.
	// Hydrated with the auth fields, like EmailVerifiedAt.
	TermsVersion       string     `json:"terms_version,omitempty"`
	IsAnonymous        bool       `json:"is_anonymous"`
	XP                 int        `json:"xp"`
	Level              int        `json:"level"`
	PlanID             string     `json:"plan_id"`
	SubscriptionStatus string     `json:"subscription_status"`
	CurrentPeriodEnd   *time.Time `json:"current_period_end,omitempty"`
	// CompanyAccessUntil is set while a company seat gives this member Pro. The
	// plan fields above already count the seat; this says where it came from.
	CompanyAccessUntil   *time.Time `json:"company_access_until,omitempty"`
	AccountStatus        string     `json:"account_status"`
	SuspendedAt          *time.Time `json:"-"`
	SuspensionReason     string     `json:"-"`
	SuspendedByProfileID string     `json:"-"`
	CreatedAt            time.Time  `json:"created_at"`
	UpdatedAt            time.Time  `json:"updated_at"`
}

func (p *Profile) IsSuspended() bool {
	return p != nil && strings.EqualFold(strings.TrimSpace(p.AccountStatus), "suspended")
}

type GuestSession struct {
	ProfileID    string  `json:"profile_id"`
	SessionToken string  `json:"-"`
	Profile      Profile `json:"profile"`
	// True only when this response created the account, so the SPA can report
	// a sign-up rather than a sign-in. Omitted everywhere else, including the
	// guest endpoint, where no member account exists yet.
	AccountCreated bool `json:"account_created,omitempty"`
}

// ErrGuestNotUpgradable means the supplied profile id is not an anonymous
// profile that can be adopted by a signup.
var ErrGuestNotUpgradable = errors.New("profile is not an upgradable guest")

// ErrEmailTaken and ErrUsernameTaken report a signup that collides with an
// existing account.
var (
	ErrEmailTaken    = errors.New("email already registered")
	ErrUsernameTaken = errors.New("username already registered")
)

// AuthFields are the auth-only profile columns the session check reads
// alongside the profile itself.
type AuthFields struct {
	SessionEpoch    int
	AdminModules    []byte // raw jsonb; '{}' when unset
	EmailVerifiedAt *time.Time
	TermsVersion    string
}

// ErrSignupsPaused refuses an external sign-in that would make somebody a
// member for the first time while the `signups` release flag is off.
var ErrSignupsPaused = errors.New("signups_paused")

type signupsPausedKey struct{}

// WithSignupsPaused marks ctx so identity resolution refuses to create an
// account or upgrade a guest (ErrSignupsPaused), while an existing member still
// signs in and may link another provider. The auth handler sets it from the
// `signups` flag; the decision has to be made inside the identity transaction
// because only there is it known whether this sign-in is a first one.
func WithSignupsPaused(ctx context.Context) context.Context {
	return context.WithValue(ctx, signupsPausedKey{}, true)
}

// SignupsPaused reports whether ctx carries the WithSignupsPaused marker.
func SignupsPaused(ctx context.Context) bool {
	paused, _ := ctx.Value(signupsPausedKey{}).(bool)
	return paused
}
