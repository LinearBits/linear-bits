package auth

import (
	"context"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/alexedwards/scs/v2"
	"golang.org/x/crypto/bcrypt"
)

// A password hash only proves the caller chose it at signup, and signup accepts
// any self-asserted address. Promoting on login therefore handed platform admin
// to whoever registered PLATFORM_ADMIN_EMAIL first — which is anyone, whenever
// PLATFORM_ADMIN_PASSWORD is unset and boot skipped creating the row.
func TestPasswordLoginNeverPromotesPlatformAdmin(t *testing.T) {
	t.Setenv("PLATFORM_ADMIN_EMAIL", "admin@linearbits.com")
	passwordLoginByIP = newKeyedLimiter(30, 15*time.Minute)
	passwordLoginByIPAndID = newKeyedLimiter(10, 15*time.Minute)

	hash, err := bcrypt.GenerateFromPassword([]byte("squatted-password"), bcryptCost)
	if err != nil {
		t.Fatal(err)
	}
	store := newMockAuthStore()
	squatter := &identitykit.Profile{ID: "profile-squatter", Email: "admin@linearbits.com", DisplayName: "Not Ops"}
	store.byEmail["admin@linearbits.com"] = squatter
	store.byID["profile-squatter"] = squatter
	store.hashes["admin@linearbits.com"] = string(hash)

	manager := scs.New()
	manager.Cookie.Name = "linear_pad_session"
	handler := &Handler{profiles: store, sessions: manager}
	mux := http.NewServeMux()
	handler.Register(mux)
	wrapped := handler.SessionMiddleware(mux)

	login := httptest.NewRequest(http.MethodPost, "/api/auth/login",
		strings.NewReader(`{"identifier":"admin@linearbits.com","password":"squatted-password"}`))
	login.RemoteAddr = "192.0.2.30:3333"
	response := httptest.NewRecorder()
	wrapped.ServeHTTP(response, login)

	if response.Code != http.StatusOK {
		t.Fatalf("login status = %d, body = %s", response.Code, response.Body.String())
	}
	if len(store.adminSet) != 0 {
		t.Fatalf("password login promoted platform admin for %v", store.adminSet)
	}
}

// The capability itself must survive for the OAuth callbacks, which do have a
// provider's word that the address belongs to the caller.
func TestMaybePromotePlatformAdminStillPromotesMatchingEmail(t *testing.T) {
	t.Setenv("PLATFORM_ADMIN_EMAIL", "admin@linearbits.com")
	store := newMockAuthStore()
	handler := &Handler{profiles: store}

	handler.maybePromotePlatformAdmin(context.Background(), "Admin@LinearBits.com")
	if len(store.adminSet) != 1 || store.adminSet[0] != "admin@linearbits.com" {
		t.Fatalf("adminSet = %v, want one normalized promotion", store.adminSet)
	}

	handler.maybePromotePlatformAdmin(context.Background(), "someone@example.com")
	if len(store.adminSet) != 1 {
		t.Fatalf("non-matching email promoted: %v", store.adminSet)
	}
}

// fixedGoogleProvider and fixedGitHubProvider hand the callback exactly the
// identity a test wants the provider to vouch for.
type fixedGoogleProvider struct{ identity GoogleIdentity }

func (*fixedGoogleProvider) Enabled() bool { return true }
func (*fixedGoogleProvider) AuthorizationURL(string, string, string) string {
	return "https://accounts.google.test/authorize"
}
func (p *fixedGoogleProvider) Exchange(context.Context, string, string) (*GoogleIdentity, error) {
	identity := p.identity
	return &identity, nil
}

type fixedGitHubProvider struct{ identity GitHubIdentity }

func (*fixedGitHubProvider) Enabled() bool { return true }
func (*fixedGitHubProvider) AuthorizationURL(string, string) string {
	return "https://github.test/authorize"
}
func (p *fixedGitHubProvider) Exchange(context.Context, string, string) (*GitHubIdentity, error) {
	identity := p.identity
	return &identity, nil
}

