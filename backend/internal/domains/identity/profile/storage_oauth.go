package profile

// OAuth provider configuration and token exchange for storage integrations.
// HTTP handlers live in storage_integrations_api.go.

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strings"
	"time"
)

var oneDriveTenantPattern = regexp.MustCompile(`^[A-Za-z0-9.-]+$`)

type storageOAuthProviderConfig struct {
	Provider     string
	ClientID     string
	ClientSecret string
	AuthorizeURL string
	TokenURL     string
	Scopes       []string
	ExtraAuth    map[string]string
	RedirectURL  string
}

func storageOAuthConfigAvailable(provider string) bool {
	_, ok := storageOAuthConfig(provider)
	return ok
}

func storageOAuthConfig(provider string) (storageOAuthProviderConfig, bool) {
	provider = strings.ToLower(strings.TrimSpace(provider))
	if value := strings.ToLower(strings.TrimSpace(os.Getenv("COOKIE_CROSS_SITE"))); value == "1" || value == "true" {
		return storageOAuthProviderConfig{}, false
	}
	apiBase, validAPIBase := trustedStorageOrigin(os.Getenv("API_PUBLIC_URL"))
	_, validAppURL := trustedStorageOrigin(os.Getenv("APP_URL"))
	if !validAPIBase || !validAppURL {
		return storageOAuthProviderConfig{}, false
	}
	config := storageOAuthProviderConfig{Provider: provider}
	switch provider {
	case "google_drive":
		config.ClientID = strings.TrimSpace(os.Getenv("GOOGLE_DRIVE_CLIENT_ID"))
		config.ClientSecret = strings.TrimSpace(os.Getenv("GOOGLE_DRIVE_CLIENT_SECRET"))
		config.AuthorizeURL = "https://accounts.google.com/o/oauth2/v2/auth"
		config.TokenURL = "https://oauth2.googleapis.com/token"
		config.Scopes = []string{"https://www.googleapis.com/auth/drive.file"}
		config.ExtraAuth = map[string]string{"access_type": "offline", "prompt": "consent"}
	case "onedrive":
		if !strings.EqualFold(strings.TrimSpace(os.Getenv("ONEDRIVE_ENABLE_PREVIEW_APP_FOLDER")), "true") {
			return storageOAuthProviderConfig{}, false
		}
		tenant := strings.TrimSpace(os.Getenv("ONEDRIVE_TENANT"))
		if tenant == "" {
			tenant = "common"
		}
		if !oneDriveTenantPattern.MatchString(tenant) {
			return storageOAuthProviderConfig{}, false
		}
		config.ClientID = strings.TrimSpace(os.Getenv("ONEDRIVE_CLIENT_ID"))
		config.ClientSecret = strings.TrimSpace(os.Getenv("ONEDRIVE_CLIENT_SECRET"))
		config.AuthorizeURL = "https://login.microsoftonline.com/" + tenant + "/oauth2/v2.0/authorize"
		config.TokenURL = "https://login.microsoftonline.com/" + tenant + "/oauth2/v2.0/token"
		config.Scopes = []string{"offline_access", "Files.ReadWrite.AppFolder"}
	case "dropbox":
		if !strings.EqualFold(strings.TrimSpace(os.Getenv("DROPBOX_APP_FOLDER_ONLY")), "true") {
			return storageOAuthProviderConfig{}, false
		}
		config.ClientID = strings.TrimSpace(os.Getenv("DROPBOX_CLIENT_ID"))
		config.ClientSecret = strings.TrimSpace(os.Getenv("DROPBOX_CLIENT_SECRET"))
		config.AuthorizeURL = "https://www.dropbox.com/oauth2/authorize"
		config.TokenURL = "https://api.dropboxapi.com/oauth2/token"
		config.Scopes = []string{"files.content.write"}
		config.ExtraAuth = map[string]string{"token_access_type": "offline"}
	default:
		return storageOAuthProviderConfig{}, false
	}
	if config.ClientID == "" || config.ClientSecret == "" {
		return storageOAuthProviderConfig{}, false
	}
	config.RedirectURL = apiBase + "/api/integrations/storage/" + url.PathEscape(provider) + "/oauth/callback"
	return config, true
}

func trustedStorageOrigin(raw string) (string, bool) {
	parsed, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || parsed.User != nil || parsed.Hostname() == "" || parsed.RawQuery != "" || parsed.Fragment != "" || (parsed.Path != "" && parsed.Path != "/") {
		return "", false
	}
	localHTTP := parsed.Scheme == "http" && (parsed.Hostname() == "localhost" || net.ParseIP(parsed.Hostname()) != nil && net.ParseIP(parsed.Hostname()).IsLoopback())
	if parsed.Scheme != "https" && !localHTTP {
		return "", false
	}
	return parsed.Scheme + "://" + parsed.Host, true
}

