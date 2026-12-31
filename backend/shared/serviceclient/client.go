// Package serviceclient provides a reusable JSON HTTP client signed with
// shared/serviceauth for service-to-service communication across LinearBits.
package serviceclient

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/egress"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/logging"
	"github.com/LinearBits/linear-bits/shared/safe"
	"github.com/LinearBits/linear-bits/shared/serviceauth"
)

const maxErrorBodyBytes = 8 << 10

// StatusError carries a non-transport HTTP status and detail returned by an
// internal LinearBits service endpoint.
type StatusError struct {
	Status  int
	Code    string
	Message string
}

func (e *StatusError) Error() string { return e.Message }

// ProblemMapper optionally converts a decoded RFC 7807 Problem response into a
// typed domain sentinel error before falling back to *StatusError.
type ProblemMapper func(status int, p httputil.Problem) error

// Config configures a signed internal service HTTP client.
type Config struct {
	BaseURL       string
	Signer        *serviceauth.Signer
	Audience      string
	Scope         string
	Name          string
	Timeout       time.Duration
	HTTPClient    *http.Client
	ProblemMapper ProblemMapper
}

// Client issues authenticated internal JSON HTTP requests between LinearBits services.
type Client struct {
	baseURL       string
	httpClient    *http.Client
	signer        *serviceauth.Signer
	audience      string
	scope         string
	problemMapper ProblemMapper
}

// New constructs a validated serviceauth JSON HTTP client.
func New(cfg Config) (*Client, error) {
	base := strings.TrimRight(strings.TrimSpace(cfg.BaseURL), "/")
	if base == "" {
		return nil, errors.New("serviceclient: BaseURL is required")
	}
	if _, err := url.ParseRequestURI(base); err != nil {
		return nil, fmt.Errorf("serviceclient: invalid BaseURL: %w", err)
	}
	if cfg.Signer == nil {
		return nil, errors.New("serviceclient: Signer is required")
	}
	aud := strings.TrimSpace(cfg.Audience)
	if aud == "" {
		aud = "linear-core"
	}
	scope := strings.TrimSpace(cfg.Scope)
	if scope == "" {
		scope = logging.ScopePlatform
	}
	hc := cfg.HTTPClient
	if hc == nil {
		name := strings.TrimSpace(cfg.Name)
		if name == "" {
			name = "service_httpport"
		}
		timeout := cfg.Timeout
		if timeout <= 0 {
			timeout = 10 * time.Second
		}
		hc = egress.NewClient(egress.Options{Name: name, Timeout: timeout})
	}
	return &Client{
		baseURL:       base,
		httpClient:    hc,
		signer:        cfg.Signer,
		audience:      aud,
		scope:         scope,
		problemMapper: cfg.ProblemMapper,
	}, nil
}

// DoJSON performs a signed HTTP request with optional JSON body and decodes a
// successful JSON payload into out when out is non-nil.
func (c *Client) DoJSON(ctx context.Context, method, path string, body, out any) (int, error) {
	var reader io.Reader
	if body != nil {
		encoded, err := json.Marshal(body)
		if err != nil {
			return 0, fmt.Errorf("serviceclient marshal: %w", err)
		}
		reader = bytes.NewReader(encoded)
	}
	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, reader)
	if err != nil {
		return 0, err
	}
	req.Header.Set("Accept", "application/json")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	tok, err := c.signer.Sign(serviceauth.IdentityClaims{
		Audience:       c.audience,
		Scope:          c.scope,
		ActorProfileID: logging.UserIDFromContext(ctx),
		TenantID:       logging.TenantIDFromContext(ctx),
		CompanyID:      logging.CompanyIDFromContext(ctx),
	})
	if err != nil {
		return 0, err
	}
	req.Header.Set(serviceauth.AuthorizationHeader, serviceauth.BearerPrefix+tok)
	req.Header.Set(serviceauth.ScopeHeader, c.scope)
	if reqID := logging.RequestIDFromContext(ctx); reqID != "" {
		req.Header.Set(logging.RequestIDHeader, reqID)
	}
	resp, err := c.httpClient.Do(req)
	if err != nil {
		return 0, err
	}
	defer func() { _ = safe.DrainAndClose(resp.Body, safe.DefaultMaxDrainBytes) }()

	if resp.StatusCode >= 400 {
		raw, readErr := io.ReadAll(io.LimitReader(resp.Body, maxErrorBodyBytes))
		if readErr != nil {
			return resp.StatusCode, fmt.Errorf("upstream returned HTTP %d (read error body: %w)", resp.StatusCode, readErr)
		}
		var p httputil.Problem
		if json.Unmarshal(raw, &p) == nil {
			if c.problemMapper != nil {
				if mapped := c.problemMapper(resp.StatusCode, p); mapped != nil {
					return resp.StatusCode, mapped
				}
			}
			if p.Detail != "" {
				return resp.StatusCode, &StatusError{Status: resp.StatusCode, Code: p.Code, Message: p.Detail}
			}
		}
		return resp.StatusCode, &StatusError{
			Status:  resp.StatusCode,
			Message: fmt.Sprintf("upstream returned HTTP %d", resp.StatusCode),
		}
	}
	if out != nil && resp.StatusCode != http.StatusNoContent {
		if err := json.NewDecoder(resp.Body).Decode(out); err != nil {
			return resp.StatusCode, fmt.Errorf("serviceclient decode: %w", err)
		}
	}
	return resp.StatusCode, nil
}
