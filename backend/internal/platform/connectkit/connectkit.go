// Package connectkit is the OAuth half of a member's connection to a third
// party (Google Calendar today): the client built from the deployment's
// settings, the PKCE and state round trip, sealed credentials, refresh and
// revocation. It knows nothing about what a connection is for. A domain keeps
// its own rows, routes and API calls, and describes the third party with a
// Provider.
package connectkit

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
	"unicode"

	"golang.org/x/oauth2"

	sharedcrypto "github.com/LinearBits/linear-bits/shared/crypto"
	"github.com/LinearBits/linear-bits/shared/egress"
)

const (
	// StateTTL is how long a member has to finish the consent screen.
	StateTTL = 10 * time.Minute

	httpTimeout      = 10 * time.Second
	stateBytes       = 32
	maxReturnPathLen = 512
)

var (
	// ErrReauth means the third party refused the member's grant: it was
	// revoked or expired, and only the member connecting again fixes it.
	ErrReauth = errors.New("connection access was revoked or expired")
	// ErrUnavailable means the third party could not be reached or is
	// throttling; the same call can succeed later.
	ErrUnavailable = errors.New("connection provider unavailable")
)

// Provider describes a third party's OAuth client.
type Provider struct {
	ID           string
	Endpoint     oauth2.Endpoint
	RevokeURL    string // empty when the provider has no revocation endpoint
	ClientID     string
	ClientSecret string
	Scopes       []string
	// AuthParams are extra consent-screen parameters, such as the ones that
	// make a provider return a refresh token.
	AuthParams map[string]string
}

// Origins are the deployment's public addresses and cookie policy.
type Origins struct {
	CookieCrossSite bool
	APIURL          string
	AppURL          string
}

// Client runs the OAuth flow for one Provider.
type Client struct {
	provider Provider
	config   oauth2.Config
}

// NewClient is nil when the deployment cannot connect the provider: its client
// id or secret is unset, or the API and app origins are not trusted. A
// COOKIE_CROSS_SITE deployment cannot bind the callback to the session cookie,
// so it gets no client either.
func NewClient(p Provider, origins Origins, callbackPath string) *Client {
	if origins.CookieCrossSite || p.ClientID == "" || p.ClientSecret == "" {
		return nil
	}
	apiBase, ok := TrustedOrigin(origins.APIURL)
	if !ok {
		return nil
	}
	if _, ok := TrustedOrigin(origins.AppURL); !ok {
		return nil
	}
	return &Client{provider: p, config: oauth2.Config{
		ClientID:     p.ClientID,
		ClientSecret: p.ClientSecret,
		Endpoint:     p.Endpoint,
		RedirectURL:  apiBase + callbackPath,
		Scopes:       p.Scopes,
	}}
}

// AuthURL is the consent screen for a state and PKCE verifier.
func (c *Client) AuthURL(state, verifier string) string {
	opts := []oauth2.AuthCodeOption{oauth2.S256ChallengeOption(verifier)}
	for key, value := range c.provider.AuthParams {
		opts = append(opts, oauth2.SetAuthURLParam(key, value))
	}
	return c.config.AuthCodeURL(state, opts...)
}

// Exchange trades an authorization code for a credential and the scopes the
// member granted. A grant without a refresh token cannot sync later, so it is
// an error.
func (c *Client) Exchange(ctx context.Context, code, verifier string) (Credential, []string, error) {
	tok, err := c.config.Exchange(oauthContext(ctx), code, oauth2.VerifierOption(verifier))
	if err != nil {
		return Credential{}, nil, err
	}
	if tok.AccessToken == "" || tok.RefreshToken == "" {
		return Credential{}, nil, errors.New("connection grant has no offline access")
	}
	scope, _ := tok.Extra("scope").(string)
	return credentialOf(tok), strings.Fields(scope), nil
}

// GrantsAll reports whether granted holds every scope the provider asks for.
func (c *Client) GrantsAll(granted []string) bool {
	have := make(map[string]bool, len(granted))
	for _, s := range granted {
		have[s] = true
	}
	for _, s := range c.provider.Scopes {
		if !have[s] {
			return false
		}
	}
	return true
}

// Refresh returns a credential whose access token is usable, and whether it
// differs from the one given and so has to be stored.
func (c *Client) Refresh(ctx context.Context, cred Credential) (Credential, bool, error) {
	current := &oauth2.Token{AccessToken: cred.AccessToken, RefreshToken: cred.RefreshToken, Expiry: cred.Expiry, TokenType: "Bearer"}
	if current.Valid() {
		return cred, false, nil
	}
	fresh, err := c.config.TokenSource(oauthContext(ctx), current).Token()
	if err != nil {
		var re *oauth2.RetrieveError
		if errors.As(err, &re) && grantRefused(re) {
			return Credential{}, false, ErrReauth
		}
		return Credential{}, false, ErrUnavailable
	}
	next := credentialOf(fresh)
	if next.RefreshToken == "" {
		next.RefreshToken = cred.RefreshToken
	}
	return next, true, nil
}

