// Package auth handles login, signup, guest sessions, and session middleware.
package auth

import (
	"context"
	"database/sql"
	"errors"
	"log/slog"
	"net/http"
	"regexp"
	"strings"
	"sync"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/alexedwards/scs/v2"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/garnet"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/mail"
	"github.com/LinearBits/linear-bits/shared/planaccess"
	"github.com/LinearBits/linear-bits/shared/safe"
)

// ExpectedPadAPIReplicas is the Railway replica count the in-process limiters
// (here and in transport/http) are sized for. Pad has no Redis, so login/OTP/
// webhook IP buckets live in each process. Without dividing, N replicas
// multiply the cluster-wide budget.
//
// Keep this equal to your deployed replica count (2 replicas enabled with
// Microsoft Garnet shared state for sessions, Hocuspocus, edge runner limits,
// and realtime hub pub/sub).
const ExpectedPadAPIReplicas = 2

// PerReplicaLimit divides a cluster-wide budget across replicas, never below 1.
func PerReplicaLimit(clusterMax int) int {
	if clusterMax < 1 {
		return 1
	}
	n := clusterMax / ExpectedPadAPIReplicas
	if n < 1 {
		return 1
	}
	return n
}

var usernamePattern = regexp.MustCompile(`^[a-z0-9][a-z0-9_.-]{2,29}$`)

var errAccountSuspended = errors.New("account suspended")
var errSessionRevoked = errors.New("session revoked")

// Store defines the data access methods required by the auth service.
type Store interface {
	profileRows
	passwordResetStore
}

// profileRows reads and writes the profiles rows a sign-in touches.
type profileRows interface {
	PromoteAdmin(ctx context.Context, email string) (bool, error)
	ProfileByID(ctx context.Context, id string) (*identitykit.Profile, error)
	SessionEpoch(ctx context.Context, id string) (int, error)
	CreatePasswordUser(ctx context.Context, email, username, passwordHash, displayName string) (*identitykit.GuestSession, error)
	UpgradeGuestToPasswordUser(ctx context.Context, guestProfileID, email, username, passwordHash, displayName string) (*identitykit.GuestSession, error)
	ProfileByEmail(ctx context.Context, email string) (*identitykit.Profile, string, error)
	ProfileByIdentifier(ctx context.Context, identifier string) (*identitykit.Profile, string, error)
	CreateGuest(ctx context.Context) (*identitykit.GuestSession, error)
}

// passwordResetStore keeps the reset links (store_password_reset.go).
type passwordResetStore interface {
	ReplacePasswordResetToken(ctx context.Context, profileID, tokenHash, userAgent string, expiresAt time.Time) (*PasswordResetToken, error)
	InvalidatePasswordResetTokens(ctx context.Context, profileID string) error
	MarkPasswordResetTokenUsed(ctx context.Context, id string) (bool, error)
	PasswordResetTokenByHash(ctx context.Context, tokenHash string) (*PasswordResetToken, error)
	ConsumePasswordReset(ctx context.Context, tokenHash, passwordHash string) (string, error)
}

// Handler manages auth HTTP handlers and session cookies.
type Handler struct {
	profiles              Store
	sessions              *scs.SessionManager
	sqlDB                 *sql.DB
	mail                  *mail.Service
	applyInboxProvisioner func(context.Context, string) error
	onboardingDrip        func(context.Context, string)
	events                *domainevents.Bus
	// termsRecorder stamps terms acceptance (migration 288); nil logs only.
	termsRecorder          func(ctx context.Context, profileID, surface string) error
	google                 GoogleProvider
	github                 GitHubProvider
	otp                    OTPProvider
	oauthCipher            *oauthStateCipher
	authCache              *authProfileCache
	limiterMu              sync.Mutex
	passwordSignupLimit    *keyedLimiter
	passwordResetLimits    *passwordResetLimiterSet
	passwordLoginByIP      *keyedLimiter
	passwordLoginByIPAndID *keyedLimiter
	passwordLoginByID      *keyedLimiter
	nativeStartLimit       *keyedLimiter
	nativeExchangeLimit    *keyedLimiter
	oauthStartLimit        *keyedLimiter
	activationLimit        *keyedLimiter
	// activationRedeemLimit is the per-address budget for redeeming links;
	// activationLimit stays the per-account resend budget.
	activationRedeemLimit *keyedLimiter
	activationLimitOnce   sync.Once
	siweNonceLimit        *keyedLimiter
	siweVerifyLimit       *keyedLimiter
	siweLimitOnce         sync.Once
	activationGateMu      sync.Mutex
	activationGateOn      bool
	activationGateKnown   bool
	activationGateAt      time.Time
	// flags is the release gate; only the `signups` flag is read here.
	flags featureflags.Gate
	// claimCompanySeat gives a member the seat their company pays for; nil
	// without company plans.
	claimCompanySeat CompanySeatClaim
	// profileAuth routes direct identity.users mutations/reads to identity/profile.
	profileAuth ProfileAuthPort
	// notifications tracks mail sent after the response.
	notifications sync.WaitGroup
	// origins and platformAdminEmail are read from the environment once, at
	// construction, never per request.
	origins            config.Origins
	platformAdminEmail string
	// Optional Microsoft Garnet accelerator for cookie sessions.
	garnetClient       *garnet.Client
	sessionPoolMaxOpen int
}

