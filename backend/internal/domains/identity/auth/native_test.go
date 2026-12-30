package auth

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/alexedwards/scs/v2"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type nativeTestStore struct {
	*providerTestStore
	mu            sync.Mutex
	codes         map[string]NativeOAuthCode
	epoch         int
	oauthState    OAuthState
	linkProfileID string
	authenticated *identitykit.Profile
}

func newNativeTestStore() *nativeTestStore {
	store := &nativeTestStore{providerTestStore: newProviderTestStore(), codes: map[string]NativeOAuthCode{}, epoch: 7}
	store.byID["native-profile"] = &identitykit.Profile{ID: "native-profile", AccountStatus: "active"}
	return store
}

func (s *nativeTestStore) SessionEpoch(context.Context, string) (int, error) { return s.epoch, nil }
func (s *nativeTestStore) SaveOAuthState(_ context.Context, _ []byte, state OAuthState) error {
	s.oauthState = state
	return nil
}
func (s *nativeTestStore) SaveNativeOAuthCode(_ context.Context, hash []byte, code NativeOAuthCode) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.codes[string(hash)] = code
	return nil
}
func (s *nativeTestStore) ConsumeNativeOAuthCode(_ context.Context, hash, challenge []byte, client string) (NativeOAuthCode, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	code, found := s.codes[string(hash)]
	if !found || !bytes.Equal(code.CodeChallenge, challenge) || code.ClientID != client || !code.ExpiresAt.After(time.Now()) {
		return NativeOAuthCode{}, false, nil
	}
	delete(s.codes, string(hash))
	return code, true, nil
}
func (s *nativeTestStore) ConsumeOAuthState(context.Context, []byte, string) (OAuthState, bool, error) {
	return s.oauthState, true, nil
}
func (s *nativeTestStore) AuthenticateExternalIdentity(_ context.Context, _ ExternalIdentity, linkProfileID string) (*identitykit.Profile, bool, error) {
	s.linkProfileID = linkProfileID
	return s.authenticated, false, nil
}

func nativeRequestQuery() url.Values {
	return url.Values{
		"client_id": {nativeClientID}, "redirect_uri": {nativeRedirectURI}, "response_type": {"code"},
		"code_challenge_method": {"S256"}, "code_challenge": {base64.RawURLEncoding.EncodeToString(hashAuthToken(strings.Repeat("v", 43)))},
		"state": {strings.Repeat("s", 43)},
	}
}

func TestNativeStartFailsClosed(t *testing.T) {
	for name, modify := range map[string]func(url.Values){
		"arbitrary redirect": func(q url.Values) { q.Set("redirect_uri", "evil:/auth/callback") },
		"alternate slash":    func(q url.Values) { q.Set("redirect_uri", "com.linearbits.learn://auth/callback") },
		"unknown client":     func(q url.Values) { q.Set("client_id", "other") },
		"implicit token":     func(q url.Values) { q.Set("response_type", "token") },
		"plain PKCE":         func(q url.Values) { q.Set("code_challenge_method", "plain") },
		"padded challenge":   func(q url.Values) { q.Set("code_challenge", q.Get("code_challenge")+"=") },
		"missing challenge":  func(q url.Values) { q.Del("code_challenge") },
		"duplicate state":    func(q url.Values) { q.Add("state", q.Get("state")) },
		"short state":        func(q url.Values) { q.Set("state", "short") },
		"web return target":  func(q url.Values) { q.Set("return_to", "/account") },
		"web return origin":  func(q url.Values) { q.Set("return_origin", "https://linearbits.com") },
	} {
		t.Run(name, func(t *testing.T) {
			query := nativeRequestQuery()
			modify(query)
			request := httptest.NewRequest(http.MethodGet, "/api/auth/google/start?"+query.Encode(), nil)
			if native, err := parseNativeOAuthRequest(request); err == nil || native != nil {
				t.Fatal("unsafe native start accepted")
			}
		})
	}
	request := httptest.NewRequest(http.MethodGet, "/api/auth/google/start?"+nativeRequestQuery().Encode(), nil)
	if native, err := parseNativeOAuthRequest(request); err != nil || native == nil || len(native.CodeChallenge) != 32 {
		t.Fatalf("valid start rejected: %v", err)
	}
	request = httptest.NewRequest(http.MethodGet, "/api/auth/google/start?return_to=/account", nil)
	if native, err := parseNativeOAuthRequest(request); err != nil || native != nil {
		t.Fatal("web start changed")
	}
}

