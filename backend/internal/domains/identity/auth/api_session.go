package auth

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/telemetry"
	"github.com/alexedwards/scs/v2"
	_ "github.com/jackc/pgx/v5/stdlib"
)

const sessionProfileKey = "profile_id"

// SessionCookieName is the SCS session cookie, aliased from platform/identitykit.
const SessionCookieName = identitykit.SessionCookieName

// sessionEpochKey stores the profile's session_epoch as of login. A session is
// honored only while its stored epoch is >= the profile's current epoch; an
// admin force-logout bumps the epoch, invalidating every prior session.
const sessionEpochKey = "session_epoch"

// sessionSignedInAtKey is when this session was issued by a sign-in (unix
// seconds): a password, an OAuth round trip, a phone code or a wallet
// signature. Account closure reads it to re-confirm that the owner is present.
// A guest session carries it too, but a guest cannot close an account; sessions
// issued before this key existed carry none and read as stale, which only asks
// the person to sign in again.
const sessionSignedInAtKey = "signed_in_at"

// sessionSignInMethodKey is how this session was signed in: one of
// erpcontract's SignIn names, or signInGuest. Sessions issued before this key existed carry none.
const sessionSignInMethodKey = "sign_in_method"

const signInGuest = "guest"

func (s *Handler) handleGuest(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		httputil.WriteErr(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	if !s.SessionsEnabled() {
		s.writeSessionsUnavailable(w)
		return
	}
	if s.refuseIfImpersonating(w, r) {
		return
	}
	if pid := s.profileIDFromContext(r.Context()); pid != "" {
		p, epoch, err := s.profileAndEpoch(r.Context(), pid)
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "database error")
			return
		}
		if p != nil && !erasedAccount(p) {
			if p.IsSuspended() {
				httputil.WriteErr(w, http.StatusForbidden, "account suspended")
				return
			}
			// Another tab may have signed in since this client last read /api/auth/me.
			// Keep the valid session cookie this request carried.
			if !s.sessionRevokedWithEpoch(r.Context(), epoch) {
				httputil.WriteJSON(w, http.StatusOK, identitykit.GuestSession{ProfileID: p.ID, Profile: *p})
				return
			}
		}
	}
	sess, err := s.profiles.CreateGuest(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not create guest profile")
		return
	}
	if err := s.issueSession(r.Context(), sess.ProfileID, signInGuest); err != nil {
		telemetry.Failure(r.Context(), "auth.guest", err, "stage", "session")
		s.writeSessionsUnavailable(w)
		return
	}
	telemetry.Event(r.Context(), "auth.guest", "outcome", "success", "profileId", sess.ProfileID)
	httputil.WriteJSON(w, http.StatusOK, sess)
}

