package auth

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"
	"unicode"

	"github.com/coreos/go-oidc/v3/oidc"
	"golang.org/x/oauth2"
	"golang.org/x/sync/singleflight"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/shared/egress"
)

const googleIssuer = "https://accounts.google.com"

// googleDiscoveryTimeout bounds the shared OIDC discovery fetch, which runs
// detached from any one request's context.
const googleDiscoveryTimeout = 10 * time.Second

type GoogleIdentity struct {
	Subject       string
	Email         string
	EmailVerified bool
	DisplayName   string
	Picture       string
	HostedDomain  string
	Nonce         string
}

type GoogleProvider interface {
	Enabled() bool
	AuthorizationURL(state, nonce, verifier string) string
	Exchange(context.Context, string, string) (*GoogleIdentity, error)
}

type googleOIDCProvider struct {
	clientID    string
	redirectURL string
	oauth       oauth2.Config
	httpClient  *http.Client
	mu          sync.Mutex
	verifier    *oidc.IDTokenVerifier
	// verifierLoad collapses concurrent first-use discovery fetches into one.
	verifierLoad singleflight.Group
	// loadVerifier replaces the discovery fetch in tests.
	loadVerifier func(context.Context) (*oidc.IDTokenVerifier, error)
}

var googleHTTPClient = egress.NewClient(egress.Options{
	Name:       "oauth_google",
	Timeout:    12 * time.Second,
	NoRedirect: true,
})

func newGoogleProviderFromEnv() (GoogleProvider, *oauthStateCipher) {
	oauth := config.LoadOAuth()
	clientID, clientSecret, explicitRedirect := oauth.GoogleClientID, oauth.GoogleClientSecret, oauth.GoogleRedirectURL
	redirectURL := googleRedirectURL()
	missing := missingGoogleConfiguration(clientID, clientSecret, redirectURL, explicitRedirect)
	configured := clientID != "" || clientSecret != "" || explicitRedirect != ""
	if len(missing) != 0 {
		if configured {
			slog.Warn("auth: Google sign-in disabled due to incomplete configuration", "missing", strings.Join(missing, ","))
		}
		return nil, nil
	}
	provider := &googleOIDCProvider{
		clientID: clientID, redirectURL: redirectURL, httpClient: googleHTTPClient,
		oauth: oauth2.Config{
			ClientID: clientID, ClientSecret: clientSecret, RedirectURL: redirectURL,
			//nolint:gosec // G101: public Google OAuth endpoints, not credentials.
			Endpoint: oauth2.Endpoint{
				AuthURL:  "https://accounts.google.com/o/oauth2/v2/auth",
				TokenURL: "https://oauth2.googleapis.com/token",
			},
			Scopes: []string{oidc.ScopeOpenID, "email", "profile"},
		},
	}
	return provider, newOAuthStateCipher(oauthStateSecret(clientSecret))
}

// oauthStateSecret prefers a dedicated OAUTH_STATE_SECRET. Production never
// falls back to a provider client secret — rotating GitHub/Google secrets
// must not decrypt in-flight OAuth state, and those values are not ours to reuse.
func oauthStateSecret(fallback string) string {
	if secret := config.LoadOAuth().StateSecret; secret != "" {
		return secret
	}
	if config.IsProduction() {
		return ""
	}
	return strings.TrimSpace(fallback)
}

func missingGoogleConfiguration(clientID, clientSecret, redirectURL, explicitRedirect string) []string {
	missing := make([]string, 0, 3)
	if clientID == "" {
		missing = append(missing, "GOOGLE_CLIENT_ID")
	}
	if clientSecret == "" {
		missing = append(missing, "GOOGLE_CLIENT_SECRET")
	}
	if redirectURL == "" {
		if explicitRedirect != "" {
			missing = append(missing, "GOOGLE_AUTH_REDIRECT_URL")
		} else {
			missing = append(missing, "API_PUBLIC_URL")
		}
	}
	return missing
}

func (p *googleOIDCProvider) Enabled() bool {
	return p != nil && p.clientID != "" && p.redirectURL != ""
}

func (p *googleOIDCProvider) AuthorizationURL(state, nonce, verifier string) string {
	return p.oauth.AuthCodeURL(
		state,
		oauth2.S256ChallengeOption(verifier),
		oauth2.SetAuthURLParam("nonce", nonce),
		oauth2.SetAuthURLParam("prompt", "select_account"),
	)
}

