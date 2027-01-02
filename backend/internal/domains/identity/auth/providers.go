package auth

import (
	"context"
	"crypto/subtle"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
	"unicode"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	googleOAuthStateTTL = 10 * time.Minute
	oauthBindingKey     = "auth_oauth_binding"
)

var oauthStatePattern = regexp.MustCompile(`^[A-Za-z0-9_-]{43}$`)

type providerStore interface {
	SaveOAuthState(context.Context, []byte, OAuthState) error
	ConsumeOAuthState(context.Context, []byte, string) (OAuthState, bool, error)
	AuthenticateExternalIdentity(context.Context, ExternalIdentity, string) (*identitykit.Profile, bool, error)
	ReserveOTPChallenge(context.Context, string, string, string, []byte, time.Time) (*OTPChallenge, error)
	ActivateOTPChallenge(context.Context, string, string) error
	CancelOTPChallenge(context.Context, string) error
	BeginOTPVerification(context.Context, string, string, []byte, int) (*OTPChallenge, error)
	CompleteOTPAuthentication(context.Context, string, string) (*identitykit.Profile, bool, error)
	ReserveSIWEChallenge(ctx context.Context, profileID string, nonceHash, bindingHash []byte, domain string, expiresAt time.Time) error
	ConsumeSIWEChallenge(ctx context.Context, nonceHash, bindingHash []byte) (string, string, bool, error)
}

type oauthCallbackState struct {
	store    providerStore
	state    OAuthState
	code     string
	verifier string
}

func (s *Handler) authProviderStore() (providerStore, bool) {
	store, ok := s.profiles.(providerStore)
	return store, ok
}

func (s *Handler) googleEnabled() bool {
	_, storeOK := s.authProviderStore()
	_, originOK := allowedReturnOrigin(s.origins, "")
	return s.SessionsEnabled() && storeOK && s.google != nil && s.google.Enabled() && s.oauthCipher != nil && originOK && !crossSiteCookiesEnabled(s.origins)
}

func (s *Handler) githubEnabled() bool {
	_, storeOK := s.authProviderStore()
	_, originOK := allowedReturnOrigin(s.origins, "")
	return s.SessionsEnabled() && storeOK && s.github != nil && s.github.Enabled() && s.oauthCipher != nil && originOK && !crossSiteCookiesEnabled(s.origins)
}

func (s *Handler) phoneEnabled() bool {
	_, storeOK := s.authProviderStore()
	return s.SessionsEnabled() && storeOK && s.otp != nil && s.otp.Enabled()
}

func (s *Handler) handleProviders(w http.ResponseWriter, r *http.Request) {
	passwordEnabled := s.SessionsEnabled()
	passwordIdentifiers := []string{}
	if passwordEnabled {
		passwordIdentifiers = []string{"email", "username"}
	}
	channels := []string{"sms"}
	if config.Enabled("TWILIO_VERIFY_WHATSAPP_ENABLED") {
		channels = append(channels, "whatsapp")
	}
	phoneEnabled := s.phoneEnabled()
	if !phoneEnabled {
		channels = []string{}
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, authProvidersResponse{
		Password: passwordProviderInfo{Enabled: passwordEnabled, Identifiers: passwordIdentifiers},
		Google:   oauthProviderInfo{Enabled: s.googleEnabled(), StartURL: "/api/auth/google/start"},
		Github:   oauthProviderInfo{Enabled: s.githubEnabled(), StartURL: "/api/auth/github/start"},
		Phone:    phoneProviderInfo{Enabled: phoneEnabled, Channels: channels},
		Wallet:   walletProviderInfo{Enabled: s.walletEnabled(), NonceURL: "/api/auth/wallet/nonce"},
		Signup:   toggleProviderInfo{Enabled: passwordEnabled && s.signupsOpen(r)},
		Native: nativeProviderInfo{
			Enabled:     s.nativeAuthEnabled(),
			ClientID:    nativeClientID,
			RedirectURI: configuredNativeRedirectURI(),
			ExchangeURL: "/api/auth/native/exchange",
		},
	})
}

