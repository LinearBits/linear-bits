package auth

import (
	"bytes"
	"context"
	"encoding/json"
	"go/ast"
	"go/parser"
	"go/token"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/alexedwards/scs/v2"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

var signupsOff = featureflags.StaticGate{featureflags.Signups: false}

func assertSignupsPaused(t *testing.T, w *httptest.ResponseRecorder) {
	t.Helper()
	if w.Code != http.StatusServiceUnavailable ||
		w.Header().Get("Retry-After") != "60" ||
		!strings.Contains(w.Body.String(), "signups_paused") {
		t.Fatalf("want the signups refusal, got status=%d headers=%v body=%s", w.Code, w.Header(), w.Body.String())
	}
}

func signupRequest(t *testing.T, h *Handler) *httptest.ResponseRecorder {
	t.Helper()
	mux := http.NewServeMux()
	h.Register(mux)
	body, err := json.Marshal(map[string]any{
		"email": "new@example.com", "password": "long-enough-password", "accept_terms": true,
	})
	if err != nil {
		t.Fatal(err)
	}
	r := httptest.NewRequest(http.MethodPost, "/api/auth/signup", bytes.NewReader(body))
	r.RemoteAddr = "192.0.2.80:4321"
	w := httptest.NewRecorder()
	h.SessionMiddleware(mux).ServeHTTP(w, r)
	return w
}

func signupHandler(store Store) *Handler {
	h, _ := welcomeHandler()
	h.profiles = store
	h.sessions = scs.New()
	h.sessions.Cookie.Name = "linear_pad_session"
	h.passwordSignupLimit = newKeyedLimiter(100, time.Hour)
	return h
}

func TestSignupsFlagOffRefusesPasswordSignupBeforeAnyWrite(t *testing.T) {
	store := &signupRecorder{mockAuthStore: newMockAuthStore()}
	h := signupHandler(store)
	WithFeatureGate(signupsOff)(h)
	assertSignupsPaused(t, signupRequest(t, h))
	if _, created := store.byID["signed-up"]; created {
		t.Fatal("a refused signup still created the account")
	}
}

func TestSignupsFlagOnServesPasswordSignup(t *testing.T) {
	h := signupHandler(&signupRecorder{mockAuthStore: newMockAuthStore()})
	WithFeatureGate(featureflags.StaticGate{featureflags.Signups: true})(h)
	if w := signupRequest(t, h); w.Code != http.StatusOK {
		t.Fatalf("signup with the flag on: status=%d body=%.200s", w.Code, w.Body.String())
	}
}

func TestProvidersReportSignupClosedWhileFlagIsOff(t *testing.T) {
	for _, on := range []bool{true, false} {
		h := &Handler{profiles: newProviderTestStore(), sessions: scs.New()}
		WithFeatureGate(featureflags.StaticGate{featureflags.Signups: on})(h)
		w := httptest.NewRecorder()
		h.handleProviders(w, httptest.NewRequest(http.MethodGet, "/api/auth/providers", nil))
		var body struct {
			Password struct{ Enabled bool } `json:"password"`
			Signup   struct{ Enabled bool } `json:"signup"`
		}
		if err := json.NewDecoder(w.Body).Decode(&body); err != nil {
			t.Fatal(err)
		}
		if !body.Password.Enabled || body.Signup.Enabled != on {
			t.Fatalf("flag on=%t: password=%t signup=%t — sign-in must stay, sign-up must follow the flag",
				on, body.Password.Enabled, body.Signup.Enabled)
		}
	}
}

// pausingIdentityStore answers like resolveIdentityTx: a first-time identity
// is refused when the context carries the paused marker, a returning one is not.
type pausingIdentityStore struct {
	*nativeTestStore
	newIdentity bool
}

func (s *pausingIdentityStore) AuthenticateExternalIdentity(ctx context.Context, identity ExternalIdentity, link string) (*identitykit.Profile, bool, error) {
	if s.newIdentity && identitykit.SignupsPaused(ctx) {
		return nil, false, identitykit.ErrSignupsPaused
	}
	p, _, err := s.nativeTestStore.AuthenticateExternalIdentity(ctx, identity, link)
	return p, s.newIdentity, err
}

func oauthRoundTrip(t *testing.T, store *pausingIdentityStore, gate featureflags.Gate) (*url.URL, *http.Cookie) {
	t.Helper()
	h, _ := nativeExchangeHandler(store.nativeTestStore)
	h.profiles = store
	h.oauthCipher = newOAuthStateCipher("test-secret")
	h.google = &nativeGoogleProvider{}
	WithFeatureGate(gate)(h)
	start := h.SessionMiddleware(http.HandlerFunc(h.handleGoogleStart))
	startResponse := httptest.NewRecorder()
	start.ServeHTTP(startResponse, httptest.NewRequest(http.MethodGet, "/api/auth/google/start?return_to=/learn", nil))
	startURL, err := url.Parse(startResponse.Header().Get("Location"))
	if err != nil {
		t.Fatal(err)
	}
	callback := h.SessionMiddleware(http.HandlerFunc(h.handleGoogleCallback))
	request := httptest.NewRequest(http.MethodGet,
		"/api/auth/google/callback?state="+url.QueryEscape(startURL.Query().Get("state"))+"&code=code", nil)
	request.AddCookie(sessionCookie(startResponse))
	response := httptest.NewRecorder()
	callback.ServeHTTP(response, request)
	location, err := url.Parse(response.Header().Get("Location"))
	if err != nil {
		t.Fatal(err)
	}
	return location, sessionCookie(response)
}

func TestSignupsFlagOffStillSignsInAReturningOAuthMember(t *testing.T) {
	t.Setenv("APP_URL", "https://learn.example.test")
	store := &pausingIdentityStore{nativeTestStore: newNativeTestStore()}
	store.authenticated = store.byID["native-profile"]
	location, cookie := oauthRoundTrip(t, store, signupsOff)
	if location.Query().Get("auth") != "success" || location.Query().Get("auth_error") != "" || cookie == nil {
		t.Fatalf("a returning member was refused with sign-ups paused: %s", location)
	}
}

func TestSignupsFlagOffRefusesAFirstOAuthSignIn(t *testing.T) {
	t.Setenv("APP_URL", "https://learn.example.test")
	store := &pausingIdentityStore{nativeTestStore: newNativeTestStore(), newIdentity: true}
	store.authenticated = store.byID["native-profile"]
	location, _ := oauthRoundTrip(t, store, signupsOff)
	if location.Query().Get("auth_error") != "signups_paused" || location.Query().Get("auth") == "success" {
		t.Fatalf("a first-time OAuth sign-in got through with sign-ups paused: %s", location)
	}

	location, _ = oauthRoundTrip(t, store, featureflags.StaticGate{featureflags.Signups: true})
	if location.Query().Get("auth_error") != "" {
		t.Fatalf("a first-time OAuth sign-in was refused with sign-ups on: %s", location)
	}
}

type pausingOTPStore struct {
	*providerTestStore
}

func (s *pausingOTPStore) CompleteOTPAuthentication(ctx context.Context, challengeID, current string) (*identitykit.Profile, bool, error) {
	if identitykit.SignupsPaused(ctx) {
		return nil, false, identitykit.ErrSignupsPaused
	}
	return s.providerTestStore.CompleteOTPAuthentication(ctx, challengeID, current)
}

func TestSignupsFlagOffRefusesAFirstPhoneSignIn(t *testing.T) {
	store := &pausingOTPStore{providerTestStore: newProviderTestStore()}
	store.reserved = &OTPChallenge{ID: "challenge-1", ProviderChallengeID: "VE1"}
	h := &Handler{profiles: store, sessions: scs.New(), otp: &fakeOTPProvider{approved: true}}
	h.sessions.Cookie.Name = "linear_pad_session"
	WithFeatureGate(signupsOff)(h)
	verify := h.SessionMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h.sessions.Put(r.Context(), otpBindingKey, "binding")
		h.handleOTPVerify(w, r)
	}))
	r := httptest.NewRequest(http.MethodPost, "/api/auth/otp/verify",
		strings.NewReader(`{"challenge_id":"challenge-1","code":"123456"}`))
	r.RemoteAddr = "192.0.2.81:4321"
	w := httptest.NewRecorder()
	verify.ServeHTTP(w, r)
	assertSignupsPaused(t, w)
}