func randomURLToken(bytesCount int) (string, error) {
	data := make([]byte, bytesCount)
	if _, err := io.ReadFull(rand.Reader, data); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(data), nil
}

func storageStateHash(state string) []byte {
	digest := sha256.Sum256([]byte(state))
	return digest[:]
}

func pkceChallenge(verifier string) string {
	digest := sha256.Sum256([]byte(verifier))
	return base64.RawURLEncoding.EncodeToString(digest[:])
}

func storageAuthorizationURL(config storageOAuthProviderConfig, state, verifier string) string {
	values := url.Values{
		"client_id":             {config.ClientID},
		"redirect_uri":          {config.RedirectURL},
		"response_type":         {"code"},
		"scope":                 {strings.Join(config.Scopes, " ")},
		"state":                 {state},
		"code_challenge":        {pkceChallenge(verifier)},
		"code_challenge_method": {"S256"},
	}
	for key, value := range config.ExtraAuth {
		values.Set(key, value)
	}
	return config.AuthorizeURL + "?" + values.Encode()
}

type oauthCredentialPayload struct {
	AccessToken  string    `json:"accessToken"`
	RefreshToken string    `json:"refreshToken"`
	TokenType    string    `json:"tokenType"`
	Scope        string    `json:"scope"`
	ExpiresAt    time.Time `json:"expiresAt"`
}

func exchangeStorageOAuthCode(ctx context.Context, config storageOAuthProviderConfig, code, verifier string) (oauthCredentialPayload, error) {
	values := url.Values{
		"grant_type":    {"authorization_code"},
		"code":          {code},
		"redirect_uri":  {config.RedirectURL},
		"client_id":     {config.ClientID},
		"client_secret": {config.ClientSecret},
		"code_verifier": {verifier},
	}
	return requestStorageOAuthToken(ctx, config.TokenURL, values, "")
}

func refreshStorageOAuthToken(ctx context.Context, config storageOAuthProviderConfig, current oauthCredentialPayload) (oauthCredentialPayload, error) {
	if strings.TrimSpace(current.RefreshToken) == "" {
		return oauthCredentialPayload{}, ErrStorageAuthorizationRequired
	}
	values := url.Values{
		"grant_type":    {"refresh_token"},
		"refresh_token": {current.RefreshToken},
		"client_id":     {config.ClientID},
		"client_secret": {config.ClientSecret},
	}
	refreshed, err := requestStorageOAuthToken(ctx, config.TokenURL, values, current.RefreshToken)
	if err != nil {
		return oauthCredentialPayload{}, err
	}
	if refreshed.Scope == "" {
		refreshed.Scope = current.Scope
	}
	return refreshed, nil
}

func grantedStorageScopes(credential oauthCredentialPayload, requested []string) ([]string, error) {
	granted := strings.Fields(credential.Scope)
	if len(granted) == 0 {
		return nil, nil
	}
	for _, required := range requested {
		found := false
		for _, scope := range granted {
			if strings.EqualFold(scope, required) {
				found = true
				break
			}
		}
		if !found {
			return nil, fmt.Errorf("storage authorization did not grant required scope")
		}
	}
	return granted, nil
}

