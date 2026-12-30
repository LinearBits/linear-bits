package auth

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"golang.org/x/oauth2"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/shared/egress"
)

const (
	githubUserAPIURL   = "https://api.github.com/user"
	githubEmailsAPIURL = "https://api.github.com/user/emails"
	githubAPIAccept    = "application/vnd.github+json"
	githubUserAgent    = "linear-pad-auth"
)

type GitHubIdentity struct {
	Subject       string
	Email         string
	EmailVerified bool
	DisplayName   string
	Login         string
	Picture       string
}

type GitHubProvider interface {
	Enabled() bool
	AuthorizationURL(state, verifier string) string
	Exchange(context.Context, string, string) (*GitHubIdentity, error)
}

type githubOAuthProvider struct {
	clientID    string
	redirectURL string
	oauth       oauth2.Config
	httpClient  *http.Client
}

var githubHTTPClient = egress.NewClient(egress.Options{
	Name:       "oauth_github",
	Timeout:    12 * time.Second,
	NoRedirect: true,
})

func newGitHubProviderFromEnv() GitHubProvider {
	oauth := config.LoadOAuth()
	clientID, clientSecret, explicitRedirect := oauth.GitHubClientID, oauth.GitHubClientSecret, oauth.GitHubRedirectURL
	redirectURL := githubRedirectURL()
	missing := missingGitHubConfiguration(clientID, clientSecret, redirectURL, explicitRedirect)
	configured := clientID != "" || clientSecret != "" || explicitRedirect != ""
	if len(missing) != 0 {
		if configured {
			slog.Warn("auth: GitHub sign-in disabled due to incomplete configuration", "missing", strings.Join(missing, ","))
		}
		return nil
	}
	return &githubOAuthProvider{
		clientID: clientID, redirectURL: redirectURL,
		httpClient: githubHTTPClient,
		oauth: oauth2.Config{
			ClientID: clientID, ClientSecret: clientSecret, RedirectURL: redirectURL,
			//nolint:gosec // G101: public GitHub OAuth endpoints, not credentials.
			Endpoint: oauth2.Endpoint{
				AuthURL:  "https://github.com/login/oauth/authorize",
				TokenURL: "https://github.com/login/oauth/access_token",
			},
			Scopes: []string{"read:user", "user:email"},
		},
	}
}

func missingGitHubConfiguration(clientID, clientSecret, redirectURL, explicitRedirect string) []string {
	missing := make([]string, 0, 3)
	if clientID == "" {
		missing = append(missing, "GITHUB_CLIENT_ID")
	}
	if clientSecret == "" {
		missing = append(missing, "GITHUB_CLIENT_SECRET")
	}
	if redirectURL == "" {
		if explicitRedirect != "" {
			missing = append(missing, "GITHUB_AUTH_REDIRECT_URL")
		} else {
			missing = append(missing, "API_PUBLIC_URL")
		}
	}
	return missing
}

func (p *githubOAuthProvider) Enabled() bool {
	return p != nil && p.clientID != "" && p.redirectURL != ""
}

func (p *githubOAuthProvider) AuthorizationURL(state, verifier string) string {
	return p.oauth.AuthCodeURL(state, oauth2.S256ChallengeOption(verifier))
}

func (p *githubOAuthProvider) Exchange(ctx context.Context, code, verifier string) (*GitHubIdentity, error) {
	ctx = context.WithValue(ctx, oauth2.HTTPClient, p.httpClient)
	token, err := p.oauth.Exchange(ctx, code, oauth2.VerifierOption(verifier))
	if err != nil {
		return nil, fmt.Errorf("exchange GitHub authorization code: %w", err)
	}
	if !token.Valid() || strings.TrimSpace(token.AccessToken) == "" {
		return nil, fmt.Errorf("GitHub token response omitted access_token")
	}
	user, err := fetchGitHubUser(ctx, p.httpClient, token.AccessToken)
	if err != nil {
		return nil, err
	}
	if user.ID == 0 {
		return nil, fmt.Errorf("GitHub user response omitted id")
	}
	// Prefer verified emails from /user/emails; never trust the public profile email alone.
	email, verified, err := fetchGitHubPrimaryEmail(ctx, p.httpClient, token.AccessToken)
	if err != nil {
		return nil, err
	}
	displayName := strings.TrimSpace(user.Name)
	if displayName == "" {
		displayName = strings.TrimSpace(user.Login)
	}
	return &GitHubIdentity{
		Subject: strconv.FormatInt(user.ID, 10), Email: email,
		EmailVerified: verified, DisplayName: displayName, Login: strings.TrimSpace(user.Login),
		Picture: strings.TrimSpace(user.AvatarURL),
	}, nil
}

type githubUserResponse struct {
	ID        int64  `json:"id"`
	Login     string `json:"login"`
	Name      string `json:"name"`
	Email     string `json:"email"`
	AvatarURL string `json:"avatar_url"`
}

type githubEmailResponse struct {
	Email    string `json:"email"`
	Primary  bool   `json:"primary"`
	Verified bool   `json:"verified"`
}

func fetchGitHubUser(ctx context.Context, client *http.Client, accessToken string) (*githubUserResponse, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, githubUserAPIURL, nil)
	if err != nil {
		return nil, err
	}
	setGitHubAPIHeaders(req, accessToken)
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("fetch GitHub user: %w", err)
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return nil, fmt.Errorf("read GitHub user: %w", err)
	}
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("fetch GitHub user: status %d", resp.StatusCode)
	}
	var user githubUserResponse
	if err := json.Unmarshal(body, &user); err != nil {
		return nil, fmt.Errorf("decode GitHub user: %w", err)
	}
	return &user, nil
}

func fetchGitHubPrimaryEmail(ctx context.Context, client *http.Client, accessToken string) (string, bool, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, githubEmailsAPIURL, nil)
	if err != nil {
		return "", false, err
	}
	setGitHubAPIHeaders(req, accessToken)
	resp, err := client.Do(req)
	if err != nil {
		return "", false, fmt.Errorf("fetch GitHub emails: %w", err)
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return "", false, fmt.Errorf("read GitHub emails: %w", err)
	}
	if resp.StatusCode != http.StatusOK {
		return "", false, fmt.Errorf("fetch GitHub emails: status %d", resp.StatusCode)
	}
	var emails []githubEmailResponse
	if err := json.Unmarshal(body, &emails); err != nil {
		return "", false, fmt.Errorf("decode GitHub emails: %w", err)
	}
	var fallback string
	for _, entry := range emails {
		email := strings.ToLower(strings.TrimSpace(entry.Email))
		if email == "" || !entry.Verified {
			continue
		}
		if entry.Primary {
			return email, true, nil
		}
		if fallback == "" {
			fallback = email
		}
	}
	if fallback != "" {
		return fallback, true, nil
	}
	return "", false, nil
}

func setGitHubAPIHeaders(req *http.Request, accessToken string) {
	req.Header.Set("Authorization", "Bearer "+accessToken)
	req.Header.Set("Accept", githubAPIAccept)
	req.Header.Set("User-Agent", githubUserAgent)
	req.Header.Set("X-GitHub-Api-Version", "2022-11-28")
}

func githubRedirectURL() string {
	if explicit := config.LoadOAuth().GitHubRedirectURL; explicit != "" {
		if parsed, ok := parseWebOriginOrURL(explicit, true); ok {
			return parsed
		}
		return ""
	}
	origin, ok := parseWebOriginOrURL(config.LoadOrigins().APIPublicURL, false)
	if !ok {
		return ""
	}
	return strings.TrimRight(origin, "/") + "/api/auth/github/callback"
}