type authProvidersResponse struct {
	Password passwordProviderInfo `json:"password"`
	Google   oauthProviderInfo    `json:"google"`
	Github   oauthProviderInfo    `json:"github"`
	Phone    phoneProviderInfo    `json:"phone"`
	Wallet   walletProviderInfo   `json:"wallet"`
	Signup   toggleProviderInfo   `json:"signup"`
	Native   nativeProviderInfo   `json:"native"`
}

type passwordProviderInfo struct {
	Enabled     bool     `json:"enabled"`
	Identifiers []string `json:"identifiers"`
}

type oauthProviderInfo struct {
	Enabled  bool   `json:"enabled"`
	StartURL string `json:"start_url"`
}

type phoneProviderInfo struct {
	Enabled  bool     `json:"enabled"`
	Channels []string `json:"channels"`
}

type walletProviderInfo struct {
	Enabled  bool   `json:"enabled"`
	NonceURL string `json:"nonce_url"`
}

type toggleProviderInfo struct {
	Enabled bool `json:"enabled"`
}

type nativeProviderInfo struct {
	Enabled     bool   `json:"enabled"`
	ClientID    string `json:"client_id"`
	RedirectURI string `json:"redirect_uri"`
	ExchangeURL string `json:"exchange_url"`
}

func (s *Handler) handleGoogleStart(w http.ResponseWriter, r *http.Request) {
	if !s.googleEnabled() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "Google sign-in unavailable")
		return
	}
	s.startOAuth(w, r, "google", "Google", func(state, nonce, verifier string) string {
		return s.google.AuthorizationURL(state, nonce, verifier)
	})
}

func (s *Handler) startOAuth(w http.ResponseWriter, r *http.Request, provider, name string, authorizationURL func(state, nonce, verifier string) string) {
	if s.IsImpersonating(r.Context()) {
		httputil.WriteErr(w, http.StatusForbidden, "sign-in unavailable while impersonating")
		return
	}
	native, ok := s.nativeOAuthStart(w, r)
	if !ok {
		return
	}
	returnTo, ok := safeReturnTo(r.URL.Query().Get("return_to"))
	if !ok {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid return_to")
		return
	}
	returnOrigin, ok := allowedReturnOrigin(s.origins, r.URL.Query().Get("return_origin"))
	if !ok {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid return_origin")
		return
	}
	if native == nil && !s.oauthStartAllowed(w, r) {
		return
	}
	if native != nil {
		returnTo = configuredNativeRedirectURI()
	}
	state, err := randomURLToken(32)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, name+" sign-in failed")
		return
	}
	nonce, err := randomURLToken(32)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, name+" sign-in failed")
		return
	}
	verifier, err := randomURLToken(48)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, name+" sign-in failed")
		return
	}
	binding, err := randomURLToken(32)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, name+" sign-in failed")
		return
	}
	verifierEnc, err := s.oauthCipher.Encrypt(verifier, state)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, name+" sign-in failed")
		return
	}
	profileID := s.currentAuthenticatedProfileID(r)
	store, _ := s.authProviderStore()
	if err := store.SaveOAuthState(r.Context(), hashAuthToken(state), OAuthState{
		Provider: provider, ProfileID: profileID, NonceHash: hashAuthToken(nonce), SessionBindingHash: hashAuthToken(binding),
		PKCEVerifierEnc: verifierEnc, ReturnOrigin: returnOrigin, ReturnTo: returnTo,
		ExpiresAt: time.Now().UTC().Add(googleOAuthStateTTL), Native: native,
	}); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, name+" sign-in failed")
		return
	}
	s.sessions.Put(r.Context(), oauthBindingKey, binding)
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Referrer-Policy", "no-referrer")
	http.Redirect(w, r, authorizationURL(state, nonce, verifier), http.StatusSeeOther)
}

func (s *Handler) handleGoogleCallback(w http.ResponseWriter, r *http.Request) {
	callback := s.consumeOAuthCallback(w, r, "google")
	if callback == nil {
		return
	}
	if s.google == nil || !s.google.Enabled() {
		s.redirectOAuthResult(w, r, callback.state, "unavailable")
		return
	}
	identity, err := s.google.Exchange(r.Context(), callback.code, callback.verifier)
	if err != nil {
		slog.WarnContext(r.Context(), "auth: Google code exchange failed", "error", err)
		s.redirectOAuthResult(w, r, callback.state, "exchange_failed")
		return
	}
	if identity.Nonce == "" || subtle.ConstantTimeCompare(hashAuthToken(identity.Nonce), callback.state.NonceHash) != 1 {
		s.redirectOAuthResult(w, r, callback.state, "invalid_nonce")
		return
	}
	if !identity.EmailVerified {
		identity.Email = ""
	}
	s.finishOAuthCallback(w, r, callback, ExternalIdentity{
		Provider: "google", Subject: identity.Subject, Email: identity.Email,
		EmailVerified: identity.EmailVerified, DisplayName: identity.DisplayName,
		HostedDomain: identity.HostedDomain,
		Claims:       map[string]any{"hosted_domain": identity.HostedDomain},
	})
}