// CompanySeatClaim seats profileID when their verified address was invited by a
// company, or belongs to one whose people may join by themselves. It reports
// whether they were seated just now.
type CompanySeatClaim func(ctx context.Context, profileID, verifiedEmail string) (bool, error)

// Option configures a Handler at construction.
type Option func(*Handler)

// WithCompanySeatClaim runs claim when a member signs in or loads the app, so
// Pro through their company needs no step of theirs.
func WithCompanySeatClaim(claim CompanySeatClaim) Option {
	return func(s *Handler) { s.claimCompanySeat = claim }
}

// WithOrigins sets the origin configuration the handler was booted with, so
// request paths never re-read the environment. Without it NewHandler loads it
// once itself.
func WithOrigins(origins config.Origins) Option {
	return func(s *Handler) { s.origins = origins }
}

// WithPlatformAdminEmail sets the configured platform admin address that
// signups must not claim. Without it NewHandler loads it once itself.
func WithPlatformAdminEmail(email string) Option {
	return func(s *Handler) { s.platformAdminEmail = email }
}

// WithGarnetClient attaches an optional Microsoft Garnet client used as a
// read/write-through accelerator in front of the Postgres session store.
func WithGarnetClient(client *garnet.Client) Option {
	return func(s *Handler) { s.garnetClient = client }
}

// WithSessionPoolMaxOpen overrides the Postgres session store max open
// connections when > 0 (e.g. reduced when Garnet absorbs session reads).
func WithSessionPoolMaxOpen(maxOpen int) Option {
	return func(s *Handler) {
		if maxOpen > 0 {
			s.sessionPoolMaxOpen = maxOpen
		}
	}
}

// notifyInBackground runs fn after the response, past the request's own cancellation.
func (s *Handler) notifyInBackground(ctx context.Context, name string, fn func(context.Context)) {
	safe.GoWG(context.WithoutCancel(ctx), &s.notifications, name, fn)
}

// WaitNotifications blocks until every mail started so far has been handed to
// the provider. Shutdown calls it under its drain budget: the client was
// already told the mail is on its way.
func (s *Handler) WaitNotifications() {
	if s != nil {
		s.notifications.Wait()
	}
}

// NewHandler constructs an auth handler with optional session storage.
func NewHandler(profiles Store, databaseURL string, mailSvc *mail.Service, options ...Option) (*Handler, error) {
	googleProvider, oauthCipher := newGoogleProviderFromEnv()
	githubProvider := newGitHubProviderFromEnv()
	if oauthCipher == nil {
		oauthCipher = newOAuthStateCipher(oauthStateSecret(config.LoadOAuth().GitHubClientSecret))
	}
	if disabled := providersMissingStateCipher(googleProvider, githubProvider, oauthCipher); len(disabled) > 0 {
		slog.Error("auth: configured sign-in providers are disabled because OAUTH_STATE_SECRET is not set; "+
			"production never seals OAuth state with a provider client secret, so /api/auth/providers reports them off",
			"providers", strings.Join(disabled, ","))
	}
	svc := &Handler{
		profiles: profiles, mail: mailSvc, google: googleProvider, github: githubProvider,
		otp: newTwilioVerifyProviderFromEnv(), oauthCipher: oauthCipher,
		authCache:           newAuthProfileCache(),
		passwordSignupLimit: newKeyedLimiter(PerReplicaLimit(passwordSignupsPerHour), time.Hour),
		passwordResetLimits: newPasswordResetLimiterSet(),
		nativeStartLimit:    newKeyedLimiter(PerReplicaLimit(30), 15*time.Minute),
		nativeExchangeLimit: newKeyedLimiter(PerReplicaLimit(60), 15*time.Minute),
		oauthStartLimit:     newKeyedLimiter(PerReplicaLimit(oauthStartBudget), 15*time.Minute),
		origins:             config.LoadOrigins(),
		platformAdminEmail:  config.LoadPlatformAdmin().Email,
	}
	for _, option := range options {
		option(svc)
	}
	warnIgnoredCrossSiteCookies(svc.origins)
	if strings.TrimSpace(databaseURL) == "" {
		return svc, nil
	}
	sm, db, err := newSessionManagerWithOptions(databaseURL, svc.origins, svc.sessionPoolMaxOpen, svc.garnetClient)
	if err != nil {
		return svc, err
	}
	svc.sessions = sm
	svc.sqlDB = db
	return svc, nil
}

