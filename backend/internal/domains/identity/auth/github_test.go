package auth

import (
	"net/url"
	"strings"
	"testing"
)

func TestOAuthStateSecretNeverUsesGitHubSecretInProduction(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	t.Setenv("GO_ENV", "")
	t.Setenv("ENVIRONMENT", "")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
	t.Setenv("OAUTH_STATE_SECRET", "")
	if got := oauthStateSecret("gh-secret"); got != "" {
		t.Fatalf("production fallback = %q, want empty", got)
	}
	t.Setenv("OAUTH_STATE_SECRET", "dedicated-secret")
	if got := oauthStateSecret("gh-secret"); got != "dedicated-secret" {
		t.Fatalf("dedicated secret = %q", got)
	}
}

// A production deploy with provider credentials but no OAUTH_STATE_SECRET
// builds no state cipher, so both providers report off. That has to be named at
// boot rather than discovered when the sign-in buttons are gone.
func TestProvidersMissingStateCipherAreNamed(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	t.Setenv("GO_ENV", "")
	t.Setenv("ENVIRONMENT", "")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
	t.Setenv("OAUTH_STATE_SECRET", "")
	t.Setenv("API_PUBLIC_URL", "https://api.example.com")
	t.Setenv("GOOGLE_CLIENT_ID", "google-client")
	t.Setenv("GOOGLE_CLIENT_SECRET", "google-secret")
	t.Setenv("GOOGLE_AUTH_REDIRECT_URL", "")
	t.Setenv("GITHUB_CLIENT_ID", "github-client")
	t.Setenv("GITHUB_CLIENT_SECRET", "github-secret")
	t.Setenv("GITHUB_AUTH_REDIRECT_URL", "")

	handler, err := NewHandler(newMockAuthStore(), "", nil)
	if err != nil {
		t.Fatal(err)
	}
	defer handler.Close()
	if handler.oauthCipher != nil {
		t.Fatal("production built a state cipher from a provider client secret")
	}
	if got := strings.Join(providersMissingStateCipher(handler.google, handler.github, handler.oauthCipher), ","); got != "google,github" {
		t.Fatalf("disabled providers = %q, want google,github", got)
	}

	t.Setenv("OAUTH_STATE_SECRET", "dedicated-secret")
	sealed, err := NewHandler(newMockAuthStore(), "", nil)
	if err != nil {
		t.Fatal(err)
	}
	defer sealed.Close()
	if got := providersMissingStateCipher(sealed.google, sealed.github, sealed.oauthCipher); len(got) != 0 {
		t.Fatalf("disabled providers with a state secret = %v", got)
	}
	if got := providersMissingStateCipher(nil, nil, nil); len(got) != 0 {
		t.Fatalf("unconfigured providers reported as disabled: %v", got)
	}
}

func TestGitHubRedirectURLFromAPIPublicURL(t *testing.T) {
	t.Setenv("GITHUB_CLIENT_ID", "client")
	t.Setenv("GITHUB_CLIENT_SECRET", "secret")
	t.Setenv("GITHUB_AUTH_REDIRECT_URL", "")
	t.Setenv("API_PUBLIC_URL", "http://localhost:8070")
	provider := newGitHubProviderFromEnv()
	if provider == nil || !provider.Enabled() {
		t.Fatal("expected GitHub provider from API_PUBLIC_URL")
	}
	authURL := provider.AuthorizationURL("state-token-value-with-enough-entropy-xx", "verifier-token-value-with-enough-entropy-xxxxxxxx")
	parsed, err := url.Parse(authURL)
	if err != nil {
		t.Fatal(err)
	}
	if parsed.Host != "github.com" || !strings.Contains(parsed.Path, "/login/oauth/authorize") {
		t.Fatalf("unexpected authorize URL: %s", authURL)
	}
	query := parsed.Query()
	if query.Get("client_id") != "client" {
		t.Fatalf("client_id = %q", query.Get("client_id"))
	}
	if query.Get("code_challenge") == "" || query.Get("code_challenge_method") != "S256" {
		t.Fatalf("missing PKCE params: %s", parsed.RawQuery)
	}
	if !strings.Contains(query.Get("scope"), "user:email") {
		t.Fatalf("scope missing user:email: %q", query.Get("scope"))
	}
}

func TestGitHubRedirectURLRequiresCompleteConfig(t *testing.T) {
	t.Setenv("GITHUB_CLIENT_ID", "client")
	t.Setenv("GITHUB_CLIENT_SECRET", "secret")
	t.Setenv("GITHUB_AUTH_REDIRECT_URL", "")
	t.Setenv("API_PUBLIC_URL", "")
	if provider := newGitHubProviderFromEnv(); provider != nil {
		t.Fatal("expected GitHub disabled without redirect URL")
	}
}