func (p *googleOIDCProvider) Exchange(ctx context.Context, code, verifier string) (*GoogleIdentity, error) {
	ctx = context.WithValue(ctx, oauth2.HTTPClient, p.httpClient)
	token, err := p.oauth.Exchange(ctx, code, oauth2.VerifierOption(verifier))
	if err != nil {
		return nil, fmt.Errorf("exchange Google authorization code: %w", err)
	}
	rawIDToken, ok := token.Extra("id_token").(string)
	if !ok || rawIDToken == "" {
		return nil, fmt.Errorf("identity token response omitted id_token")
	}
	verifierInstance, err := p.idTokenVerifier(ctx)
	if err != nil {
		return nil, err
	}
	verified, err := verifierInstance.Verify(ctx, rawIDToken)
	if err != nil {
		return nil, fmt.Errorf("verify Google ID token: %w", err)
	}
	var claims struct {
		Subject         string `json:"sub"`
		Email           string `json:"email"`
		EmailVerified   bool   `json:"email_verified"`
		Name            string `json:"name"`
		Picture         string `json:"picture"`
		HostedDomain    string `json:"hd"`
		Nonce           string `json:"nonce"`
		AuthorizedParty string `json:"azp"`
	}
	if err := verified.Claims(&claims); err != nil {
		return nil, fmt.Errorf("decode Google ID token: %w", err)
	}
	if err := validateOIDCAuthorizedParty(p.clientID, claims.AuthorizedParty, verified.Audience); err != nil {
		return nil, err
	}
	if strings.TrimSpace(claims.Subject) == "" {
		return nil, fmt.Errorf("identity token omitted subject")
	}
	return &GoogleIdentity{
		Subject: claims.Subject, Email: strings.ToLower(strings.TrimSpace(claims.Email)),
		EmailVerified: claims.EmailVerified, DisplayName: strings.TrimSpace(claims.Name),
		Picture: strings.TrimSpace(claims.Picture), HostedDomain: strings.ToLower(strings.TrimSpace(claims.HostedDomain)),
		Nonce: claims.Nonce,
	}, nil
}

func validateOIDCAuthorizedParty(clientID, authorizedParty string, audience []string) error {
	if authorizedParty != "" && authorizedParty != clientID {
		return fmt.Errorf("identity token authorized party mismatch")
	}
	if len(audience) > 1 && authorizedParty == "" {
		return fmt.Errorf("identity token omitted authorized party for multiple audiences")
	}
	return nil
}

func (p *googleOIDCProvider) idTokenVerifier(ctx context.Context) (*oidc.IDTokenVerifier, error) {
	p.mu.Lock()
	cached := p.verifier
	p.mu.Unlock()
	if cached != nil {
		return cached, nil
	}
	// One discovery fetch at a time, outside the lock and on its own deadline:
	// concurrent callbacks share it, a caller that gives up does not cancel it
	// for the others, and a failure is not cached, so the next sign-in retries.
	result := p.verifierLoad.DoChan("google", func() (any, error) {
		p.mu.Lock()
		cached := p.verifier
		p.mu.Unlock()
		if cached != nil {
			return cached, nil
		}
		loadCtx, cancel := context.WithTimeout(context.Background(), googleDiscoveryTimeout)
		defer cancel()
		verifier, err := p.fetchVerifier(loadCtx)
		if err != nil {
			return nil, err
		}
		p.mu.Lock()
		p.verifier = verifier
		p.mu.Unlock()
		return verifier, nil
	})
	select {
	case loaded := <-result:
		if loaded.Err != nil {
			return nil, loaded.Err
		}
		return loaded.Val.(*oidc.IDTokenVerifier), nil
	case <-ctx.Done():
		return nil, fmt.Errorf("load Google OIDC metadata: %w", ctx.Err())
	}
}

func (p *googleOIDCProvider) fetchVerifier(ctx context.Context) (*oidc.IDTokenVerifier, error) {
	if p.loadVerifier != nil {
		return p.loadVerifier(ctx)
	}
	provider, err := oidc.NewProvider(oidc.ClientContext(ctx, p.httpClient), googleIssuer)
	if err != nil {
		return nil, fmt.Errorf("load Google OIDC metadata: %w", err)
	}
	return provider.Verifier(&oidc.Config{ClientID: p.clientID}), nil
}

type oauthStateCipher struct {
	aead cipher.AEAD
}

func newOAuthStateCipher(secret string) *oauthStateCipher {
	secret = strings.TrimSpace(secret)
	if secret == "" {
		return nil
	}
	key := sha256.Sum256([]byte("linear-pad/google-oauth-state/v1\x00" + secret))
	block, err := aes.NewCipher(key[:])
	if err != nil {
		return nil
	}
	aead, err := cipher.NewGCM(block)
	if err != nil {
		return nil
	}
	return &oauthStateCipher{aead: aead}
}

