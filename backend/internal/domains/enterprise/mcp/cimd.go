package mcp

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
	"unicode"

	"github.com/LinearBits/linear-bits/shared/mcp"
)

const (
	cimdRefreshTTL     = 15 * time.Minute
	maxCIMDBodyBytes   = 32 * 1024
	maxCIMDRedirectURI = 8
)

var errInvalidCIMD = errors.New("invalid client metadata document")

func isCIMDClientID(clientID string) bool {
	if !strings.HasPrefix(clientID, "https://") || len(clientID) > 512 {
		return false
	}
	u, err := url.Parse(clientID)
	return err == nil && u.Scheme == "https" && u.Hostname() != "" && u.User == nil && u.Fragment == "" && u.Path != ""
}

func sanitizeClientText(raw string, fallback string, maxLen int) string {
	clean := strings.TrimSpace(strings.Map(func(r rune) rune {
		if unicode.IsControl(r) {
			return ' '
		}
		return r
	}, raw))
	if clean == "" {
		return fallback
	}
	return clampRunes(clean, maxLen)
}

func optionalHTTPSURL(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" || len(raw) > 512 {
		return ""
	}
	u, err := url.Parse(raw)
	if err != nil || !strings.EqualFold(u.Scheme, "https") || u.Hostname() == "" || u.User != nil || u.Fragment != "" {
		return ""
	}
	return u.String()
}

type cimdDocument struct {
	ClientID                string   `json:"client_id"`
	ClientName              string   `json:"client_name"`
	RedirectURIs            []string `json:"redirect_uris"`
	TokenEndpointAuthMethod string   `json:"token_endpoint_auth_method"`
	ClientURI               string   `json:"client_uri"`
	LogoURI                 string   `json:"logo_uri"`
}

func fetchCIMDClient(ctx context.Context, clientID string, httpClient *http.Client) (*OAuthClient, error) {
	if !isCIMDClientID(clientID) {
		return nil, errInvalidCIMD
	}
	if _, err := mcp.ValidateExternalURL(ctx, clientID, false); err != nil {
		return nil, fmt.Errorf("%w: %w", errInvalidCIMD, err)
	}
	if httpClient == nil {
		httpClient = mcp.NewSafeHTTPClient(false, 8*time.Second)
	}
	//nolint:gosec // G704: clientID passed mcp.ValidateExternalURL above and client blocks private IPs.
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, clientID, nil)
	if err != nil {
		return nil, errInvalidCIMD
	}
	req.Header.Set("Accept", "application/json")
	//nolint:gosec // G704: httpClient enforces SSRF-safe dial checks via mcp.NewSafeHTTPClient.
	resp, err := httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("%w: fetch failed", errInvalidCIMD)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		if resp.StatusCode >= 400 && resp.StatusCode < 500 && resp.StatusCode != http.StatusTooManyRequests {
			return nil, fmt.Errorf("%w: %w: HTTP %d", errInvalidCIMD, errCIMDRejected, resp.StatusCode)
		}
		return nil, fmt.Errorf("%w: HTTP %d", errInvalidCIMD, resp.StatusCode)
	}
	raw, err := io.ReadAll(io.LimitReader(resp.Body, maxCIMDBodyBytes+1))
	if err != nil || len(raw) > maxCIMDBodyBytes {
		return nil, fmt.Errorf("%w: document too large", errInvalidCIMD)
	}
	var doc cimdDocument
	if err := json.Unmarshal(raw, &doc); err != nil {
		return nil, fmt.Errorf("%w: %w: invalid JSON", errInvalidCIMD, errCIMDRejected)
	}
	if doc.ClientID != clientID {
		return nil, fmt.Errorf("%w: %w: client_id mismatch", errInvalidCIMD, errCIMDRejected)
	}
	if doc.TokenEndpointAuthMethod != "" && doc.TokenEndpointAuthMethod != "none" {
		return nil, fmt.Errorf("%w: %w: public client required", errInvalidCIMD, errCIMDRejected)
	}
	if len(doc.RedirectURIs) == 0 || len(doc.RedirectURIs) > maxCIMDRedirectURI {
		return nil, fmt.Errorf("%w: %w: invalid redirect_uris", errInvalidCIMD, errCIMDRejected)
	}
	for _, uri := range doc.RedirectURIs {
		if !validRedirectURI(uri) {
			return nil, fmt.Errorf("%w: %w: unsafe redirect_uri", errInvalidCIMD, errCIMDRejected)
		}
	}
	u, _ := url.Parse(clientID)
	fallbackName := "External AI assistant"
	if u != nil && u.Hostname() != "" {
		fallbackName = u.Hostname()
	}
	now := time.Now().UTC()
	return &OAuthClient{
		ClientID:                clientID,
		ClientName:              sanitizeClientText(doc.ClientName, fallbackName, 120),
		RedirectURIs:            doc.RedirectURIs,
		ClientKind:              "cimd",
		TokenEndpointAuthMethod: "none",
		MetadataURL:             clientID,
		ClientURI:               optionalHTTPSURL(doc.ClientURI),
		LogoURI:                 optionalHTTPSURL(doc.LogoURI),
		RefreshedAt:             &now,
	}, nil
}

var errCIMDRejected = errors.New("cimd metadata rejected")

func (s *Service) resolveOAuthClient(ctx context.Context, clientID string) (*OAuthClient, error) {
	return s.resolveOAuthClientMode(ctx, clientID, true)
}

// resolveExistingOAuthClient looks up an already-registered/cached OAuth client
// without cold-fetching unknown CIMD URLs from unauthenticated token or
// revocation endpoints. Legitimate CIMD clients are fetched and cached during
// the signed-in authorize/consent flow.
func (s *Service) resolveExistingOAuthClient(ctx context.Context, clientID string) (*OAuthClient, error) {
	return s.resolveOAuthClientMode(ctx, clientID, false)
}

func (s *Service) resolveOAuthClientMode(ctx context.Context, clientID string, allowColdCIMD bool) (*OAuthClient, error) {
	existing, err := s.store.GetOAuthClient(ctx, clientID)
	if err != nil {
		return nil, err
	}
	if !isCIMDClientID(clientID) {
		return existing, nil
	}
	if existing == nil && !allowColdCIMD {
		return nil, nil
	}
	if existing != nil && existing.RefreshedAt != nil && time.Since(*existing.RefreshedAt) < cimdRefreshTTL {
		return existing, nil
	}
	fetched, fetchErr := fetchCIMDClient(ctx, clientID, s.cimdHTTP)
	if fetchErr != nil {
		if existing != nil && !errors.Is(fetchErr, errCIMDRejected) {
			return existing, nil
		}
		return nil, fetchErr
	}
	if err := s.store.UpsertCIMDClient(ctx, *fetched); err != nil {
		return nil, err
	}
	return fetched, nil
}