func nativeExchangeBody(code, verifier string) string {
	data, _ := json.Marshal(map[string]string{"client_id": nativeClientID, "redirect_uri": nativeRedirectURI, "grant_type": "authorization_code", "code": code, "code_verifier": verifier})
	return string(data)
}

func nativeExchangeHandler(store *nativeTestStore) (*Handler, http.Handler) {
	manager := scs.New()
	manager.Cookie.Name = "linear_pad_session"
	h := &Handler{profiles: store, sessions: manager, nativeExchangeLimit: newKeyedLimiter(100, time.Minute), origins: config.LoadOrigins(), platformAdminEmail: config.LoadPlatformAdmin().Email}
	return h, h.SessionMiddleware(http.HandlerFunc(h.handleNativeOAuthExchange))
}

func exchangeNative(handler http.Handler, body string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(http.MethodPost, "/api/auth/native/exchange", strings.NewReader(body))
	r.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)
	return w
}

func TestNativeCodeIsHashedBoundAndSingleUse(t *testing.T) {
	t.Setenv("NATIVE_AUTH_SCHEME", "org.example.learn")
	const redirectURI = "org.example.learn:/auth/callback"
	query := nativeRequestQuery()
	oldRequest := httptest.NewRequest(http.MethodGet, "/api/auth/google/start?"+query.Encode(), nil)
	if _, err := parseNativeOAuthRequest(oldRequest); err == nil {
		t.Fatal("accepted a callback for a different app")
	}
	query.Set("redirect_uri", redirectURI)
	start := httptest.NewRequest(http.MethodGet, "/api/auth/google/start?"+query.Encode(), nil)
	native, err := parseNativeOAuthRequest(start)
	if err != nil || native == nil {
		t.Fatalf("configured app could not start sign-in: %v", err)
	}

	store := newNativeTestStore()
	h, endpoint := nativeExchangeHandler(store)
	verifier := strings.Repeat("v", 43)
	r := httptest.NewRequest(http.MethodGet, "/api/auth/google/callback", nil)
	w := httptest.NewRecorder()
	before := time.Now()
	err = h.completeNativeOAuth(w, r, native, store.byID["native-profile"], "github", true)
	if err != nil {
		t.Fatal(err)
	}
	callback, err := url.Parse(w.Header().Get("Location"))
	if err != nil {
		t.Fatal(err)
	}
	code := callback.Query().Get("code")
	if w.Code != 303 || !strings.HasPrefix(callback.String(), redirectURI+"?") || len(callback.Query()) != 2 || !oauthStatePattern.MatchString(code) {
		t.Fatalf("invalid callback: %s", callback)
	}
	if callback.Query().Get("state") != strings.Repeat("s", 43) || len(w.Result().Cookies()) != 0 {
		t.Fatal("callback changed state or issued browser cookie")
	}
	saved, ok := store.codes[string(hashAuthToken(code))]
	if !ok || len(store.codes) != 1 || saved.SessionEpoch != 7 || saved.ExpiresAt.Before(before.Add(nativeExchangeTTL)) || saved.ExpiresAt.After(time.Now().Add(nativeExchangeTTL)) {
		t.Fatalf("invalid saved code: %+v", saved)
	}
	if _, plaintext := store.codes[code]; plaintext {
		t.Fatal("plaintext code persisted")
	}
	exchangeBody := func(verifier string) string {
		return strings.Replace(nativeExchangeBody(code, verifier), nativeRedirectURI, redirectURI, 1)
	}
	if response := exchangeNative(endpoint, nativeExchangeBody(code, verifier)); response.Code != 400 || len(store.codes) != 1 {
		t.Fatal("exchange for a different app consumed the code")
	}
	wrong := exchangeNative(endpoint, exchangeBody(strings.Repeat("w", 43)))
	if wrong.Code != 400 || len(wrong.Result().Cookies()) != 0 || len(store.codes) != 1 {
		t.Fatal("wrong verifier issued cookie or consumed valid code")
	}
	valid := exchangeNative(endpoint, exchangeBody(verifier))
	if valid.Code != 200 || !strings.Contains(valid.Body.String(), `"profile_id":"native-profile"`) || !strings.Contains(valid.Body.String(), `"account_created":true`) {
		t.Fatalf("exchange failed: %d %s", valid.Code, valid.Body.String())
	}
	cookies := valid.Result().Cookies()
	if len(cookies) != 1 || !cookies[0].HttpOnly {
		t.Fatal("exchange omitted HttpOnly session")
	}
	ctx, err := h.sessions.Load(context.Background(), cookies[0].Value)
	if err != nil {
		t.Fatal(err)
	}
	if h.sessions.GetString(ctx, sessionProfileKey) != "native-profile" || h.sessions.GetInt(ctx, sessionEpochKey) != 7 {
		t.Fatal("incorrect native session identity/epoch")
	}
	if method := h.SessionSignInMethod(ctx); method != "github" {
		t.Fatalf("native session signed in by %q, want github", method)
	}
	replay := exchangeNative(endpoint, exchangeBody(verifier))
	if replay.Code != 400 || len(replay.Result().Cookies()) != 0 {
		t.Fatal("code replay issued session")
	}
}

