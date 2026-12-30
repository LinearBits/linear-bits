package auth

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/alexedwards/scs/v2"
	"github.com/coreos/go-oidc/v3/oidc"
	"golang.org/x/crypto/bcrypt"
	"golang.org/x/oauth2"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type fakeOTPProvider struct {
	providerID string
	approved   bool
	starts     int
	startErr   error
}

func (p *fakeOTPProvider) Enabled() bool { return true }
func (p *fakeOTPProvider) Start(context.Context, string, string) (string, error) {
	p.starts++
	if p.startErr != nil {
		return "", p.startErr
	}
	return p.providerID, nil
}
func (p *fakeOTPProvider) Check(context.Context, string, string) (bool, error) {
	return p.approved, nil
}

type providerTestStore struct {
	*mockAuthStore
	reserved *OTPChallenge
	// reserveErrs, when set, answer ReserveOTPChallenge in order before it
	// starts returning reserved.
	reserveErrs []error
}

func newProviderTestStore() *providerTestStore {
	return &providerTestStore{mockAuthStore: newMockAuthStore()}
}

func (s *providerTestStore) SaveOAuthState(context.Context, []byte, OAuthState) error {
	return nil
}
func (s *providerTestStore) ConsumeOAuthState(context.Context, []byte, string) (OAuthState, bool, error) {
	return OAuthState{}, false, nil
}
func (s *providerTestStore) AuthenticateExternalIdentity(context.Context, ExternalIdentity, string) (*identitykit.Profile, bool, error) {
	return nil, false, nil
}
func (s *providerTestStore) ReserveOTPChallenge(_ context.Context, _, _, _ string, _ []byte, _ time.Time) (*OTPChallenge, error) {
	if len(s.reserveErrs) > 0 {
		err := s.reserveErrs[0]
		s.reserveErrs = s.reserveErrs[1:]
		return nil, err
	}
	return s.reserved, nil
}
func (s *providerTestStore) ActivateOTPChallenge(context.Context, string, string) error {
	return nil
}
func (s *providerTestStore) CancelOTPChallenge(context.Context, string) error { return nil }
func (s *providerTestStore) BeginOTPVerification(context.Context, string, string, []byte, int) (*OTPChallenge, error) {
	return s.reserved, nil
}
func (s *providerTestStore) CompleteOTPAuthentication(context.Context, string, string) (*identitykit.Profile, bool, error) {
	return &identitykit.Profile{ID: "profile-1"}, false, nil
}
func (s *providerTestStore) ReserveSIWEChallenge(context.Context, string, []byte, []byte, string, time.Time) error {
	return nil
}
func (s *providerTestStore) ConsumeSIWEChallenge(context.Context, []byte, []byte) (string, string, bool, error) {
	return "", "", false, nil
}

func TestTwilioVerifyAcceptsRealisticUnknownFields(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if strings.HasSuffix(r.URL.Path, "/VerificationCheck") {
			_, _ = w.Write([]byte(`{"sid":"VE123","status":"approved","valid":true,"account_sid":"AC123","service_sid":"VA123","to":"+15125550100","channel":"sms"}`))
			return
		}
		_, _ = w.Write([]byte(`{"sid":"VE123","status":"pending","account_sid":"AC123","service_sid":"VA123","to":"+15125550100","channel":"sms","url":"https://example.test"}`))
	}))
	defer server.Close()

	provider := &twilioVerifyProvider{
		accountSID: "AC123", authToken: "token", serviceSID: "VA123",
		baseURL: server.URL, client: server.Client(),
	}
	providerID, err := provider.Start(context.Background(), "+15125550100", "sms")
	if err != nil || providerID != "VE123" {
		t.Fatalf("Start() = %q, %v", providerID, err)
	}
	approved, err := provider.Check(context.Background(), providerID, "123456")
	if err != nil || !approved {
		t.Fatalf("Check() = %v, %v", approved, err)
	}
}

func TestPartialProviderConfigurationStaysDisabled(t *testing.T) {
	t.Setenv("GOOGLE_CLIENT_ID", "configured-client")
	t.Setenv("GOOGLE_CLIENT_SECRET", "")
	t.Setenv("GOOGLE_AUTH_REDIRECT_URL", "")
	t.Setenv("API_PUBLIC_URL", "")
	google, cipher := newGoogleProviderFromEnv()
	if google != nil || cipher != nil {
		t.Fatal("partial Google configuration enabled the provider")
	}

	t.Setenv("GITHUB_CLIENT_ID", "configured-client")
	t.Setenv("GITHUB_CLIENT_SECRET", "")
	t.Setenv("GITHUB_AUTH_REDIRECT_URL", "")
	if github := newGitHubProviderFromEnv(); github != nil {
		t.Fatal("partial GitHub configuration enabled the provider")
	}

	t.Setenv("TWILIO_ACCOUNT_SID", "AC123")
	t.Setenv("TWILIO_AUTH_TOKEN", "")
	t.Setenv("TWILIO_VERIFY_SERVICE_SID", "VA123")
	if provider := newTwilioVerifyProviderFromEnv(); provider != nil {
		t.Fatal("partial Twilio Verify configuration enabled the provider")
	}
}