// providersMissingStateCipher names the OAuth providers whose credentials are
// complete but which googleEnabled/githubEnabled will still report off for
// want of a state cipher. Without it a production deploy that set the client
// id and secret, but not OAUTH_STATE_SECRET, lost Google and GitHub sign-in
// (and native app sign-in) with nothing in the boot log to say why.
func providersMissingStateCipher(google GoogleProvider, github GitHubProvider, cipher *oauthStateCipher) []string {
	if cipher != nil {
		return nil
	}
	var disabled []string
	if google != nil && google.Enabled() {
		disabled = append(disabled, "google")
	}
	if github != nil && github.Enabled() {
		disabled = append(disabled, "github")
	}
	return disabled
}

// Release policy for the `signups` flag — pause growth, never access. Off
// stops anybody becoming a member for the first time; everyone who already is
// one keeps every way in. See signups_release.go.
//
//	closed  POST /api/auth/signup — new password accounts and guest upgrades
//	closed  GET  /api/auth/{google,github}/callback — only when the identity is
//	        new, or would upgrade a guest (redirects with auth_error=signups_paused;
//	        covers native app sign-in, which completes here too)
//	closed  POST /api/auth/otp/verify, POST /api/auth/wallet/verify — the same
//	        first-time case, decided inside the identity transaction
//	open    POST /api/auth/login, and every provider callback for an identity
//	        that already has an account — sign-in is never paused
//	open    linking another provider to a signed-in member's own account
//	open    POST /api/auth/guest — an anonymous session, not an account; every
//	        visitor gets one at boot, so closing it would break the app for all
//	open    password reset, activation, logout, /me, providers (which reports
//	        signup.enabled=false so the dialog hides its sign-up tab)
func (s *Handler) Register(mux httproute.Router) {
	if s != nil {
		s.ensurePasswordSignupLimiter()
		s.ensurePasswordResetLimiters()
		s.ensureNativeAuthLimiters()
		s.ensureOAuthStartLimiter()
	}
	open := httproute.With(mux, httproute.Access(httproute.Public))
	// Delegated: the session is optional. Sign-in entry points adopt or link a
	// current session when there is one; logout and guest act on it if present.
	delegated := httproute.With(mux, httproute.Access(httproute.Delegated))
	open.HandleFunc("GET /api/auth/providers", s.handleProviders)
	delegated.HandleFunc("POST /api/auth/native/exchange", s.handleNativeOAuthExchange)
	delegated.HandleFunc("GET /api/auth/google/start", s.handleGoogleStart)
	delegated.HandleFunc("GET /api/auth/google/callback", s.handleGoogleCallback)
	delegated.HandleFunc("GET /api/auth/github/start", s.handleGitHubStart)
	delegated.HandleFunc("GET /api/auth/github/callback", s.handleGitHubCallback)
	delegated.HandleFunc("POST /api/auth/otp/start", s.handleOTPStart)
	delegated.HandleFunc("POST /api/auth/otp/verify", s.handleOTPVerify)
	delegated.HandleFunc("POST /api/auth/wallet/nonce", s.handleWalletNonce)
	delegated.HandleFunc("POST /api/auth/wallet/verify", s.handleWalletVerify)
	delegated.HandleFunc("POST /api/auth/signup", s.handleSignup)
	open.HandleFunc("POST /api/auth/login", s.handleLogin)
	delegated.HandleFunc("POST /api/auth/guest", s.handleGuest)
	delegated.HandleFunc("POST /api/auth/logout", s.handleLogout)
	delegated.HandleFunc("GET /api/auth/me", s.handleMe)
	delegated.HandleFunc("POST /api/auth/stop-impersonation", s.handleStopImpersonation)
	open.HandleFunc("POST /api/auth/forgot-password", s.handleForgotPassword)
	open.HandleFunc("POST /api/auth/reset-password", s.handleResetPassword)
	s.registerActivationRoutes(mux)
}