func TestNativeExchangeRejectsExpiredRevokedAndSuspended(t *testing.T) {
	for _, scenario := range []string{"expired", "revoked", "suspended", "missing profile", "commit failure"} {
		t.Run(scenario, func(t *testing.T) {
			store := newNativeTestStore()
			h, endpoint := nativeExchangeHandler(store)
			code, verifier := strings.Repeat("c", 43), strings.Repeat("v", 43)
			saved := NativeOAuthCode{ProfileID: "native-profile", ClientID: nativeClientID, CodeChallenge: hashAuthToken(verifier), SessionEpoch: 7, ExpiresAt: time.Now().Add(time.Minute)}
			switch scenario {
			case "expired":
				saved.ExpiresAt = time.Now().Add(-time.Second)
			case "revoked":
				store.epoch = 8
			case "suspended":
				store.byID["native-profile"].AccountStatus = "suspended"
			case "missing profile":
				delete(store.byID, "native-profile")
			case "commit failure":
				h.sessions.Store = commitFailureStore{}
			}
			store.codes[string(hashAuthToken(code))] = saved
			response := exchangeNative(endpoint, nativeExchangeBody(code, verifier))
			if response.Code < 400 || len(response.Result().Cookies()) != 0 {
				t.Fatalf("invalid code issued session: %d %s", response.Code, response.Body.String())
			}
		})
	}
}

func TestNativeExchangeRejectsMalformedRequestWithoutConsumingCode(t *testing.T) {
	for _, body := range []string{
		`{}`, nativeExchangeBody(strings.Repeat("c", 43), strings.Repeat("v", 43)) + ` {}`,
		strings.Replace(nativeExchangeBody(strings.Repeat("c", 43), strings.Repeat("v", 43)), nativeRedirectURI, "evil:/auth/callback", 1),
	} {
		store := newNativeTestStore()
		_, endpoint := nativeExchangeHandler(store)
		store.codes[string(hashAuthToken(strings.Repeat("c", 43)))] = NativeOAuthCode{ClientID: nativeClientID, CodeChallenge: hashAuthToken(strings.Repeat("v", 43)), ExpiresAt: time.Now().Add(time.Minute)}
		response := exchangeNative(endpoint, body)
		if response.Code != 400 || len(store.codes) != 1 || len(response.Result().Cookies()) != 0 {
			t.Fatal("invalid exchange accepted or consumed code")
		}
	}
}

type nativeGoogleProvider struct{ nonce string }

func (*nativeGoogleProvider) Enabled() bool { return true }
func (p *nativeGoogleProvider) AuthorizationURL(state, nonce, _ string) string {
	p.nonce = nonce
	return "https://accounts.google.test/authorize?state=" + url.QueryEscape(state)
}
func (p *nativeGoogleProvider) Exchange(context.Context, string, string) (*GoogleIdentity, error) {
	return &GoogleIdentity{Subject: "google-b", Nonce: p.nonce}, nil
}