func TestTwilioVerifyCheckNotFoundIsInvalidCode(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		http.Error(w, "not found", http.StatusNotFound)
	}))
	defer server.Close()
	provider := &twilioVerifyProvider{
		accountSID: "AC123", authToken: "token", serviceSID: "VA123",
		baseURL: server.URL, client: server.Client(),
	}
	approved, err := provider.Check(context.Background(), "VE123", "123456")
	if err != nil || approved {
		t.Fatalf("Check() = %v, %v", approved, err)
	}
}

func TestTwilioVerifyStartRejectsUnexpectedStatus(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"sid":"VE123","status":"canceled"}`))
	}))
	defer server.Close()
	provider := &twilioVerifyProvider{
		accountSID: "AC123", authToken: "token", serviceSID: "VA123",
		baseURL: server.URL, client: server.Client(),
	}
	if providerID, err := provider.Start(context.Background(), "+15125550100", "sms"); err == nil || providerID != "" {
		t.Fatalf("Start() = %q, %v", providerID, err)
	}
}

func TestOTPStartResponseIncludesExpiryContract(t *testing.T) {
	otpStartByIP = newKeyedLimiter(10, time.Hour)
	otpStartGlobal = newRollingHourCap(10)
	store := newProviderTestStore()
	store.reserved = &OTPChallenge{
		ID: "11111111-1111-4111-8111-111111111111", PhoneE164: "+15125550100",
		Channel: "sms", ExpiresAt: time.Now().UTC().Add(otpChallengeTTL),
	}
	manager := scs.New()
	manager.Cookie.Name = "linear_pad_session"
	handler := &Handler{
		profiles: store, sessions: manager, otp: &fakeOTPProvider{providerID: "VE123"},
	}
	mux := http.NewServeMux()
	handler.Register(mux)
	request := httptest.NewRequest(http.MethodPost, "/api/auth/otp/start", strings.NewReader(`{"phone":"+1 (512) 555-0100","channel":"sms"}`))
	request.RemoteAddr = "192.0.2.10:1234"
	response := httptest.NewRecorder()
	handler.SessionMiddleware(mux).ServeHTTP(response, request)
	if response.Code != http.StatusAccepted {
		t.Fatalf("status = %d, body = %s", response.Code, response.Body.String())
	}
	var body map[string]any
	if err := json.NewDecoder(response.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	if body["expires_in"] != float64(600) || body["expires_at"] == nil {
		t.Fatalf("expiry contract = %#v", body)
	}
	if !strings.Contains(response.Header().Get("Set-Cookie"), "linear_pad_session=") {
		t.Fatalf("missing flow-binding cookie: %q", response.Header().Get("Set-Cookie"))
	}
}

func TestOTPStartGlobalCapCountsOnlyPaidSends(t *testing.T) {
	otpStartByIP = newKeyedLimiter(10, time.Hour)
	otpStartGlobal = newRollingHourCap(1)
	t.Cleanup(func() { otpStartGlobal = newRollingHourCap(PerReplicaLimit(otpStartHourlyMax())) })
	store := newProviderTestStore()
	store.reserved = &OTPChallenge{
		ID: "11111111-1111-4111-8111-111111111111", PhoneE164: "+15125550100",
		Channel: "sms", ExpiresAt: time.Now().UTC().Add(otpChallengeTTL),
	}
	// Two requests the per-phone/per-session limits refuse, then three that pass them.
	store.reserveErrs = []error{ErrOTPStartRateLimited, ErrOTPStartRateLimited}
	otp := &fakeOTPProvider{providerID: "VE123", startErr: errors.New("twilio down")}
	handler := &Handler{profiles: store, sessions: scs.New(), otp: otp}
	mux := http.NewServeMux()
	handler.Register(mux)
	start := func(i int) int {
		request := httptest.NewRequest(http.MethodPost, "/api/auth/otp/start",
			strings.NewReader(`{"phone":"+15125550100","channel":"sms"}`))
		// A different address each time: the per-IP bucket never trips.
		request.RemoteAddr = fmt.Sprintf("192.0.2.%d:1234", 10+i)
		response := httptest.NewRecorder()
		handler.SessionMiddleware(mux).ServeHTTP(response, request)
		return response.Code
	}
	statuses := []int{start(0), start(1), start(2)}
	otp.startErr = nil
	statuses = append(statuses, start(3), start(4))
	// Refused at the database: no send, no budget spent. A failed send is
	// refunded. The one paid send then exhausts the cap.
	want := []int{http.StatusTooManyRequests, http.StatusTooManyRequests,
		http.StatusServiceUnavailable, http.StatusAccepted, http.StatusTooManyRequests}
	if !slices.Equal(statuses, want) {
		t.Fatalf("statuses = %v, want %v", statuses, want)
	}
	if otp.starts != 2 {
		t.Fatalf("Twilio starts = %d, want 2 (one failed, one paid)", otp.starts)
	}
}

func TestRollingHourCapIsAHardCeiling(t *testing.T) {
	now := time.Date(2026, 11, 2, 12, 0, 0, 0, time.UTC)
	c := newRollingHourCap(2)
	c.now = func() time.Time { return now }
	take := func() (bool, bool) { return c.take() }
	if ok, _ := take(); !ok {
		t.Fatal("first take refused")
	}
	now = now.Add(59 * time.Minute)
	if ok, _ := take(); !ok {
		t.Fatal("second take refused")
	}
	if ok, first := take(); ok || !first {
		t.Fatalf("third take = %v, first refusal = %v; want refused, first", ok, first)
	}
	if ok, first := take(); ok || first {
		t.Fatalf("fourth take = %v, first refusal = %v; want refused, not first", ok, first)
	}
	now = now.Add(time.Minute) // the first admission is now an hour old
	if ok, _ := take(); !ok {
		t.Fatal("take after the oldest admission expired was refused")
	}
	c.refund()
	if ok, _ := take(); !ok {
		t.Fatal("take after a refund was refused")
	}
}

func TestOTPStartHourlyMaxReadsOverride(t *testing.T) {
	t.Setenv("OTP_START_HOURLY_MAX", "7")
	if got := otpStartHourlyMax(); got != 7 {
		t.Fatalf("otpStartHourlyMax() = %d", got)
	}
	t.Setenv("OTP_START_HOURLY_MAX", "nonsense")
	if got := otpStartHourlyMax(); got != defaultOTPStartHourlyMax {
		t.Fatalf("otpStartHourlyMax() = %d", got)
	}
}

func TestProvidersDisablePasswordWithoutSessions(t *testing.T) {
	handler := &Handler{profiles: newProviderTestStore()}
	request := httptest.NewRequest(http.MethodGet, "/api/auth/providers", nil)
	response := httptest.NewRecorder()

	handler.handleProviders(response, request)

	if response.Code != http.StatusOK {
		t.Fatalf("status = %d, body = %s", response.Code, response.Body.String())
	}
	var body struct {
		Password struct {
			Enabled     bool     `json:"enabled"`
			Identifiers []string `json:"identifiers"`
		} `json:"password"`
	}
	if err := json.NewDecoder(response.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	if body.Password.Enabled || len(body.Password.Identifiers) != 0 {
		t.Fatalf("password capability = %#v", body.Password)
	}
}

func TestIssueSessionRotatesAndClearsPreAuthState(t *testing.T) {
	store := newMockAuthStore()
	store.byID["profile-1"] = &identitykit.Profile{ID: "profile-1", AccountStatus: "active"}
	store.byID["profile-2"] = &identitykit.Profile{ID: "profile-2", AccountStatus: "active"}
	manager := scs.New()
	handler := &Handler{profiles: store, sessions: manager}

	ctx, err := manager.Load(context.Background(), "")
	if err != nil {
		t.Fatal(err)
	}
	manager.Put(ctx, "untrusted", "value")
	if err := handler.issueSession(ctx, "profile-1", "password"); err != nil {
		t.Fatal(err)
	}
	firstToken, _, err := manager.Commit(ctx)
	if err != nil {
		t.Fatal(err)
	}
	firstSession, err := manager.Load(context.Background(), firstToken)
	if err != nil {
		t.Fatal(err)
	}
	if manager.GetString(firstSession, "untrusted") != "" || manager.GetString(firstSession, sessionProfileKey) != "profile-1" {
		t.Fatal("authenticated session retained pre-auth state or omitted profile")
	}
	manager.Put(firstSession, "another", "value")
	if err := handler.issueSession(firstSession, "profile-2", "password"); err != nil {
		t.Fatal(err)
	}
	secondToken, _, err := manager.Commit(firstSession)
	if err != nil {
		t.Fatal(err)
	}
	if secondToken == firstToken {
		t.Fatal("session token was not rotated")
	}
	oldSession, err := manager.Load(context.Background(), firstToken)
	if err != nil {
		t.Fatal(err)
	}
	if manager.GetString(oldSession, sessionProfileKey) != "" {
		t.Fatal("old session token remained authenticated")
	}
}

// Account closure re-confirms a phone or wallet account by how recently its
// session came from a sign-in, so every issued session records that moment,
// and an impersonated session never lends the admin's sign-in to the member.
func TestIssuedSessionRecordsWhenItSignedIn(t *testing.T) {
	store := newMockAuthStore()
	store.byID["profile-1"] = &identitykit.Profile{ID: "profile-1", AccountStatus: "active"}
	manager := scs.New()
	handler := &Handler{profiles: store, sessions: manager}
	ctx, err := manager.Load(context.Background(), "")
	if err != nil {
		t.Fatal(err)
	}
	if _, ok := handler.SessionSignedInAt(ctx); ok || handler.SessionSignInMethod(ctx) != "" {
		t.Fatal("a session that never signed in reported a sign-in")
	}
	before := time.Now().Add(-time.Second)
	if err := handler.issueSession(ctx, "profile-1", "password"); err != nil {
		t.Fatal(err)
	}
	token, _, err := manager.Commit(ctx)
	if err != nil {
		t.Fatal(err)
	}
	reloaded, err := manager.Load(context.Background(), token)
	if err != nil {
		t.Fatal(err)
	}
	at, ok := handler.SessionSignedInAt(reloaded)
	if !ok || at.Before(before) || at.After(time.Now().Add(time.Second)) {
		t.Fatalf("signed in at %v (ok=%v), want about now", at, ok)
	}
	if at.UnixMicro() != manager.GetInt64(reloaded, sessionSignedInAtMicrosKey) {
		t.Fatal("the sign-in lost its subsecond timestamp")
	}
	manager.Remove(reloaded, sessionSignedInAtMicrosKey)
	if old, ok := handler.SessionSignedInAt(reloaded); !ok || !old.Equal(at.Truncate(time.Second)) {
		t.Fatalf("existing session signed in at %v (ok=%v), want %v", old, ok, at.Truncate(time.Second))
	}
	if method := handler.SessionSignInMethod(reloaded); method != "password" {
		t.Fatalf("signed in by %q, want password", method)
	}
	manager.Put(reloaded, impersonatorKey, "admin-1")
	if _, ok := handler.SessionSignedInAt(reloaded); ok || handler.SessionSignInMethod(reloaded) != "" {
		t.Fatal("an impersonated session reported the admin's sign-in as the member's")
	}
}

func TestIssueSessionRejectsSuspendedAccount(t *testing.T) {
	store := newMockAuthStore()
	store.byID["profile-1"] = &identitykit.Profile{ID: "profile-1", AccountStatus: "suspended"}
	manager := scs.New()
	handler := &Handler{profiles: store, sessions: manager}
	ctx, err := manager.Load(context.Background(), "")
	if err != nil {
		t.Fatal(err)
	}
	if err := handler.issueSession(ctx, "profile-1", "password"); !errors.Is(err, errAccountSuspended) {
		t.Fatalf("issueSession error = %v, want account suspended", err)
	}
	if got := manager.GetString(ctx, sessionProfileKey); got != "" {
		t.Fatalf("suspended account minted session for %q", got)
	}
}

func TestUsernameLoginSetsCookieAndAuthenticatesMe(t *testing.T) {
	store := newMockAuthStore()
	hash, err := bcrypt.GenerateFromPassword([]byte("correct-password"), bcryptCost)
	if err != nil {
		t.Fatal(err)
	}
	store.byEmail["ada"] = &identitykit.Profile{ID: "profile-ada", Username: "ada", DisplayName: "Ada"}
	store.byID["profile-ada"] = store.byEmail["ada"]
	store.hashes["ada"] = string(hash)
	manager := scs.New()
	manager.Cookie.Name = "linear_pad_session"
	handler := &Handler{profiles: store, sessions: manager}
	mux := http.NewServeMux()
	handler.Register(mux)
	wrapped := handler.SessionMiddleware(mux)

	login := httptest.NewRequest(http.MethodPost, "/api/auth/login", strings.NewReader(`{"identifier":"Ada","password":"correct-password"}`))
	login.RemoteAddr = "192.0.2.20:2222"
	loginResponse := httptest.NewRecorder()
	wrapped.ServeHTTP(loginResponse, login)
	if loginResponse.Code != http.StatusOK {
		t.Fatalf("login status = %d, body = %s", loginResponse.Code, loginResponse.Body.String())
	}
	cookies := loginResponse.Result().Cookies()
	if len(cookies) == 0 || cookies[0].Name != "linear_pad_session" {
		t.Fatalf("login cookies = %#v", cookies)
	}

	me := httptest.NewRequest(http.MethodGet, "/api/auth/me", nil)
	me.AddCookie(cookies[0])
	meResponse := httptest.NewRecorder()
	wrapped.ServeHTTP(meResponse, me)
	if meResponse.Code != http.StatusOK || !strings.Contains(meResponse.Body.String(), `"username":"ada"`) {
		t.Fatalf("me status = %d, body = %s", meResponse.Code, meResponse.Body.String())
	}
}

func TestGoogleAuthorizationUsesNoncePKCEWithoutOfflineAccess(t *testing.T) {
	provider := &googleOIDCProvider{oauth: oauth2.Config{
		ClientID: "client", RedirectURL: "https://api.example.com/api/auth/google/callback",
		Endpoint: oauth2.Endpoint{AuthURL: "https://accounts.google.com/o/oauth2/v2/auth"},
		Scopes:   []string{"openid", "email", "profile"},
	}}
	parsed, err := url.Parse(provider.AuthorizationURL("state", "nonce", strings.Repeat("v", 64)))
	if err != nil {
		t.Fatal(err)
	}
	query := parsed.Query()
	if query.Get("state") != "state" || query.Get("nonce") != "nonce" || query.Get("code_challenge_method") != "S256" || query.Get("code_challenge") == "" {
		t.Fatalf("missing OAuth protections: %s", parsed.RawQuery)
	}
	if query.Get("access_type") != "" {
		t.Fatalf("sign-in requested offline access: %s", parsed.RawQuery)
	}
}

func TestWebOAuthRoundTripIssuesAccountSession(t *testing.T) {
	t.Setenv("APP_URL", "https://learn.example.test")
	for _, provider := range []string{"google", "github"} {
		t.Run(provider, func(t *testing.T) {
			store := newNativeTestStore()
			store.authenticated = store.byID["native-profile"]
			h, _ := nativeExchangeHandler(store)
			h.oauthCipher = newOAuthStateCipher("test-secret")
			h.google = &nativeGoogleProvider{}
			h.github = &nativeGitHubProvider{}

			start := h.SessionMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if provider == "google" {
					h.handleGoogleStart(w, r)
				} else {
					h.handleGitHubStart(w, r)
				}
			}))
			startResponse := httptest.NewRecorder()
			start.ServeHTTP(startResponse, httptest.NewRequest(http.MethodGet, "/api/auth/"+provider+"/start?return_to=/learn", nil))
			startURL, err := url.Parse(startResponse.Header().Get("Location"))
			if err != nil {
				t.Fatal(err)
			}
			state := startURL.Query().Get("state")
			cookie := sessionCookie(startResponse)
			if startResponse.Code != http.StatusSeeOther || state == "" || cookie == nil || store.oauthState.Provider != provider {
				t.Fatalf("invalid %s start: status=%d state=%q cookie=%v", provider, startResponse.Code, state, cookie)
			}

			callback := h.SessionMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if provider == "google" {
					h.handleGoogleCallback(w, r)
				} else {
					h.handleGitHubCallback(w, r)
				}
			}))
			callbackRequest := httptest.NewRequest(http.MethodGet, "/api/auth/"+provider+"/callback?state="+url.QueryEscape(state)+"&code=code", nil)
			callbackRequest.AddCookie(cookie)
			callbackResponse := httptest.NewRecorder()
			callback.ServeHTTP(callbackResponse, callbackRequest)
			returnURL, err := url.Parse(callbackResponse.Header().Get("Location"))
			if err != nil {
				t.Fatal(err)
			}
			accountCookie := sessionCookie(callbackResponse)
			if callbackResponse.Code != http.StatusSeeOther || returnURL.String() != "https://learn.example.test/learn?auth=success" || accountCookie == nil || !accountCookie.HttpOnly {
				t.Fatalf("invalid %s callback: status=%d location=%s cookie=%v", provider, callbackResponse.Code, returnURL, accountCookie)
			}
			ctx, err := h.sessions.Load(context.Background(), accountCookie.Value)
			if err != nil {
				t.Fatal(err)
			}
			if got := h.sessions.GetString(ctx, sessionProfileKey); got != "native-profile" || store.linkProfileID != "" {
				t.Fatalf("%s session profile=%q linked=%q", provider, got, store.linkProfileID)
			}
			if method := h.SessionSignInMethod(ctx); method != provider {
				t.Fatalf("session signed in by %q, want %s", method, provider)
			}
		})
	}
}

func TestValidateOIDCAuthorizedParty(t *testing.T) {
	if err := validateOIDCAuthorizedParty("client", "client", []string{"client", "other"}); err != nil {
		t.Fatalf("valid authorized party rejected: %v", err)
	}
	if err := validateOIDCAuthorizedParty("client", "other", []string{"client", "other"}); err == nil {
		t.Fatal("mismatched authorized party accepted")
	}
	if err := validateOIDCAuthorizedParty("client", "client ", []string{"client"}); err == nil {
		t.Fatal("normalized authorized party accepted")
	}
	if err := validateOIDCAuthorizedParty("client", "", []string{"client", "other"}); err == nil {
		t.Fatal("multiple audiences accepted without authorized party")
	}
	if err := validateOIDCAuthorizedParty("client", "", []string{"client"}); err != nil {
		t.Fatalf("single audience rejected without authorized party: %v", err)
	}
}

func TestNormalizeUsername(t *testing.T) {
	if got, ok := NormalizeUsername("  Ada.Lovelace  "); !ok || got != "ada.lovelace" {
		t.Fatalf("NormalizeUsername = %q, %v", got, ok)
	}
	for _, invalid := range []string{"ab", "_starts_wrong", "contains space", strings.Repeat("a", 31)} {
		if _, ok := NormalizeUsername(invalid); ok {
			t.Fatalf("accepted invalid username %q", invalid)
		}
	}
}

func TestClientIPUsesRightmostForwardedAddressOnlyWhenTrusted(t *testing.T) {
	request := httptest.NewRequest(http.MethodPost, "/", nil)
	request.RemoteAddr = "192.0.2.44:1234"
	// Spoofed leftmost + proxy-appended real client (rightmost).
	request.Header.Set("X-Forwarded-For", "203.0.113.9, 198.51.100.7")
	t.Setenv("TRUST_PROXY_HEADERS", "")
	if got := clientIP(request); got != "192.0.2.44" {
		t.Fatalf("untrusted clientIP = %q", got)
	}
	t.Setenv("TRUST_PROXY_HEADERS", "true")
	if got := clientIP(request); got != "198.51.100.7" {
		t.Fatalf("trusted clientIP = %q, want rightmost hop", got)
	}
}

func TestSafeReturnToRejectsExternalTargets(t *testing.T) {
	for _, target := range []string{"https://evil.example", "//evil.example/path", "/\\evil", "/%5cevil", "/%2f%2fevil", "/ok%0aevil", "/ok\nevil"} {
		if _, ok := safeReturnTo(target); ok {
			t.Fatalf("accepted unsafe return_to %q", target)
		}
	}
	if got, ok := safeReturnTo("/learn?tab=map#today"); !ok || got != "/learn?tab=map#today" {
		t.Fatalf("safeReturnTo = %q, %v", got, ok)
	}
}

// The SPA turns `auth_new=1` into a sign_up analytics event, which is what an
// ad campaign counts as a conversion. Signing an existing member back in — or
// linking a second provider to their account — must never carry the marker.
func TestOAuthRedirectMarksOnlyNewAccounts(t *testing.T) {
	t.Setenv("APP_URL", "https://app.example")
	handler := &Handler{origins: config.LoadOrigins()}

	for _, tc := range []struct {
		name    string
		created bool
		want    string
	}{
		{name: "new account", created: true, want: "1"},
		{name: "returning member", created: false, want: ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			handler.redirectAuthSuccess(rec, httptest.NewRequest(http.MethodGet, "/callback", nil), "", "/learn", tc.created)
			if rec.Code != http.StatusSeeOther {
				t.Fatalf("status = %d", rec.Code)
			}
			target, err := url.Parse(rec.Header().Get("Location"))
			if err != nil {
				t.Fatalf("parse location: %v", err)
			}
			if got := target.Query().Get("auth"); got != "success" {
				t.Fatalf("auth = %q", got)
			}
			if got := target.Query().Get("auth_new"); got != tc.want {
				t.Fatalf("auth_new = %q, want %q", got, tc.want)
			}
		})
	}
}

// A hostile return_to cannot smuggle the marker in and turn every sign-in into
// a counted conversion.
func TestOAuthRedirectStripsInboundAuthMarkers(t *testing.T) {
	t.Setenv("APP_URL", "https://app.example")
	handler := &Handler{origins: config.LoadOrigins()}
	rec := httptest.NewRecorder()
	handler.redirectAuthSuccess(rec, httptest.NewRequest(http.MethodGet, "/callback", nil), "", "/learn?auth_new=1&auth_error=denied", false)
	target, err := url.Parse(rec.Header().Get("Location"))
	if err != nil {
		t.Fatalf("parse location: %v", err)
	}
	if target.Query().Has("auth_new") || target.Query().Has("auth_error") {
		t.Fatalf("markers survived: %q", target.RawQuery)
	}
}

func TestGoogleVerifierDiscoveryIsSharedBoundedAndRetriedAfterFailure(t *testing.T) {
	want := oidc.NewVerifier(googleIssuer, &oidc.StaticKeySet{}, &oidc.Config{ClientID: "client"})
	release := make(chan struct{})
	var calls atomic.Int32
	provider := &googleOIDCProvider{clientID: "client"}
	provider.loadVerifier = func(ctx context.Context) (*oidc.IDTokenVerifier, error) {
		if _, ok := ctx.Deadline(); !ok {
			t.Error("discovery fetch has no deadline")
		}
		if calls.Add(1) == 1 {
			<-release
			return nil, errors.New("discovery unavailable")
		}
		return want, nil
	}

	// A caller whose request is gone returns instead of waiting on the fetch.
	gone, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := provider.idTokenVerifier(gone); !errors.Is(err, context.Canceled) {
		t.Fatalf("cancelled caller err = %v, want context.Canceled", err)
	}

	const callers = 8
	var started, done sync.WaitGroup
	errs := make(chan error, callers)
	for i := 0; i < callers; i++ {
		started.Add(1)
		done.Add(1)
		go func() {
			defer done.Done()
			started.Done()
			_, err := provider.idTokenVerifier(context.Background())
			errs <- err
		}()
	}
	started.Wait()
	time.Sleep(50 * time.Millisecond)
	close(release)
	done.Wait()
	close(errs)
	for err := range errs {
		if err == nil || !strings.Contains(err.Error(), "discovery unavailable") {
			t.Fatalf("waiting caller err = %v, want the shared fetch failure", err)
		}
	}
	if got := calls.Load(); got != 1 {
		t.Fatalf("discovery fetches = %d, want one shared fetch", got)
	}

	// The failure is not cached: the next sign-in fetches again, then reuses it.
	for i := 0; i < 2; i++ {
		got, err := provider.idTokenVerifier(context.Background())
		if err != nil || got != want {
			t.Fatalf("retry %d = %v, %v; want the loaded verifier", i, got, err)
		}
	}
	if got := calls.Load(); got != 2 {
		t.Fatalf("discovery fetches = %d, want one retry then the cached verifier", got)
	}
}

func TestCurrentAuthenticatedProfileIDRefusesImpersonationAndAllowsUnactivatedOwner(t *testing.T) {
	t.Setenv("REQUIRE_ACCOUNT_ACTIVATION", "true")
	manager := scs.New()
	store := newMockAuthStore()
	// Unactivated signed-in user (EmailVerifiedAt == nil).
	store.byID["user-1"] = &identitykit.Profile{ID: "user-1", Email: "user@example.com", IsAnonymous: false}
	store.byID["admin-id"] = &identitykit.Profile{ID: "admin-id", Email: "admin@linearbits.com", AdminRole: identitykit.RoleOwner}
	handler := &Handler{profiles: store, sessions: manager}

	// 1. Impersonating session must return "" so OAuth callback never links onto target.
	var impGot string
	handler.SessionMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		impGot = handler.currentAuthenticatedProfileID(r)
		w.WriteHeader(http.StatusOK)
	})).ServeHTTP(httptest.NewRecorder(), impersonatingCookieRequest(t, manager, http.MethodGet, "/api/auth/oauth/google/callback", ""))
	if impGot != "" {
		t.Fatalf("currentAuthenticatedProfileID while impersonating = %q, want empty", impGot)
	}

	// 2. Unactivated session owner must still be returned so linking a verified OAuth identity can activate them.
	ctx, err := manager.Load(context.Background(), "")
	if err != nil {
		t.Fatal(err)
	}
	manager.Put(ctx, sessionProfileKey, "user-1")
	manager.Put(ctx, sessionEpochKey, 1)
	token, _, err := manager.Commit(ctx)
	if err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(http.MethodGet, "/api/auth/oauth/google/callback", nil)
	req.AddCookie(&http.Cookie{Name: manager.Cookie.Name, Value: token})
	var ownerGot string
	handler.SessionMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ownerGot = handler.currentAuthenticatedProfileID(r)
		w.WriteHeader(http.StatusOK)
	})).ServeHTTP(httptest.NewRecorder(), req)
	if ownerGot != "user-1" {
		t.Fatalf("currentAuthenticatedProfileID for unactivated owner = %q, want user-1", ownerGot)
	}
}

type singleUseOAuthStore struct {
	*providerTestStore
	state        OAuthState
	consumeCalls int
}

func (s *singleUseOAuthStore) ConsumeOAuthState(context.Context, []byte, string) (OAuthState, bool, error) {
	s.consumeCalls++
	if s.consumeCalls > 1 {
		return OAuthState{}, false, nil
	}
	return s.state, true, nil
}

func TestOAuthCallbackCookielessPrefetchDoesNotConsumeState(t *testing.T) {
	t.Setenv("APP_URL", "https://learn.example.test")
	store := &singleUseOAuthStore{providerTestStore: newProviderTestStore()}
	manager := scs.New()
	cipher := newOAuthStateCipher("test-secret")
	stateVal := strings.Repeat("s", 43)
	encVerifier, err := cipher.Encrypt("pkce-verifier", stateVal)
	if err != nil {
		t.Fatal(err)
	}
	store.state = OAuthState{
		Provider:           "google",
		SessionBindingHash: hashAuthToken("valid-binding"),
		PKCEVerifierEnc:    encVerifier,
		ReturnOrigin:       "https://learn.example.test",
		ReturnTo:           "/",
	}
	handler := &Handler{profiles: store, sessions: manager, oauthCipher: cipher, origins: config.LoadOrigins()}
	target := "/api/auth/google/callback?state=" + url.QueryEscape(stateVal) + "&code=auth-code"

	// 1. Cookieless link scanner / wrong browser hits callback first.
	scannerRec := httptest.NewRecorder()
	handler.SessionMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = handler.consumeOAuthCallback(w, r, "google")
	})).ServeHTTP(scannerRec, httptest.NewRequest(http.MethodGet, target, nil))
	if scannerRec.Code != http.StatusSeeOther || !strings.Contains(scannerRec.Header().Get("Location"), "auth_error=invalid_session") {
		t.Fatalf("scanner status=%d location=%q", scannerRec.Code, scannerRec.Header().Get("Location"))
	}
	if store.consumeCalls != 0 {
		t.Fatalf("cookieless callback consumed single-use OAuth state (%d calls)", store.consumeCalls)
	}

	// 2. Legitimate browser with oauthBindingKey completes callback and succeeds.
	ctx, err := manager.Load(context.Background(), "")
	if err != nil {
		t.Fatal(err)
	}
	manager.Put(ctx, oauthBindingKey, "valid-binding")
	token, _, err := manager.Commit(ctx)
	if err != nil {
		t.Fatal(err)
	}
	browserReq := httptest.NewRequest(http.MethodGet, target, nil)
	browserReq.AddCookie(&http.Cookie{Name: manager.Cookie.Name, Value: token})
	browserRec := httptest.NewRecorder()
	var got *oauthCallbackState
	handler.SessionMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		got = handler.consumeOAuthCallback(w, r, "google")
		if got != nil {
			w.WriteHeader(http.StatusOK)
		}
	})).ServeHTTP(browserRec, browserReq)
	if got == nil || got.verifier != "pkce-verifier" || store.consumeCalls != 1 {
		t.Fatalf("legitimate callback failed after prefetch: got=%+v consumeCalls=%d status=%d", got, store.consumeCalls, browserRec.Code)
	}
}

type failingBeginOTPStore struct{ *providerTestStore }

func (failingBeginOTPStore) BeginOTPVerification(context.Context, string, string, []byte, int) (*OTPChallenge, error) {
	return nil, errors.New("connection refused")
}

func TestOTPVerifyDoesNotBlameTheCodeForAFailedLookup(t *testing.T) {
	h := &Handler{profiles: failingBeginOTPStore{newProviderTestStore()}, sessions: scs.New(), otp: &fakeOTPProvider{approved: true}}
	verify := h.SessionMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h.sessions.Put(r.Context(), otpBindingKey, "binding")
		h.handleOTPVerify(w, r)
	}))
	r := httptest.NewRequest(http.MethodPost, "/api/auth/otp/verify",
		strings.NewReader(`{"challenge_id":"challenge-1","code":"123456"}`))
	r.RemoteAddr = "192.0.2.82:4321"
	w := httptest.NewRecorder()
	verify.ServeHTTP(w, r)
	if w.Code != http.StatusServiceUnavailable || strings.Contains(w.Body.String(), "expired") {
		t.Fatalf("status=%d body=%s, want 503 without blaming the code", w.Code, w.Body.String())
	}
}