func (s *Handler) consumeOAuthCallback(w http.ResponseWriter, r *http.Request, provider string) *oauthCallbackState {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Referrer-Policy", "no-referrer")
	stateValue := strings.TrimSpace(r.URL.Query().Get("state"))
	if !oauthStatePattern.MatchString(stateValue) {
		s.redirectAuthResult(w, r, "", "/", "invalid_state")
		return nil
	}
	if s.IsImpersonating(r.Context()) {
		s.redirectAuthResult(w, r, "", "/", "invalid_session")
		return nil
	}
	binding := s.sessionString(r.Context(), oauthBindingKey)
	if binding == "" {
		s.redirectAuthResult(w, r, "", "/", "invalid_session")
		return nil
	}
	store, ok := s.authProviderStore()
	if !ok {
		s.redirectAuthResult(w, r, "", "/", "unavailable")
		return nil
	}
	state, found, err := store.ConsumeOAuthState(r.Context(), hashAuthToken(stateValue), provider)
	if err != nil || !found {
		s.redirectAuthResult(w, r, "", "/", "invalid_state")
		return nil
	}
	if state.Native != nil {
		redirectURI := configuredNativeRedirectURI()
		legacy := state.ReturnTo == "/" && redirectURI == nativeRedirectURI
		if redirectURI == "" || (!legacy && state.ReturnTo != redirectURI) {
			s.redirectAuthResult(w, r, "", "/", "invalid_state")
			return nil
		}
	}
	if subtle.ConstantTimeCompare(hashAuthToken(binding), state.SessionBindingHash) != 1 {
		s.redirectOAuthResult(w, r, state, "invalid_session")
		return nil
	}
	s.sessions.Remove(r.Context(), oauthBindingKey)
	currentProfileID := s.currentAuthenticatedProfileID(r)
	if currentProfileID != state.ProfileID {
		s.redirectOAuthResult(w, r, state, "invalid_session")
		return nil
	}
	if r.URL.Query().Get("error") != "" {
		s.redirectOAuthResult(w, r, state, "denied")
		return nil
	}
	code := strings.TrimSpace(r.URL.Query().Get("code"))
	if code == "" || len(code) > 4096 || strings.IndexFunc(code, unicode.IsControl) >= 0 {
		s.redirectOAuthResult(w, r, state, "invalid_code")
		return nil
	}
	if s.oauthCipher == nil {
		s.redirectOAuthResult(w, r, state, "unavailable")
		return nil
	}
	verifier, err := s.oauthCipher.Decrypt(state.PKCEVerifierEnc, stateValue)
	if err != nil {
		s.redirectOAuthResult(w, r, state, "invalid_state")
		return nil
	}
	return &oauthCallbackState{store: store, state: state, code: code, verifier: verifier}
}

func (s *Handler) handleGitHubStart(w http.ResponseWriter, r *http.Request) {
	if !s.githubEnabled() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "GitHub sign-in unavailable")
		return
	}
	s.startOAuth(w, r, "github", "GitHub", func(state, _ string, verifier string) string {
		return s.github.AuthorizationURL(state, verifier)
	})
}