func (c *oauthStateCipher) Encrypt(plaintext, state string) ([]byte, error) {
	if c == nil || c.aead == nil {
		return nil, fmt.Errorf("OAuth state encryption unavailable")
	}
	nonce := make([]byte, c.aead.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return nil, err
	}
	return c.aead.Seal(nonce, nonce, []byte(plaintext), []byte(state)), nil
}

func (c *oauthStateCipher) Decrypt(ciphertext []byte, state string) (string, error) {
	if c == nil || c.aead == nil || len(ciphertext) < c.aead.NonceSize()+c.aead.Overhead() {
		return "", fmt.Errorf("invalid OAuth state ciphertext")
	}
	nonceSize := c.aead.NonceSize()
	plaintext, err := c.aead.Open(nil, ciphertext[:nonceSize], ciphertext[nonceSize:], []byte(state))
	if err != nil {
		return "", fmt.Errorf("decrypt OAuth state: %w", err)
	}
	return string(plaintext), nil
}

func randomURLToken(size int) (string, error) {
	data := make([]byte, size)
	if _, err := io.ReadFull(rand.Reader, data); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(data), nil
}

func hashAuthToken(raw string) []byte {
	sum := sha256.Sum256([]byte(raw))
	return sum[:]
}

func googleRedirectURL() string {
	if explicit := config.LoadOAuth().GoogleRedirectURL; explicit != "" {
		if parsed, ok := parseWebOriginOrURL(explicit, true); ok {
			return parsed
		}
		return ""
	}
	origin, ok := parseWebOriginOrURL(config.LoadOrigins().APIPublicURL, false)
	if !ok {
		return ""
	}
	return strings.TrimRight(origin, "/") + "/api/auth/google/callback"
}

func parseWebOriginOrURL(raw string, allowPath bool) (string, bool) {
	if strings.IndexFunc(raw, unicode.IsControl) >= 0 {
		return "", false
	}
	parsed, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || parsed.User != nil || parsed.Host == "" || parsed.RawQuery != "" || parsed.Fragment != "" {
		return "", false
	}
	localHTTP := parsed.Scheme == "http" && (parsed.Hostname() == "localhost" || isLoopbackHost(parsed.Hostname()))
	if parsed.Scheme != "https" && !localHTTP {
		return "", false
	}
	if !allowPath && parsed.Path != "" && parsed.Path != "/" {
		return "", false
	}
	if allowPath && !strings.HasPrefix(parsed.Path, "/") {
		return "", false
	}
	if !allowPath {
		return parsed.Scheme + "://" + parsed.Host, true
	}
	return parsed.String(), true
}

func isLoopbackHost(host string) bool {
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}

func safeReturnTo(raw string) (string, bool) {
	if strings.IndexFunc(raw, unicode.IsControl) >= 0 {
		return "", false
	}
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return "/", true
	}
	if len(raw) > 2048 || !strings.HasPrefix(raw, "/") || strings.HasPrefix(raw, "//") || strings.Contains(raw, "\\") || strings.IndexFunc(raw, unicode.IsControl) >= 0 {
		return "", false
	}
	parsed, err := url.Parse(raw)
	if err != nil || parsed.IsAbs() || parsed.Host != "" || parsed.User != nil || parsed.Opaque != "" || !strings.HasPrefix(parsed.Path, "/") || strings.HasPrefix(parsed.Path, "//") || strings.Contains(parsed.Path, "\\") {
		return "", false
	}
	if strings.IndexFunc(parsed.Path, unicode.IsControl) >= 0 {
		return "", false
	}
	return parsed.String(), true
}

func allowedReturnOrigin(origins config.Origins, requested string) (string, bool) {
	allowed := make(map[string]struct{})
	appOrigin, appOK := parseWebOriginOrURL(origins.AppURL, false)
	if appOK {
		allowed[appOrigin] = struct{}{}
	}
	for _, candidate := range strings.Split(origins.AllowedOrigins, ",") {
		if origin, ok := parseWebOriginOrURL(candidate, false); ok {
			allowed[origin] = struct{}{}
		}
	}
	requested = strings.TrimSpace(requested)
	if requested == "" {
		return appOrigin, appOK
	}
	origin, ok := parseWebOriginOrURL(requested, false)
	if !ok {
		return "", false
	}
	_, ok = allowed[origin]
	return origin, ok
}