func requestStorageOAuthToken(ctx context.Context, endpoint string, values url.Values, fallbackRefreshToken string) (oauthCredentialPayload, error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, strings.NewReader(values.Encode()))
	if err != nil {
		return oauthCredentialPayload{}, err
	}
	request.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	client := &http.Client{
		Timeout: storageHTTPTimeout,
		CheckRedirect: func(_ *http.Request, _ []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
	response, err := client.Do(request)
	if err != nil {
		if ctx.Err() != nil {
			return oauthCredentialPayload{}, ctx.Err()
		}
		var timeout interface{ Timeout() bool }
		if errors.As(err, &timeout) && timeout.Timeout() {
			return oauthCredentialPayload{}, context.DeadlineExceeded
		}
		return oauthCredentialPayload{}, ErrStorageProviderUnavailable
	}
	defer response.Body.Close()
	body, err := io.ReadAll(io.LimitReader(response.Body, maxStorageBodyBytes+1))
	if err != nil || len(body) > maxStorageBodyBytes {
		return oauthCredentialPayload{}, ErrStorageProviderUnavailable
	}
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		var wireError struct {
			Error string `json:"error"`
		}
		_ = json.Unmarshal(body, &wireError)
		if response.StatusCode == http.StatusUnauthorized || strings.EqualFold(strings.TrimSpace(wireError.Error), "invalid_grant") {
			return oauthCredentialPayload{}, ErrStorageAuthorizationRequired
		}
		return oauthCredentialPayload{}, ErrStorageProviderUnavailable
	}
	var wire struct {
		AccessToken  string `json:"access_token"`
		RefreshToken string `json:"refresh_token"`
		TokenType    string `json:"token_type"`
		Scope        string `json:"scope"`
		ExpiresIn    int64  `json:"expires_in"`
	}
	if err := json.Unmarshal(body, &wire); err != nil || strings.TrimSpace(wire.AccessToken) == "" {
		return oauthCredentialPayload{}, ErrStorageProviderUnavailable
	}
	if wire.RefreshToken == "" {
		wire.RefreshToken = fallbackRefreshToken
	}
	if wire.RefreshToken == "" {
		return oauthCredentialPayload{}, errors.New("storage authorization did not grant offline access")
	}
	if wire.ExpiresIn <= 0 || wire.ExpiresIn > int64((24*time.Hour)/time.Second) {
		wire.ExpiresIn = 3600
	}
	tokenType := strings.TrimSpace(wire.TokenType)
	if tokenType == "" {
		tokenType = "Bearer"
	}
	if !strings.EqualFold(tokenType, "Bearer") {
		return oauthCredentialPayload{}, errors.New("storage authorization token type unsupported")
	}
	return oauthCredentialPayload{
		AccessToken:  strings.TrimSpace(wire.AccessToken),
		RefreshToken: strings.TrimSpace(wire.RefreshToken),
		TokenType:    "Bearer",
		Scope:        strings.TrimSpace(wire.Scope),
		ExpiresAt:    time.Now().UTC().Add(time.Duration(wire.ExpiresIn) * time.Second),
	}, nil
}

const dropboxRevokeURL = "https://api.dropboxapi.com/2/auth/token/revoke"

func revokeStorageOAuthToken(ctx context.Context, provider string, credential oauthCredentialPayload) error {
	switch provider {
	case "google_drive":
		token := credential.RefreshToken
		if token == "" {
			token = credential.AccessToken
		}
		values := url.Values{"token": {token}}
		request, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://oauth2.googleapis.com/revoke", strings.NewReader(values.Encode()))
		if err != nil {
			return err
		}
		request.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		status, err := sendStorageRevocation(request)
		if err != nil {
			return err
		}
		if status == http.StatusBadRequest || status == http.StatusUnauthorized {
			return nil
		}
		return storageRevocationStatus(status)
	case "dropbox":
		config, configured := storageOAuthConfig(provider)
		return revokeDropboxOAuthToken(ctx, dropboxRevokeURL, config, configured, credential)
	case "onedrive":
		// Microsoft does not expose per-token revocation for this delegated flow;
		// deleting the encrypted local token is the strongest app-side action.
		return nil
	default:
		return errors.New("unsupported storage provider")
	}
}

// revokeDropboxOAuthToken revokes the grant behind credential. Dropbox access
// tokens expire after about four hours, and an expired one answers 401 without
// revoking anything, so the refresh token behind it stayed able to write files.
// A 401 is therefore retried with a freshly refreshed access token; only a
// refresh token Dropbox itself refuses counts as already revoked.
func revokeDropboxOAuthToken(ctx context.Context, revokeURL string, config storageOAuthProviderConfig, configured bool, credential oauthCredentialPayload) error {
	status, err := postDropboxRevocation(ctx, revokeURL, credential.AccessToken)
	if err != nil {
		return err
	}
	if status == http.StatusUnauthorized {
		if !configured {
			return errors.New("storage token revocation failed")
		}
		refreshed, refreshErr := refreshStorageOAuthToken(ctx, config, credential)
		if errors.Is(refreshErr, ErrStorageAuthorizationRequired) {
			return nil
		}
		if refreshErr != nil {
			return errors.New("storage token revocation failed")
		}
		if status, err = postDropboxRevocation(ctx, revokeURL, refreshed.AccessToken); err != nil {
			return err
		}
	}
	return storageRevocationStatus(status)
}

func postDropboxRevocation(ctx context.Context, revokeURL, accessToken string) (int, error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, revokeURL, nil)
	if err != nil {
		return 0, err
	}
	request.Header.Set("Authorization", "Bearer "+accessToken)
	return sendStorageRevocation(request)
}

func sendStorageRevocation(request *http.Request) (int, error) {
	client := &http.Client{
		Timeout: storageHTTPTimeout,
		CheckRedirect: func(_ *http.Request, _ []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
	response, err := client.Do(request)
	if err != nil {
		return 0, errors.New("storage token revocation failed")
	}
	defer response.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(response.Body, 8*1024))
	return response.StatusCode, nil
}

func storageRevocationStatus(status int) error {
	if status < 200 || status >= 300 {
		return fmt.Errorf("storage token revocation failed (%d)", status)
	}
	return nil
}