func (s *Handler) handleGitHubCallback(w http.ResponseWriter, r *http.Request) {
	callback := s.consumeOAuthCallback(w, r, "github")
	if callback == nil {
		return
	}
	if s.github == nil || !s.github.Enabled() {
		s.redirectOAuthResult(w, r, callback.state, "unavailable")
		return
	}
	identity, err := s.github.Exchange(r.Context(), callback.code, callback.verifier)
	if err != nil {
		slog.WarnContext(r.Context(), "auth: GitHub code exchange failed", "error", err)
		s.redirectOAuthResult(w, r, callback.state, "exchange_failed")
		return
	}
	if !identity.EmailVerified {
		identity.Email = ""
	}
	claims := map[string]any{}
	if identity.Login != "" {
		claims["login"] = identity.Login
	}
	if identity.Picture != "" {
		claims["avatar_url"] = identity.Picture
	}
	s.finishOAuthCallback(w, r, callback, ExternalIdentity{
		Provider: "github", Subject: identity.Subject, Email: identity.Email,
		EmailVerified: identity.EmailVerified, DisplayName: identity.DisplayName,
		Claims: claims,
	})
}

func (s *Handler) finishOAuthCallback(w http.ResponseWriter, r *http.Request, callback *oauthCallbackState, identity ExternalIdentity) {
	state := callback.state
	p, created, err := callback.store.AuthenticateExternalIdentity(s.signupContext(r), identity, oauthLinkProfileID(state))
	if errors.Is(err, identitykit.ErrSignupsPaused) {
		s.redirectOAuthResult(w, r, state, "signups_paused")
		return
	}
	if errors.Is(err, ErrAccountLinkRequired) {
		s.redirectOAuthResult(w, r, state, "account_link_required")
		return
	}
	if errors.Is(err, ErrIdentityConflict) {
		s.redirectOAuthResult(w, r, state, "identity_conflict")
		return
	}
	if err != nil || p == nil {
		slog.ErrorContext(r.Context(), "auth: external identity sign-in failed", "provider", identity.Provider, "error", err)
		s.redirectOAuthResult(w, r, state, "server_error")
		return
	}
	s.announceCreatedAccount(r.Context(), p, created)
	if p.IsSuspended() {
		s.redirectOAuthResult(w, r, state, "account_unavailable")
		return
	}
	s.promotePlatformAdminAfterOAuth(r.Context(), p, identity.Email)
	s.provisionApplyInbox(r.Context(), p)
	if state.Native != nil {
		if err := s.completeNativeOAuth(w, r, state.Native, p, identity.Provider, created); err != nil {
			s.redirectOAuthResult(w, r, state, "session_error")
			return
		}
		s.welcomeCreatedAccount(r.Context(), p, created)
		return
	}
	if err := s.issueSession(r.Context(), p.ID, identity.Provider); err != nil {
		s.redirectOAuthResult(w, r, state, "session_error")
		return
	}
	s.welcomeCreatedAccount(r.Context(), p, created)
	s.redirectAuthSuccess(w, r, state.ReturnOrigin, state.ReturnTo, created)
}

func (s *Handler) currentAuthenticatedProfileID(r *http.Request) string {
	if r == nil || !s.SessionsEnabled() || s.IsImpersonating(r.Context()) {
		return ""
	}
	pid := s.profileIDFromContext(r.Context())
	if pid == "" {
		return ""
	}
	p, epoch, err := s.profileAndEpoch(r.Context(), pid)
	if err != nil || p == nil || erasedAccount(p) || p.IsSuspended() || sessionRevokedWithEpoch(r.Context(), s, epoch) {
		return ""
	}
	return p.ID
}

func (s *Handler) sessionString(ctx context.Context, key string) (value string) {
	if !s.SessionsEnabled() {
		return ""
	}
	defer func() {
		if recover() != nil {
			value = ""
		}
	}()
	return s.sessions.GetString(ctx, key)
}

// sessionToken is the token of the session this request arrived with, or "" for
// a request that carried none, or one the store no longer knows: SCS gives both a
// fresh session whose row only exists once something is written to it.
func (s *Handler) sessionToken(ctx context.Context) (token string) {
	if !s.SessionsEnabled() {
		return ""
	}
	defer func() {
		if recover() != nil {
			token = ""
		}
	}()
	return s.sessions.Token(ctx)
}

// oauthStartBudget is how many session-creating starts one address gets per
// window across the cluster. It is deliberately roomy: the sign-in buttons go
// straight to the start URL, so a new visitor's first click is exactly such a
// start, and every visitor behind one shared address (an office, a campus, or
// the hub while it is the only address pad sees) draws on the same bucket. A
// session row is a few hundred bytes, so the point is to cut a script's rate by
// two orders of magnitude, not to ration people.
const oauthStartBudget = 300