type nativeGitHubProvider struct{}

func (*nativeGitHubProvider) Enabled() bool { return true }
func (*nativeGitHubProvider) AuthorizationURL(state, _ string) string {
	return "https://github.test/authorize?state=" + url.QueryEscape(state)
}
func (*nativeGitHubProvider) Exchange(context.Context, string, string) (*GitHubIdentity, error) {
	return &GitHubIdentity{Subject: "github-b"}, nil
}

func TestNativeOAuthCallbackKeepsBrowserAccountAndDoesNotLink(t *testing.T) {
	for _, provider := range []string{"google", "github"} {
		for _, outcome := range []string{"success", "denied", "binding mismatch", "browser switched"} {
			t.Run(provider+"/"+outcome, func(t *testing.T) {
				store := newNativeTestStore()
				store.byID["browser-a"] = &identitykit.Profile{ID: "browser-a", AccountStatus: "active"}
				store.authenticated = store.byID["native-profile"]
				store.linkProfileID = "not-called"
				h, _ := nativeExchangeHandler(store)
				h.oauthCipher = newOAuthStateCipher("test-secret")
				h.google = &nativeGoogleProvider{nonce: "nonce"}
				h.github = &nativeGitHubProvider{}
				upstreamState := strings.Repeat("u", 43)
				verifier, err := h.oauthCipher.Encrypt("upstream-verifier", upstreamState)
				if err != nil {
					t.Fatal(err)
				}
				store.oauthState = OAuthState{Provider: provider, ProfileID: "browser-a", ReturnTo: "/", SessionBindingHash: hashAuthToken("binding"), PKCEVerifierEnc: verifier, NonceHash: hashAuthToken("nonce"), Native: &NativeOAuthRequest{ClientID: nativeClientID, State: strings.Repeat("s", 43), CodeChallenge: hashAuthToken(strings.Repeat("v", 43))}}
				ctx, err := h.sessions.Load(context.Background(), "")
				if err != nil {
					t.Fatal(err)
				}
				h.sessions.Put(ctx, sessionProfileKey, "browser-a")
				h.sessions.Put(ctx, sessionEpochKey, store.epoch)
				h.sessions.Put(ctx, oauthBindingKey, "binding")
				query := url.Values{"state": {upstreamState}, "code": {"upstream-code"}}
				switch outcome {
				case "denied":
					query.Set("error", "access_denied")
				case "binding mismatch":
					h.sessions.Put(ctx, oauthBindingKey, "different")
				case "browser switched":
					store.oauthState.ProfileID = "another-profile"
				}
				r := httptest.NewRequest(http.MethodGet, "/api/auth/"+provider+"/callback?"+query.Encode(), nil).WithContext(ctx)
				w := httptest.NewRecorder()
				if provider == "google" {
					h.handleGoogleCallback(w, r)
				} else {
					h.handleGitHubCallback(w, r)
				}
				callback, err := url.Parse(w.Header().Get("Location"))
				if err != nil {
					t.Fatal(err)
				}
				if !strings.HasPrefix(callback.String(), nativeRedirectURI+"?") || callback.Query().Get("state") != store.oauthState.Native.State || len(callback.Query()) != 2 {
					t.Fatalf("invalid native callback %s", callback)
				}
				if outcome == "success" {
					if store.linkProfileID != "" || callback.Query().Get("code") == "" || len(store.codes) != 1 {
						t.Fatal("native login linked browser account or did not mint code")
					}
				} else if store.linkProfileID != "not-called" || callback.Query().Get("error") == "" || len(store.codes) != 0 {
					t.Fatal("failed callback authenticated account")
				}
				if h.sessions.GetString(ctx, sessionProfileKey) != "browser-a" {
					t.Fatal("native callback changed browser account")
				}
			})
		}
	}
	if got := oauthLinkProfileID(OAuthState{ProfileID: "browser-a"}); got != "browser-a" {
		t.Fatal("web linking behavior changed")
	}
}