// adminPromotionCallback finishes a provider round trip for a visitor already
// signed in as `signedIn`. The provider vouches for providerEmail, and the
// repository answers the way resolveIdentityTx does when the identity is new:
// it links the provider to the signed-in profile and returns that profile
// unchanged, whatever address the profile itself carries.
func adminPromotionCallback(t *testing.T, provider string, signedIn *identitykit.Profile, providerEmail string, emailVerified bool) *nativeTestStore {
	t.Helper()
	t.Setenv("PLATFORM_ADMIN_EMAIL", "admin@linearbits.com")
	t.Setenv("APP_URL", "https://learn.example.test")

	store := newNativeTestStore()
	store.byID[signedIn.ID] = signedIn
	if signedIn.Email != "" {
		store.byEmail[strings.ToLower(signedIn.Email)] = signedIn
	}
	store.authenticated = signedIn

	h, _ := nativeExchangeHandler(store)
	h.oauthCipher = newOAuthStateCipher("test-secret")
	h.google = &fixedGoogleProvider{identity: GoogleIdentity{Subject: "google-sub", Email: providerEmail, EmailVerified: emailVerified, Nonce: "nonce"}}
	h.github = &fixedGitHubProvider{identity: GitHubIdentity{Subject: "github-sub", Email: providerEmail, EmailVerified: emailVerified}}
	upstreamState := strings.Repeat("u", 43)
	verifier, err := h.oauthCipher.Encrypt("upstream-verifier", upstreamState)
	if err != nil {
		t.Fatal(err)
	}
	store.oauthState = OAuthState{
		Provider: provider, ProfileID: signedIn.ID, SessionBindingHash: hashAuthToken("binding"),
		PKCEVerifierEnc: verifier, NonceHash: hashAuthToken("nonce"),
		ReturnOrigin: "https://learn.example.test", ReturnTo: "/",
	}
	ctx, err := h.sessions.Load(context.Background(), "")
	if err != nil {
		t.Fatal(err)
	}
	h.sessions.Put(ctx, sessionProfileKey, signedIn.ID)
	h.sessions.Put(ctx, sessionEpochKey, store.epoch)
	h.sessions.Put(ctx, oauthBindingKey, "binding")

	query := url.Values{"state": {upstreamState}, "code": {"upstream-code"}}
	r := httptest.NewRequest(http.MethodGet, "/api/auth/"+provider+"/callback?"+query.Encode(), nil).WithContext(ctx)
	w := httptest.NewRecorder()
	if provider == "google" {
		h.handleGoogleCallback(w, r)
	} else {
		h.handleGitHubCallback(w, r)
	}
	// A callback that bailed out early would make every "not promoted" case
	// pass for the wrong reason.
	if location := w.Header().Get("Location"); !strings.Contains(location, "auth=success") {
		t.Fatalf("%s callback did not complete sign-in: %q", provider, location)
	}
	return store
}

// Promotion is keyed on the address the PROVIDER verified. The profile's own
// email is self-asserted for password accounts, so trusting it let anyone who
// registered PLATFORM_ADMIN_EMAIL (while no profile owned it) link a Google or
// GitHub account of their own and be promoted to owner.
func TestOAuthCallbackPromotesPlatformAdminOnlyOnProviderVerifiedEmail(t *testing.T) {
	const adminEmail = "admin@linearbits.com"
	for _, tc := range []struct {
		name          string
		profileEmail  string
		providerEmail string
		verified      bool
		wantPromoted  bool
	}{
		{"squatter links a provider with a different verified email", adminEmail, "attacker@gmail.test", true, false},
		{"squatter links a provider whose claim of the admin address is unverified", adminEmail, adminEmail, false, false},
		{"provider verifies the admin address but the signed-in profile holds another", "someone@example.test", adminEmail, true, false},
		{"admin signs in with a provider that verified the address", adminEmail, "Admin@LinearBits.com", true, true},
	} {
		for _, provider := range []string{"google", "github"} {
			t.Run(provider+"/"+tc.name, func(t *testing.T) {
				signedIn := &identitykit.Profile{ID: "profile-signed-in", Email: tc.profileEmail, AccountStatus: "active"}
				store := adminPromotionCallback(t, provider, signedIn, tc.providerEmail, tc.verified)
				if tc.wantPromoted {
					if len(store.adminSet) != 1 || store.adminSet[0] != adminEmail {
						t.Fatalf("adminSet = %v, want one promotion of %s", store.adminSet, adminEmail)
					}
					return
				}
				if len(store.adminSet) != 0 {
					t.Fatalf("promoted %v although the provider verified %q (verified=%v) and the profile holds %q",
						store.adminSet, tc.providerEmail, tc.verified, tc.profileEmail)
				}
			})
		}
	}
}