func (s *Handler) handleLogout(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		httputil.WriteErr(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	if s.sessions != nil {
		if err := s.sessions.Destroy(r.Context()); err != nil {
			telemetry.Failure(r.Context(), "auth.logout", err, "stage", "session")
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not sign out")
			return
		}
	}
	telemetry.Event(r.Context(), "auth.logout", "outcome", "success")
	w.WriteHeader(http.StatusNoContent)
}

// DestroyCurrentSession ends the session carried by ctx. Self-serve account
// closure uses it so the caller is not left holding a cookie for an account
// that no longer exists; bumping the session epoch alone leaves the row behind.
func (s *Handler) DestroyCurrentSession(ctx context.Context) error {
	if s == nil || s.sessions == nil {
		return nil
	}
	return s.sessions.Destroy(ctx)
}

func (s *Handler) handleMe(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		httputil.WriteErr(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	pid := s.profileIDFromContext(r.Context())
	if pid == "" {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	p, epoch, err := s.profileAndEpoch(r.Context(), pid)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "database error")
		return
	}
	if p == nil || erasedAccount(p) {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if p.IsSuspended() {
		httputil.WriteErr(w, http.StatusForbidden, "account suspended")
		return
	}
	// profileAndEpoch already hydrates admin grants before the cache write.
	// A force-logged-out session reads as "not logged in" here too, so the client
	// stops treating the user as authenticated.
	if s.sessionRevokedWithEpoch(r.Context(), epoch) {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if !s.IsImpersonating(r.Context()) {
		s.provisionApplyInbox(r.Context(), p)
		p = s.withCompanySeat(r.Context(), p)
	}
	// Surface impersonation so the app can show a "viewing as" banner and an exit.
	if impID := s.sessionString(r.Context(), impersonatorKey); impID != "" {
		imp, code, msg := s.validateImpersonator(r.Context(), impID)
		if code != 0 {
			if code == http.StatusInternalServerError {
				httputil.WriteErr(w, http.StatusInternalServerError, msg)
				return
			}
			if msg == "account suspended" {
				httputil.WriteErr(w, http.StatusForbidden, msg)
				return
			}
			w.WriteHeader(http.StatusNoContent)
			return
		}
		resp := struct {
			*identitykit.Profile
			Impersonating     bool   `json:"impersonating"`
			ImpersonatorEmail string `json:"impersonator_email,omitempty"`
		}{Profile: p, Impersonating: true}
		if imp != nil {
			resp.ImpersonatorEmail = imp.Email
		}
		httputil.WriteJSON(w, http.StatusOK, resp)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, p)
}

// ProfileFromRequest implements Authenticator.
func (s *Handler) ProfileFromRequest(ctx context.Context, r *http.Request) (*identitykit.Profile, int, string) {
	pid := s.profileIDFromContext(ctx)
	if pid == "" {
		return nil, http.StatusUnauthorized, "missing session"
	}
	p, epoch, err := s.profileAndEpoch(ctx, pid)
	if err != nil {
		if errors.Is(ctx.Err(), context.Canceled) && errors.Is(err, context.Canceled) {
			return nil, http.StatusRequestTimeout, "request canceled"
		}
		// Callers surface this as a bare httputil.WriteErr 500 and nothing
		// else logs err, so a profile/session-epoch lookup outage would reach
		// Sentry only as the observability middleware's content-free
		// "Internal Server Error: <route>" event — true for every
		// authenticated route at once.
		slog.Error("auth: profile lookup failed", "error", err, "profile", pid)
		return nil, http.StatusInternalServerError, "database error"
	}
	if p == nil || erasedAccount(p) {
		return nil, http.StatusUnauthorized, "invalid session"
	}
	if p.IsSuspended() {
		return nil, http.StatusForbidden, "account suspended"
	}
	// The activation gate, when the deployment turns it on. Placed here rather
	// than per-route so a new product endpoint cannot forget it; the auth
	// routes that let someone recover are deliberately not on this path.
	if s.ActivationBlocked(ctx, p) {
		return nil, http.StatusForbidden, "account not activated"
	}
	// Force-logout check: reject sessions issued before the current epoch.
	if s.sessionRevokedWithEpoch(ctx, epoch) {
		return nil, http.StatusUnauthorized, "session revoked"
	}
	// Impersonated sessions may read the target's data but never mutate it,
	// and must not read secret-bearing GET surfaces (billing, export, integrations, reveal).
	if impID := s.sessionString(ctx, impersonatorKey); impID != "" {
		if _, code, msg := s.validateImpersonator(ctx, impID); code != 0 {
			return nil, code, msg
		}
		if r != nil {
			// A WebSocket upgrade is a GET, but the socket it opens is a write
			// channel: /ws would seat the admin as the target, host seat and kick
			// included, in that person's live interview and game rooms.
			if !isReadMethod(r.Method) || strings.EqualFold(r.Header.Get("Upgrade"), "websocket") {
				return nil, http.StatusForbidden, "read-only while impersonating"
			}
			if impersonationSecretsPath(r.URL.Path) {
				return nil, http.StatusForbidden, "hidden while impersonating"
			}
		}
	}
	return p, 0, ""
}

// erasedAccount reports the row both erasure paths leave behind: anonymised in
// place, suspended, every session revoked. An operator can never suspend an
// anonymous profile, so the pair means erasure. A browser still holding such a
// session (any device but the one that closed the account) is signed out, not
// suspended: "account suspended" from /me and /guest left it unable to become a
// guest again until the cookie was cleared by hand.
func erasedAccount(p *identitykit.Profile) bool {
	return p != nil && p.IsAnonymous && p.IsSuspended()
}

// profileAndEpoch loads the profile + session epoch + account flags (one query
// when the store supports it), memoized briefly so chatty Learn sync handlers
// do not pay Postgres round-trips per request.
func (s *Handler) profileAndEpoch(ctx context.Context, pid string) (*identitykit.Profile, int, error) {
	if ent, ok := s.authCache.get(pid); ok {
		return ent.profile, ent.epoch, nil
	}
	return s.loadFreshProfileAndEpoch(ctx, pid)
}

func (s *Handler) loadFreshProfileAndEpoch(ctx context.Context, pid string) (*identitykit.Profile, int, error) {
	for range 2 {
		load := s.authCache.beginLoad(pid)
		p, epoch, err := s.readProfileAndEpoch(ctx, pid)
		current := err == nil && s.authCache.put(pid, p, epoch, load)
		s.authCache.endLoad(pid, load)
		if err != nil || current {
			return p, epoch, err
		}
	}
	return nil, 0, errors.New("auth profile repeatedly invalidated during load")
}

func (s *Handler) readProfileAndEpoch(ctx context.Context, pid string) (*identitykit.Profile, int, error) {
	if loader, ok := s.profiles.(authFieldsLoader); ok {
		p, fields, err := loader.ProfileWithAuthFields(ctx, pid)
		if err != nil {
			return nil, 0, err
		}
		if p == nil {
			return nil, 0, nil
		}
		applyAuthFields(p, fields)
		return p, fields.SessionEpoch, nil
	}
	p, err := s.profiles.ProfileByID(ctx, pid)
	if err != nil {
		return nil, 0, err
	}
	if p == nil {
		return nil, 0, nil
	}
	// Hydrated before the cache write so a cache hit and a cache miss answer
	// the same access question. Doing it after would let the first request of
	// each cache window see grants and the rest see none.
	epoch, err := s.epochAndAccountFlags(ctx, p)
	if err != nil {
		return nil, 0, err
	}
	return p, epoch, nil
}

// InvalidateAuthCache drops a cached profile/epoch (e.g. after force-logout).
func (s *Handler) InvalidateAuthCache(pid string) {
	if s != nil {
		s.authCache.invalidate(pid)
	}
}

// sessionStillValid reports whether the current session is at or after the
// profile's current epoch (no force-logout, password change or suspension since
// it was issued). A lookup error counts as invalid so callers fail closed.
func (s *Handler) sessionStillValid(ctx context.Context, pid string) bool {
	current, err := s.profiles.SessionEpoch(ctx, pid)
	if err != nil {
		return false
	}
	return !s.sessionRevokedWithEpoch(ctx, current)
}

func (s *Handler) sessionRevokedWithEpoch(ctx context.Context, current int) bool {
	if s == nil || s.sessions == nil {
		return true
	}
	return s.sessions.GetInt(ctx, sessionEpochKey) < current
}

// isReadMethod reports whether an HTTP method is side-effect-free.
func isReadMethod(method string) bool {
	switch method {
	case http.MethodGet, http.MethodHead, http.MethodOptions:
		return true
	default:
		return false
	}
}

// SessionMiddleware loads SCS sessions from the session cookie.
func (s *Handler) SessionMiddleware(next http.Handler) http.Handler {
	if s == nil || s.sessions == nil {
		return next
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		token := ""
		if c, err := r.Cookie(s.sessions.Cookie.Name); err == nil {
			token = c.Value
		}

		ctx, err := s.sessions.Load(r.Context(), token)
		if err != nil {
			// Log the cause. This 500 is written before any handler runs, so
			// without it the only trace of a session-store outage is the
			// observability middleware's content-free 5xx event.
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "session error")
			return
		}

		sr := r.WithContext(ctx)
		sw := &sessionResponseWriter{ResponseWriter: w, request: sr, sessions: s.sessions}
		next.ServeHTTP(sw, sr)
		if !sw.written {
			if err := sw.commit(); err != nil {
				sw.writeCommitError(err)
			}
		}
	})
}

// SessionContextMiddleware loads the session into the request context without
// wrapping the ResponseWriter. Use this for WebSocket upgrades (and similar
// hijacking handlers) where a wrapped writer would break http.Hijacker, but
// ProfileFromRequest still needs SCS session data present to avoid panicking.
func (s *Handler) SessionContextMiddleware(next http.Handler) http.Handler {
	if s == nil || s.sessions == nil {
		return next
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		token := ""
		if c, err := r.Cookie(s.sessions.Cookie.Name); err == nil {
			token = c.Value
		}
		ctx, err := s.sessions.Load(r.Context(), token)
		if err != nil {
			// Log the cause. This 500 is written before any handler runs, so
			// without it the only trace of a session-store outage is the
			// observability middleware's content-free 5xx event.
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "session error")
			return
		}
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func crossSiteCookiesEnabled() bool {
	// SameSite=None + Partitioned only when COOKIE_CROSS_SITE is set behind an
	// origin allowlist. ALLOWED_ORIGINS alone means Lax+Secure so SPAs on
	// *.linearbits.com sharing the same-origin linearbits.com API get true SSO (no CHIPS).
	origins := config.LoadOrigins()
	if origins.AllowedOrigins == "" && origins.CookieCrossSite {
		slog.Warn("auth: COOKIE_CROSS_SITE ignored — set ALLOWED_ORIGINS to enable cross-site cookies safely")
	}
	return origins.AllowedOrigins != "" && origins.CookieCrossSite
}

// isDevHost reports whether a host only ever resolves inside a developer's
// machine or LAN. Phone testing against a private IP is still plain HTTP, so
// those origins must not push the session cookie into Secure-only mode.
func isDevHost(host string) bool {
	lower := strings.ToLower(host)
	if lower == "localhost" || strings.HasSuffix(lower, ".localhost") || strings.HasSuffix(lower, ".local") {
		return true
	}
	ip := net.ParseIP(host)
	return ip != nil && (ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast())
}

// localHTTPOriginsOnly parses the allowlist directly rather than going through
// parseWebOriginOrURL, which is the stricter OAuth redirect validator and only
// admits loopback for plain HTTP.
func localHTTPOriginsOnly(raw string) bool {
	found := false
	for _, candidate := range strings.Split(raw, ",") {
		candidate = strings.TrimSpace(candidate)
		if candidate == "" {
			continue
		}
		parsed, err := url.Parse(candidate)
		if err != nil || parsed.Scheme != "http" || parsed.Host == "" || parsed.User != nil {
			return false
		}
		if !isDevHost(parsed.Hostname()) {
			return false
		}
		found = true
	}
	return found
}

func sessionCookieSecure() bool {
	if config.IsProduction() {
		return true
	}
	origins := config.LoadOrigins()
	if origins.AllowedOrigins != "" {
		return !localHTTPOriginsOnly(origins.AllowedOrigins)
	}
	for _, public := range []string{origins.APIPublicURL, origins.AppURL} {
		if origin, ok := parseWebOriginOrURL(public, false); ok && strings.HasPrefix(origin, "https://") {
			return true
		}
	}
	return false
}

func newSessionManager(databaseURL string) (*scs.SessionManager, *sql.DB, error) {
	db, err := sql.Open("pgx", databaseURL)
	if err != nil {
		return nil, nil, err
	}
	// Coordinated with database.SessionPoolMaxOpen / pgx pool MaxConns so the
	// two pools do not starve each other under Learn + Job traffic.
	db.SetMaxOpenConns(database.SessionPoolMaxOpen)
	db.SetMaxIdleConns(database.SessionPoolMaxIdle)
	db.SetConnMaxLifetime(time.Hour)
	db.SetConnMaxIdleTime(15 * time.Minute)

	sm := scs.New()
	sm.Store = newCtxSessionStore(db)
	sm.Lifetime = 30 * 24 * time.Hour
	sm.IdleTimeout = 0
	sm.Cookie.Name = SessionCookieName
	sm.Cookie.HttpOnly = true
	if crossSiteCookiesEnabled() {
		sm.Cookie.SameSite = http.SameSiteNoneMode
		sm.Cookie.Secure = true
		// CHIPS: without Partitioned, Chrome/Safari drop the cookie on
		// cross-site XHR (SPA on *.linearbits.com → API on *.up.railway.app).
		// Prefer the same-origin linearbits.com API + same-site cookies instead of this mode.
		sm.Cookie.Partitioned = true
	} else {
		sm.Cookie.SameSite = http.SameSiteLaxMode
		sm.Cookie.Secure = sessionCookieSecure()
	}
	return sm, db, nil
}

type sessionResponseWriter struct {
	http.ResponseWriter
	request  *http.Request
	sessions *scs.SessionManager
	written  bool
	failed   bool
}

// Unwrap exposes the underlying writer so http.ResponseController / websocket
// Accept can reach Hijacker through middleware wrapping.
func (sw *sessionResponseWriter) Unwrap() http.ResponseWriter {
	return sw.ResponseWriter
}

func (sw *sessionResponseWriter) Write(b []byte) (int, error) {
	if sw.failed {
		return len(b), nil
	}
	if !sw.written {
		if err := sw.commit(); err != nil {
			sw.writeCommitError(err)
			return len(b), nil
		}
		sw.written = true
	}
	return sw.ResponseWriter.Write(b)
}

func (sw *sessionResponseWriter) WriteHeader(code int) {
	if sw.failed {
		return
	}
	if !sw.written {
		if err := sw.commit(); err != nil {
			sw.writeCommitError(err)
			return
		}
		sw.written = true
	}
	sw.ResponseWriter.WriteHeader(code)
}

func (sw *sessionResponseWriter) commit() error {
	ctx := sw.request.Context()
	switch sw.sessions.Status(ctx) {
	case scs.Modified:
		token, expiry, err := sw.sessions.Commit(ctx)
		if err != nil {
			return err
		}
		sw.sessions.WriteSessionCookie(ctx, sw.ResponseWriter, token, expiry)
	case scs.Destroyed:
		sw.sessions.WriteSessionCookie(ctx, sw.ResponseWriter, "", time.Time{})
	}
	return nil
}

func (sw *sessionResponseWriter) writeCommitError(err error) {
	if httputil.IsRequestCanceled(sw.request, err) {
		sw.written = true
		sw.failed = true
		return
	}
	slog.Error("auth: session commit failed", "error", err)
	sw.written = true
	sw.failed = true
	httputil.WriteErr(sw.ResponseWriter, http.StatusInternalServerError, "session error")
}

func (s *Handler) issueSession(ctx context.Context, profileID, method string) error {
	_, err := s.issueSessionWithProfile(ctx, profileID, method, nil)
	return err
}

func (s *Handler) issueSessionWithProfile(ctx context.Context, profileID, method string, expectedEpoch *int) (*identitykit.Profile, error) {
	if s == nil || s.sessions == nil {
		return nil, fmt.Errorf("sessions unavailable")
	}
	var (
		p     *identitykit.Profile
		epoch int
		err   error
	)
	if _, ok := s.profiles.(authFieldsLoader); ok {
		p, epoch, err = s.loadFreshProfileAndEpoch(ctx, profileID)
		if err != nil {
			return nil, err
		}
		if p == nil {
			return nil, errors.New("profile not found")
		}
		if p.IsSuspended() {
			return nil, errAccountSuspended
		}
	} else {
		load := s.authCache.beginLoad(profileID)
		defer s.authCache.endLoad(profileID, load)
		p, err = s.profiles.ProfileByID(ctx, profileID)
		if err != nil {
			return nil, err
		}
		if p == nil {
			return nil, errors.New("profile not found")
		}
		if p.IsSuspended() {
			return nil, errAccountSuspended
		}
		epoch, err = s.profiles.SessionEpoch(ctx, profileID)
		if err != nil {
			return nil, err
		}
		s.hydrateAccountFlags(ctx, p)
		if !s.authCache.put(profileID, p, epoch, load) {
			return nil, errSessionRevoked
		}
	}
	if expectedEpoch != nil && epoch != *expectedEpoch {
		return nil, errSessionRevoked
	}
	if err := s.sessions.RenewToken(ctx); err != nil {
		return nil, err
	}
	if err := s.sessions.Clear(ctx); err != nil {
		return nil, err
	}
	s.sessions.Put(ctx, sessionProfileKey, profileID)
	s.sessions.Put(ctx, sessionEpochKey, epoch)
	s.sessions.Put(ctx, sessionSignedInAtKey, time.Now().Unix())
	if method != "" {
		s.sessions.Put(ctx, sessionSignInMethodKey, method)
	}
	telemetry.Event(ctx, "auth.session.issued", "outcome", "success", "profileId", profileID)
	return s.withCompanySeat(ctx, p), nil
}

// SessionSignedInAt reports when the current session was issued by a sign-in.
// An impersonated session reports nothing: the admin's sign-in is not the
// member's.
func (s *Handler) SessionSignedInAt(ctx context.Context) (at time.Time, ok bool) {
	if s == nil || s.sessions == nil || s.IsImpersonating(ctx) {
		return time.Time{}, false
	}
	defer func() {
		if recover() != nil {
			at, ok = time.Time{}, false
		}
	}()
	unix := s.sessions.GetInt64(ctx, sessionSignedInAtKey)
	if unix <= 0 {
		return time.Time{}, false
	}
	return time.Unix(unix, 0), true
}

// SessionSignInMethod reports how the current session was signed in, or "" when
// it is unknown: a session issued before the method was kept, or an
// impersonated one.
func (s *Handler) SessionSignInMethod(ctx context.Context) string {
	if s == nil || s.sessions == nil || s.IsImpersonating(ctx) {
		return ""
	}
	return s.sessionString(ctx, sessionSignInMethodKey)
}

// SignInMethods lists the ways this server lets somebody sign in.
func (s *Handler) SignInMethods() []string {
	if s == nil || !s.SessionsEnabled() {
		return nil
	}
	methods := []string{erpcontract.SignInPassword}
	for _, offered := range []struct {
		method string
		on     bool
	}{
		{erpcontract.SignInGoogle, s.googleEnabled()},
		{erpcontract.SignInGitHub, s.githubEnabled()},
		{erpcontract.SignInPhone, s.phoneEnabled()},
		{erpcontract.SignInWallet, s.walletEnabled()},
	} {
		if offered.on {
			methods = append(methods, offered.method)
		}
	}
	return methods
}

func (s *Handler) profileIDFromContext(ctx context.Context) (pid string) {
	if s == nil || s.sessions == nil {
		return ""
	}
	// SCS panics when GetString is called without Load/LoadAndSave having put
	// session data in ctx (e.g. a handler registered outside SessionMiddleware).
	defer func() {
		if recover() != nil {
			pid = ""
		}
	}()
	return s.sessions.GetString(ctx, sessionProfileKey)
}