// grantRefused reports a refresh refused for this member's grant.
// invalid_client and unauthorized_client (401) are this deployment's OAuth
// client being wrong: marking every member for reconnect on a rotated secret
// left them all disconnected after the config was fixed.
func grantRefused(re *oauth2.RetrieveError) bool {
	switch re.ErrorCode {
	case "invalid_grant":
		return true
	case "invalid_client", "unauthorized_client":
		return false
	}
	return re.Response != nil && re.Response.StatusCode == http.StatusUnauthorized
}

// Revoke withdraws the grant at the provider. Best effort: a failure only
// leaves a grant the member can remove in their account settings there.
func (p Provider) Revoke(ctx context.Context, cred Credential) {
	token := cred.RefreshToken
	if token == "" {
		token = cred.AccessToken
	}
	if token == "" || p.RevokeURL == "" {
		return
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, p.RevokeURL,
		strings.NewReader(url.Values{"token": {token}}.Encode()))
	if err != nil {
		return
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	if resp, err := httpClient.Do(req); err == nil {
		resp.Body.Close()
	}
}

// Credential is a member's tokens. It is only ever stored sealed.
type Credential struct {
	AccessToken  string    `json:"accessToken"`
	RefreshToken string    `json:"refreshToken"`
	Expiry       time.Time `json:"expiry"`
}

func credentialOf(tok *oauth2.Token) Credential {
	return Credential{AccessToken: tok.AccessToken, RefreshToken: tok.RefreshToken, Expiry: tok.Expiry}
}

// Seal encrypts the credential under scope, which names the row it belongs to.
func (c Credential) Seal(scope string) ([]byte, error) {
	raw, err := json.Marshal(c) //nolint:gosec // G117: encrypted below, never stored or sent in the clear
	if err != nil {
		return nil, err
	}
	return sharedcrypto.EncryptSecretScoped(string(raw), scope)
}

// OpenCredential decrypts what Seal wrote under the same scope.
func OpenCredential(sealed []byte, scope string) (Credential, error) {
	var cred Credential
	plain, err := sharedcrypto.DecryptSecretScoped(sealed, scope)
	if err != nil {
		return cred, err
	}
	if err := json.Unmarshal([]byte(plain), &cred); err != nil {
		return Credential{}, errors.New("stored connection credential invalid")
	}
	return cred, nil
}

// statePattern matches NewState: 32 bytes as base64url.
var statePattern = regexp.MustCompile(`^[A-Za-z0-9_-]{43}$`)

// NewState is a random single-use OAuth state. Only its StateHash is stored.
func NewState() (string, error) {
	b := make([]byte, stateBytes)
	if _, err := io.ReadFull(rand.Reader, b); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(b), nil
}

func ValidState(state string) bool { return statePattern.MatchString(state) }

func StateHash(state string) []byte {
	sum := sha256.Sum256([]byte(state))
	return sum[:]
}

// TrustedOrigin accepts an https origin (or http on loopback) with no path,
// query, fragment or credentials, and returns it normalized.
func TrustedOrigin(raw string) (string, bool) {
	parsed, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || parsed.User != nil || parsed.Hostname() == "" || parsed.RawQuery != "" ||
		parsed.Fragment != "" || (parsed.Path != "" && parsed.Path != "/") {
		return "", false
	}
	ip := net.ParseIP(parsed.Hostname())
	localHTTP := parsed.Scheme == "http" && (parsed.Hostname() == "localhost" || (ip != nil && ip.IsLoopback()))
	if parsed.Scheme != "https" && !localHTTP {
		return "", false
	}
	return parsed.Scheme + "://" + parsed.Host, true
}

// SafeReturnPath keeps an app-relative path and its #fragment for the redirect
// after connecting; anything else becomes fallback.
func SafeReturnPath(raw, fallback string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" || len(raw) > maxReturnPathLen || !strings.HasPrefix(raw, "/") || strings.HasPrefix(raw, "//") ||
		strings.ContainsAny(raw, "\\") || strings.IndexFunc(raw, unicode.IsControl) >= 0 {
		return fallback
	}
	parsed, err := url.Parse(raw)
	if err != nil || parsed.Scheme != "" || parsed.Host != "" || parsed.User != nil {
		return fallback
	}
	out := parsed.EscapedPath()
	if parsed.Fragment != "" {
		out += "#" + parsed.EscapedFragment()
	}
	return out
}

var httpClient = func() *http.Client {
	tr := http.DefaultTransport.(*http.Transport).Clone()
	tr.MaxIdleConnsPerHost = 16
	return egress.NewClient(egress.Options{
		Name:       "connectkit",
		Timeout:    httpTimeout,
		NoRedirect: true,
		Transport:  tr,
	})
}()

// HTTPClient is the pooled client for provider calls. It never follows a
// redirect, so a bearer token is not replayed to another address.
func HTTPClient() *http.Client { return httpClient }

func oauthContext(ctx context.Context) context.Context {
	return context.WithValue(ctx, oauth2.HTTPClient, httpClient)
}