func (s *Handler) ensureOAuthStartLimiter() *keyedLimiter {
	s.limiterMu.Lock()
	defer s.limiterMu.Unlock()
	if s.oauthStartLimit == nil {
		s.oauthStartLimit = newKeyedLimiter(PerReplicaLimit(oauthStartBudget), 15*time.Minute)
	}
	return s.oauthStartLimit
}

// oauthStartAllowed rations the starts that would create a session. A start from
// a browser with no session cookie persists a new 30-day session row to carry the
// flow's binding, exactly as POST /api/auth/guest does, and guest creation is
// limited per address for that reason; without a limit a script that never sends
// a cookie adds a row per request. A start that arrives with a live session reuses
// it and adds none, so a member linking a second provider, or a visitor who
// already holds a guest session, is never counted. Native starts have their own
// limiter and are not charged twice.
func (s *Handler) oauthStartAllowed(w http.ResponseWriter, r *http.Request) bool {
	if s.sessionToken(r.Context()) != "" {
		return true
	}
	if s.ensureOAuthStartLimiter().allow(clientIP(r)) {
		return true
	}
	httputil.WriteErr(w, http.StatusTooManyRequests, "rate limit exceeded")
	return false
}

// redirectAuthResult ends a failed provider round trip. Success goes through
// redirectAuthSuccess, which additionally reports whether an account was born.
func (s *Handler) redirectAuthResult(w http.ResponseWriter, r *http.Request, origin, returnTo, authError string) {
	s.redirectAuth(w, r, origin, returnTo, authError, false)
}

// redirectAuthSuccess sends the visitor back signed in. `created` marks the
// round trip that made them a member for the first time; the SPA turns that
// into a sign-up analytics event, which is the conversion ad campaigns count.
// An existing member signing back in, or linking a second provider, is not one.
// welcomeCreatedAccount sends the welcome mail to an account a provider
// sign-in just CREATED. The password handler has always sent it; OAuth sign-ups
// got nothing, so the one message that names what a new account holds never
// reached them. "created" is the server's own verdict (resolveIdentityTx): a
// member linking a second provider is not new. Best-effort on a background
// goroutine, exactly like the password path.
func (s *Handler) welcomeCreatedAccount(ctx context.Context, p *identitykit.Profile, created bool) {
	if !created || p == nil || strings.TrimSpace(p.Email) == "" {
		return
	}
	email, displayName, profileID := p.Email, p.DisplayName, p.ID
	s.notifyInBackground(ctx, "auth.provider.welcome_email", func(ctx context.Context) {
		s.sendWelcomeEmail(ctx, email, displayName)
	})
	s.notifyInBackground(ctx, "auth.provider.onboarding_drip", func(ctx context.Context) {
		s.startOnboardingDrip(ctx, profileID)
	})
}

func (s *Handler) redirectAuthSuccess(w http.ResponseWriter, r *http.Request, origin, returnTo string, created bool) {
	s.redirectAuth(w, r, origin, returnTo, "", created)
}

func (s *Handler) redirectAuth(w http.ResponseWriter, r *http.Request, origin, returnTo, authError string, created bool) {
	if normalized, ok := allowedReturnOrigin(s.origins, origin); origin != "" && ok {
		origin = normalized
	} else {
		origin, _ = allowedReturnOrigin(s.origins, "")
	}
	if origin == "" {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "auth redirect unavailable")
		return
	}
	if safe, ok := safeReturnTo(returnTo); ok {
		returnTo = safe
	} else {
		returnTo = "/"
	}
	parsed, err := url.Parse(origin + returnTo)
	if err != nil {
		httputil.WriteErr(w, http.StatusInternalServerError, "auth redirect unavailable")
		return
	}
	query, _ := url.ParseQuery(parsed.RawQuery)
	query.Del("auth")
	query.Del("auth_error")
	query.Del("auth_new")
	if authError == "" {
		query.Set("auth", "success")
		if created {
			query.Set("auth_new", "1")
		}
	} else {
		query.Set("auth_error", authError)
	}
	parsed.RawQuery = query.Encode()
	http.Redirect(w, r, parsed.String(), http.StatusSeeOther)
}

func isNetTimeout(err error) bool {
	var ne net.Error
	return errors.As(err, &ne) && ne.Timeout()
}
