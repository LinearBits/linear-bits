package auth

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"golang.org/x/crypto/bcrypt"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/telemetry"
)

const bcryptCost = 12

// Sign-ups per address per hour: a class onboarding together shares one.
const passwordSignupsPerHour = 30

var dummyPasswordHash = []byte("$2y$12$Li9XxZ9cGlhaUgl48bIDvOA7S.bCPN6s/MTTpsIlUyUbgi2JL3eKu")

func (s *Handler) ensurePasswordLoginLimiters() (byIP, byIPAndID, byID *keyedLimiter) {
	s.limiterMu.Lock()
	defer s.limiterMu.Unlock()
	if s.passwordLoginByIP == nil {
		s.passwordLoginByIP = newKeyedLimiter(PerReplicaLimit(60), 15*time.Minute)
	}
	if s.passwordLoginByIPAndID == nil {
		s.passwordLoginByIPAndID = newKeyedLimiter(PerReplicaLimit(10), 15*time.Minute)
	}
	// passwordLoginByID bounds guesses against one account from every address
	// at once. Keyed on the identifier as typed, never on whether it resolved,
	// so a 429 here says nothing about which accounts exist.
	if s.passwordLoginByID == nil {
		s.passwordLoginByID = newKeyedLimiter(PerReplicaLimit(30), 15*time.Minute)
	}
	return s.passwordLoginByIP, s.passwordLoginByIPAndID, s.passwordLoginByID
}