// Close shuts down the session SQL connection.
func (s *Handler) Close() {
	if s == nil {
		return
	}
	s.authCache.close()
	s.limiterMu.Lock()
	s.passwordSignupLimit.close()
	s.passwordResetLimits.close()
	s.nativeStartLimit.close()
	s.nativeExchangeLimit.close()
	s.oauthStartLimit.close()
	s.activationLimit.close()
	s.activationRedeemLimit.close()
	s.siweNonceLimit.close()
	s.siweVerifyLimit.close()
	s.limiterMu.Unlock()
	if s.sessions != nil {
		if store, ok := s.sessions.Store.(interface{ Close() }); ok {
			store.Close()
		}
	}
	if s.garnetClient != nil {
		_ = s.garnetClient.Close()
	}
	if s.sqlDB != nil {
		_ = s.sqlDB.Close()
	}
}

// SessionsEnabled reports whether cookie sessions can be issued and validated.
func (s *Handler) SessionsEnabled() bool {
	return s != nil && s.sessions != nil
}

// WithApplyInboxProvisioner wires apply-inbox provisioning for signed-in profiles.
func WithApplyInboxProvisioner(provisioner func(context.Context, string) error) Option {
	return func(s *Handler) { s.applyInboxProvisioner = provisioner }
}

// WithOnboardingDrip wires the onboarding drip starter callback.
func WithOnboardingDrip(start func(context.Context, string)) Option {
	return func(s *Handler) { s.onboardingDrip = start }
}

// WithEventBus publishes domainevents.AccountCreated for new accounts.
func WithEventBus(bus *domainevents.Bus) Option {
	return func(s *Handler) { s.events = bus }
}

func (s *Handler) publishAccountCreated(ctx context.Context, profileID, method string) {
	if s == nil || strings.TrimSpace(profileID) == "" {
		return
	}
	// Durable: a sign-up whose welcome and ERP sync are lost to a full queue or a
	// crash is never retried, because the account already exists.
	_ = domainevents.PublishDurable(ctx, s.events, domainevents.AccountCreated, profileID, domainevents.AccountCreatedPayload{Method: method})
}

// announceCreatedAccount publishes AccountCreated for a provider, phone, or
// wallet sign-in that created the account. It runs as soon as the account is
// committed, before the session is issued: a failed session write followed by
// a retry signs in to the existing account, which would never announce it.
func (s *Handler) announceCreatedAccount(ctx context.Context, p *identitykit.Profile, created bool) {
	if created && p != nil {
		s.publishAccountCreated(ctx, p.ID, "provider")
	}
}

func (s *Handler) startOnboardingDrip(ctx context.Context, profileID string) {
	if s == nil || s.onboardingDrip == nil || strings.TrimSpace(profileID) == "" {
		return
	}
	s.onboardingDrip(ctx, profileID)
}

func (s *Handler) provisionApplyInbox(ctx context.Context, p *identitykit.Profile) {
	if s == nil || s.applyInboxProvisioner == nil || p == nil || p.IsAnonymous {
		return
	}
	if err := s.applyInboxProvisioner(ctx, p.ID); err != nil {
		slog.WarnContext(ctx, "auth: apply inbox provisioning failed", "profile", p.ID, "error", err)
	}
}

// withCompanySeat returns p with the Pro seat their company pays for, taking it
// up first when one is waiting. A failure leaves p as it was: the next load
// tries again.
func (s *Handler) withCompanySeat(ctx context.Context, p *identitykit.Profile) *identitykit.Profile {
	if s == nil || s.claimCompanySeat == nil || p == nil || p.IsAnonymous || p.EmailVerifiedAt == nil ||
		strings.TrimSpace(p.Email) == "" || planaccess.SeatLive(p.CompanyAccessUntil, time.Now()) {
		return p
	}
	seated, err := s.claimCompanySeat(ctx, p.ID, p.Email)
	if err != nil {
		slog.WarnContext(ctx, "auth: company seat not claimed", "profile", p.ID, "error", err)
		return p
	}
	if !seated {
		return p
	}
	s.InvalidateAuthCache(p.ID)
	fresh, _, err := s.profileAndEpoch(ctx, p.ID)
	if err != nil || fresh == nil {
		slog.WarnContext(ctx, "auth: seated profile not reloaded", "profile", p.ID, "error", err)
		return p
	}
	return fresh
}