// Every external sign-in in this package must hand the identity store the
// signups-aware context, or that path creates accounts while sign-ups are
// paused. Parsing the call sites is what covers the wallet route (whose signed
// message is impractical to forge here) and any path added later.
func TestEveryExternalSignInCarriesTheSignupsContext(t *testing.T) {
	files, err := filepath.Glob("*.go")
	if err != nil {
		t.Fatal(err)
	}
	creating := map[string]bool{"AuthenticateExternalIdentity": true, "CompleteOTPAuthentication": true}
	found := 0
	fset := token.NewFileSet()
	for _, name := range files {
		if strings.HasSuffix(name, "_test.go") {
			continue
		}
		source, err := os.ReadFile(name)
		if err != nil {
			t.Fatal(err)
		}
		file, err := parser.ParseFile(fset, name, source, 0)
		if err != nil {
			t.Fatal(err)
		}
		ast.Inspect(file, func(node ast.Node) bool {
			call, ok := node.(*ast.CallExpr)
			if !ok {
				return true
			}
			selector, ok := call.Fun.(*ast.SelectorExpr)
			if !ok || !creating[selector.Sel.Name] || len(call.Args) == 0 {
				return true
			}
			found++
			ctxCall, ok := call.Args[0].(*ast.CallExpr)
			ctxFun, _ := func() (*ast.SelectorExpr, bool) {
				if !ok {
					return nil, false
				}
				fun, isSelector := ctxCall.Fun.(*ast.SelectorExpr)
				return fun, isSelector
			}()
			if ctxFun == nil || ctxFun.Sel.Name != "signupContext" {
				t.Errorf("%s: %s is called without s.signupContext(r) — it would create accounts while sign-ups are paused",
					fset.Position(call.Pos()), selector.Sel.Name)
			}
			return true
		})
	}
	// OAuth (Google, GitHub and native all finish in one place), phone, wallet.
	if found != 3 {
		t.Fatalf("found %d account-creating calls, want 3 — decide the new one and update this count", found)
	}
}