func (s *Handler) handleSignup(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		httputil.WriteErr(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	if !s.signupsOpen(r) {
		writeSignupsPaused(w)
		return
	}
	if !s.SessionsEnabled() {
		s.writeSessionsUnavailable(w)
		return
	}
	if s.refuseIfImpersonating(w, r) {
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 2<<20)
	var body struct {
		Email       string `json:"email"`
		Username    string `json:"username"`
		Password    string `json:"password"`
		DisplayName string `json:"display_name"`
		// AcceptTerms is the checkbox. Required: "by creating an account you
		// agree" with nothing recorded answered nothing when it mattered.
		AcceptTerms bool `json:"accept_terms"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if !body.AcceptTerms {
		httputil.WriteJSON(w, http.StatusBadRequest, struct {
			Error  string `json:"error"`
			Reason string `json:"reason"`
		}{
			Error:  "accept the Terms of Service and Privacy Policy to create an account",
			Reason: "terms_required",
		})
		return
	}
	email := strings.TrimSpace(strings.ToLower(body.Email))
	username := ""
	if strings.TrimSpace(body.Username) != "" {
		var valid bool
		username, valid = NormalizeUsername(body.Username)
		if !valid {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid username")
			return
		}
	}
	password := body.Password
	if !ValidEmail(email) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid email")
		return
	}
	if message := passwordPolicyMessage(password); message != "" {
		httputil.WriteErr(w, http.StatusBadRequest, message)
		return
	}
	if !s.ensurePasswordSignupLimiter().allow(clientIP(r)) {
		httputil.WriteErr(w, http.StatusTooManyRequests, "rate limit exceeded")
		return
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcryptCost)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not hash password")
		return
	}
	// The platform admin address is claimed by boot (BootstrapPlatformAdmin),
	// which promotes whatever row already holds it. Registering it first would
	// be promoted on the next boot that has PLATFORM_ADMIN_PASSWORD set.
	// Checked AFTER bcrypt so timing does not distinguish reserved emails.
	if IsSeededTestEmail(email) || s.isPlatformAdminEmail(email) {
		telemetry.Event(r.Context(), "auth.signup", "outcome", "conflict", "method", "password")
		httputil.WriteErr(w, http.StatusConflict, "could not create account with those details")
		return
	}
	// The name is stored, shown on public pages and put in the welcome mail,
	// and the form accepts as much as the body cap allows: bound it once here.
	displayName := identitykit.NormalizeDisplayName(body.DisplayName)
	sess, err := s.signupProfile(r.Context(), email, username, string(hash), displayName)
	mergedExisting := false
	if errors.Is(err, identitykit.ErrEmailTaken) {
		if adopted, ok := s.adoptExistingPasswordOnEmailConflict(r.Context(), email, password); ok {
			sess = adopted
			err = nil
			mergedExisting = true
		}
	}
	if err != nil {
		// One opaque conflict message for both email and username so signup
		// cannot be used to probe which addresses hold an account.
		if errors.Is(err, identitykit.ErrEmailTaken) || errors.Is(err, identitykit.ErrUsernameTaken) {
			telemetry.Event(r.Context(), "auth.signup", "outcome", "conflict", "method", "password")
			httputil.WriteErr(w, http.StatusConflict, "could not create account with those details")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not create account")
		return
	}
	sess.AccountCreated = !mergedExisting
	if !mergedExisting {
		// Before the session is issued, for the reason on announceCreatedAccount.
		s.publishAccountCreated(r.Context(), sess.ProfileID, "password")
	}
	// Recorded before the session is issued, so an account never exists
	// without its acceptance row. A merged sign-in re-accepts too: the person
	// ticked the box today.
	s.recordTermsAcceptance(r.Context(), sess.ProfileID)
	// Do not promote on password signup — email is self-asserted and unverified.
	s.provisionApplyInbox(r.Context(), &sess.Profile)
	refreshed, err := s.issueSessionWithProfile(r.Context(), sess.ProfileID, erpcontract.SignInPassword, nil)
	if err != nil {
		telemetry.Failure(r.Context(), "auth.signup", err, "method", "password", "stage", "session")
		s.writeSessionsUnavailable(w)
		return
	}
	sess.Profile = *refreshed
	if mergedExisting {
		telemetry.Event(r.Context(), "auth.signup", "outcome", "merged", "method", "password", "profileId", sess.ProfileID)
	} else {
		telemetry.Event(r.Context(), "auth.signup", "outcome", "success", "method", "password", "profileId", sess.ProfileID)
		s.notifyInBackground(r.Context(), "auth.signup.welcome_email", func(ctx context.Context) {
			s.sendWelcomeEmail(ctx, email, displayName)
		})
		s.notifyInBackground(r.Context(), "auth.signup.onboarding_drip", func(ctx context.Context) {
			s.startOnboardingDrip(ctx, sess.ProfileID)
		})
		// Password sign-up is the only path where the address is self-asserted;
		// OAuth and phone already proved it, so only this one has to ask.
		prof := sess.Profile
		s.notifyInBackground(r.Context(), "auth.signup.issue_activation", func(ctx context.Context) {
			_ = s.issueActivation(ctx, &prof) // issueActivation logs every failure path
		})
	}
	httputil.WriteJSON(w, http.StatusOK, sess)
}

// adoptExistingPasswordOnEmailConflict signs a guest into the existing account
// when they "sign up" with that account's email and password, so guest progress
// can merge instead of dying on a 409.
func (s *Handler) adoptExistingPasswordOnEmailConflict(
	ctx context.Context, email, password string,
) (*identitykit.GuestSession, bool) {
	// This is a password check against an existing account, so it spends the
	// same per-account budget as login; otherwise signup is a second guessing
	// endpoint that only the per-address limits slow down.
	_, _, byID := s.ensurePasswordLoginLimiters()
	if !byID.allow(email) {
		return nil, false
	}
	p, hash, err := s.profiles.ProfileByIdentifier(ctx, email)
	if err != nil || p == nil || hash == "" {
		return nil, false
	}
	if bcrypt.CompareHashAndPassword([]byte(hash), []byte(password)) != nil {
		return nil, false
	}
	if p.IsSuspended() {
		return nil, false
	}
	return &identitykit.GuestSession{ProfileID: p.ID, Profile: *p}, true
}

// signupProfile adopts the caller's anonymous profile when they already have a
// guest session, matching resolveIdentityTx for OAuth and phone, so guest
// progress survives signup. Falls back to a fresh profile otherwise.
func (s *Handler) signupProfile(ctx context.Context, email, username, passwordHash, displayName string) (*identitykit.GuestSession, error) {
	pid := s.profileIDFromContext(ctx)
	if pid != "" && !s.IsImpersonating(ctx) && s.sessionStillValid(ctx, pid) {
		p, err := s.profiles.ProfileByID(ctx, pid)
		if err == nil && p != nil && p.IsAnonymous {
			sess, err := s.profiles.UpgradeGuestToPasswordUser(ctx, pid, email, username, passwordHash, displayName)
			if err == nil {
				s.InvalidateAuthCache(pid)
				return sess, nil
			}
			if !errors.Is(err, identitykit.ErrGuestNotUpgradable) {
				return nil, err
			}
		}
	}
	return s.profiles.CreatePasswordUser(ctx, email, username, passwordHash, displayName)
}

func (s *Handler) handleLogin(w http.ResponseWriter, r *http.Request) {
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
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	var body struct {
		Identifier string `json:"identifier"`
		Email      string `json:"email"`
		Password   string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	identifier := strings.TrimSpace(strings.ToLower(body.Identifier))
	if identifier == "" {
		identifier = strings.TrimSpace(strings.ToLower(body.Email))
	}
	identifierValid := ValidEmail(identifier)
	if !identifierValid {
		_, identifierValid = NormalizeUsername(identifier)
	}
	if !identifierValid {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid identifier")
		return
	}
	if len(body.Password) > 72 {
		httputil.WriteErr(w, http.StatusUnauthorized, "invalid credentials")
		return
	}
	ip := clientIP(r)
	byIP, byIPAndID, byID := s.ensurePasswordLoginLimiters()
	if !byIP.allow(ip) || !byIPAndID.allow(ip+"\x00"+identifier) ||
		!byID.allow(identifier) {
		telemetry.Event(r.Context(), "auth.login", "outcome", "failure", "method", "password", "reason", "rate_limited")
		httputil.WriteErr(w, http.StatusTooManyRequests, "rate limit exceeded")
		return
	}
	p, hash, err := s.profiles.ProfileByIdentifier(r.Context(), identifier)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "database error")
		return
	}
	hashForCompare := dummyPasswordHash
	if hash != "" {
		hashForCompare = []byte(hash)
	}
	compareErr := bcrypt.CompareHashAndPassword(hashForCompare, []byte(body.Password))
	if p == nil || hash == "" || compareErr != nil {
		telemetry.Event(r.Context(), "auth.login", "outcome", "failure", "method", "password", "reason", "invalid_credentials")
		httputil.WriteErr(w, http.StatusUnauthorized, "invalid credentials")
		return
	}
	if p.IsSuspended() {
		telemetry.Event(r.Context(), "auth.login", "outcome", "failure", "method", "password", "reason", "account_unavailable")
		httputil.WriteErr(w, http.StatusUnauthorized, "invalid credentials")
		return
	}
	// No platform-admin promotion here — see maybePromotePlatformAdmin. A
	// password hash proves only that the caller set it at signup.
	sess := identitykit.GuestSession{
		ProfileID: p.ID,
		Profile:   *p,
	}
	s.provisionApplyInbox(r.Context(), &sess.Profile)
	refreshed, err := s.issueSessionWithProfile(r.Context(), p.ID, erpcontract.SignInPassword, nil)
	if err != nil {
		telemetry.Failure(r.Context(), "auth.login", err, "method", "password", "stage", "session")
		s.writeSessionsUnavailable(w)
		return
	}
	sess.Profile = *refreshed
	telemetry.Event(r.Context(), "auth.login", "outcome", "success", "method", "password", "profileId", p.ID)
	httputil.WriteJSON(w, http.StatusOK, sess)
}

// passwordPolicyMessage reports why a password is rejected. Length is counted
// in characters; bcrypt still refuses a secret longer than 72 bytes.
func passwordPolicyMessage(password string) string {
	if utf8.RuneCountInString(password) < 8 {
		return "password must be at least 8 characters"
	}
	if len(password) > 72 {
		return "password must be at most 72 bytes"
	}
	return ""
}