func (s *Handler) writeSessionsUnavailable(w http.ResponseWriter) {
	httputil.WriteErr(w, http.StatusServiceUnavailable, "sessions unavailable")
}

// ValidEmail performs basic email validation.
func ValidEmail(email string) bool {
	email = strings.TrimSpace(strings.ToLower(email))
	if len(email) < 3 || len(email) > 254 {
		return false
	}
	if !utf8.ValidString(email) || strings.IndexFunc(email, func(r rune) bool {
		return unicode.IsControl(r) || unicode.IsSpace(r)
	}) >= 0 {
		return false
	}
	at := strings.LastIndex(email, "@")
	if at < 1 || at >= len(email)-1 {
		return false
	}
	return strings.Contains(email[at+1:], ".")
}

// NormalizeUsername enforces the public, case-insensitive username contract.
func NormalizeUsername(username string) (string, bool) {
	username = strings.ToLower(strings.TrimSpace(username))
	return username, usernamePattern.MatchString(username)
}

// isPlatformAdminEmail reports whether an address is the configured platform
// admin, keyed on email so it works before any profile row exists.
func (s *Handler) isPlatformAdminEmail(email string) bool {
	adminEmail := s.platformAdminEmail
	if adminEmail == "" || adminEmail != identitykit.ConfiguredPlatformAdminEmail() {
		return false
	}
	return strings.TrimSpace(strings.ToLower(email)) == adminEmail
}

// maybePromotePlatformAdmin elevates a provider-verified identity that matches
// PLATFORM_ADMIN_EMAIL. Only the OAuth callbacks may call this, because only
// they have an identity provider's word that the address belongs to the caller,
// and what they pass must be the address the PROVIDER verified (see
// promotePlatformAdminAfterOAuth), never a profile's own email.
//
// Neither password signup nor password login qualifies. Signup accepts a
// self-asserted email, and login only proves the caller knows a hash that
// signup let them choose — so an attacker who knows the allowlisted address
// could register it and be promoted on the next sign-in whenever
// PLATFORM_ADMIN_PASSWORD is unset and bootstrapPlatformAdmin skipped creating
// the row. Operators who want a password admin must set
// PLATFORM_ADMIN_PASSWORD so boot creates and promotes the account before
// anyone can register it.
func (s *Handler) maybePromotePlatformAdmin(ctx context.Context, email string) {
	email = strings.TrimSpace(strings.ToLower(email))
	if !s.isPlatformAdminEmail(email) {
		return
	}
	if _, err := s.profiles.PromoteAdmin(ctx, email); err != nil {
		slog.ErrorContext(ctx, "auth: platform admin promotion failed; the account keeps member access", "error", err)
		return
	}
	if p, _, err := s.profiles.ProfileByEmail(ctx, email); err == nil && p != nil {
		s.InvalidateAuthCache(p.ID)
	}
}

// promotePlatformAdminAfterOAuth is where an OAuth callback decides whether the
// account that just signed in becomes the platform admin. verifiedEmail is what
// the provider vouched for, already blank when it did not verify one.
//
// It is not the profile's email that proves anything. A password account's
// address is self-asserted, and linking a provider to it leaves that address
// alone, so keying on the profile let someone who registered
// PLATFORM_ADMIN_EMAIL link any Google or GitHub account of their own and be
// promoted. The signed-in profile must also be the row holding the verified
// address, because PromoteAdmin promotes whichever profile has that email.
func (s *Handler) promotePlatformAdminAfterOAuth(ctx context.Context, p *identitykit.Profile, verifiedEmail string) {
	verifiedEmail = strings.TrimSpace(verifiedEmail)
	if p == nil || verifiedEmail == "" || !strings.EqualFold(verifiedEmail, strings.TrimSpace(p.Email)) {
		return
	}
	s.maybePromotePlatformAdmin(ctx, verifiedEmail)
}
