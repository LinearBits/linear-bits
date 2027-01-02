// Package httpport implements transport-agnostic HTTP clients authenticated
// with shared/serviceauth so standalone Linear Jobs can call Core Platform
// (Identity, Billing, Learn, and ERP Hiring) without sharing a Postgres pool.
package httpport

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/egress"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/LinearBits/linear-bits/shared/logging"
	"github.com/LinearBits/linear-bits/shared/safe"
	"github.com/LinearBits/linear-bits/shared/serviceauth"
)

// Client wraps an HTTP client configured with base URL and serviceauth signer.
type Client struct {
	baseURL    string
	httpClient *http.Client
	signer     *serviceauth.Signer
	audience   string
	scope      string
}

// Config configures a standalone Jobs -> Core Platform HTTP client.
type Config struct {
	BaseURL    string
	Signer     *serviceauth.Signer
	Audience   string
	HTTPClient *http.Client
}

// NewClient constructs a validated HTTP port client.
func NewClient(cfg Config) (*Client, error) {
	base := strings.TrimRight(strings.TrimSpace(cfg.BaseURL), "/")
	if base == "" {
		return nil, errors.New("jobcontract/httpport: BaseURL is required")
	}
	if _, err := url.ParseRequestURI(base); err != nil {
		return nil, fmt.Errorf("jobcontract/httpport: invalid BaseURL: %w", err)
	}
	if cfg.Signer == nil {
		return nil, errors.New("jobcontract/httpport: Signer is required")
	}
	aud := strings.TrimSpace(cfg.Audience)
	if aud == "" {
		aud = "linear-core"
	}
	hc := cfg.HTTPClient
	if hc == nil {
		hc = egress.NewClient(egress.Options{Name: "job_httpport", Timeout: 10 * time.Second})
	}
	return &Client{
		baseURL:    base,
		httpClient: hc,
		signer:     cfg.Signer,
		audience:   aud,
		scope:      logging.ScopeJobs,
	}, nil
}

func (c *Client) doJSON(ctx context.Context, method, path string, body, out any) (int, error) {
	var reader io.Reader
	if body != nil {
		encoded, err := json.Marshal(body)
		if err != nil {
			return 0, fmt.Errorf("httpport marshal: %w", err)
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
		raw, readErr := io.ReadAll(io.LimitReader(resp.Body, 8<<10))
		if readErr != nil {
			return resp.StatusCode, fmt.Errorf("core platform returned HTTP %d (read error body: %w)", resp.StatusCode, readErr)
		}
		var p httputil.Problem
		if json.Unmarshal(raw, &p) == nil {
			switch p.Code {
			case "user_file_key_owned_elsewhere":
				return resp.StatusCode, jobcontract.ErrUserFileKeyOwnedElsewhere
			case "allowance_unavailable":
				return resp.StatusCode, jobcontract.ErrAllowanceUnavailable
			case "too_many_prep_skills":
				return resp.StatusCode, jobcontract.ErrTooManyPrepSkills
			}
			if p.Detail != "" {
				return resp.StatusCode, &StatusError{Status: resp.StatusCode, Code: p.Code, Message: p.Detail}
			}
		}
		return resp.StatusCode, &StatusError{Status: resp.StatusCode, Message: fmt.Sprintf("core platform returned HTTP %d", resp.StatusCode)}
	}
	if out != nil && resp.StatusCode != http.StatusNoContent {
		if err := json.NewDecoder(resp.Body).Decode(out); err != nil {
			return resp.StatusCode, fmt.Errorf("httpport decode: %w", err)
		}
	}
	return resp.StatusCode, nil
}

// SessionIdentity holds the resolved Core Platform session identity needed by
// standalone Linear Jobs (including impersonation state for memberOnlyGuard).
type SessionIdentity struct {
	ProfileID       string `json:"profile_id"`
	IsImpersonating bool   `json:"is_impersonating"`
	IsSuspended     bool   `json:"is_suspended"`
	IsAnonymous     bool   `json:"is_anonymous"`
}

// StatusError carries a non-transport HTTP status and sanitized detail returned by Core Platform.
type StatusError struct {
	Status  int
	Code    string
	Message string
}

func (e *StatusError) Error() string { return e.Message }

// ResolveSession resolves a caller's Cookie header against Core Platform.
// Returns (nil, 401, "unauthorized", nil) on 401/404, preserving Core's Problem
// detail on 403 (e.g. "account suspended" or "account not activated").
func (c *Client) ResolveSession(ctx context.Context, cookieHeader string) (*SessionIdentity, int, string, error) {
	var out SessionIdentity
	status, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/auth/resolve-session", map[string]string{
		"cookie": cookieHeader,
	}, &out)
	if status == http.StatusUnauthorized || status == http.StatusNotFound {
		return nil, http.StatusUnauthorized, "unauthorized", nil
	}
	if status == http.StatusForbidden {
		msg := "forbidden"
		var se *StatusError
		if errors.As(err, &se) && strings.TrimSpace(se.Message) != "" {
			msg = strings.TrimSpace(se.Message)
		}
		return nil, http.StatusForbidden, msg, nil
	}
	if err != nil {
		return nil, status, "session lookup failed", err
	}
	out.ProfileID = strings.TrimSpace(out.ProfileID)
	if out.ProfileID == "" {
		return nil, http.StatusUnauthorized, "unauthorized", nil
	}
	return &out, 0, "", nil
}

// ResolveSessionProfileID resolves a caller's Cookie header against Core
// Platform and returns the authenticated profile ID, or "" on 401/404.
func (c *Client) ResolveSessionProfileID(ctx context.Context, cookieHeader string) (string, error) {
	ident, _, _, err := c.ResolveSession(ctx, cookieHeader)
	if err != nil || ident == nil {
		return "", err
	}
	return ident.ProfileID, nil
}

// ProfileSummaryByID fetches a single profile projection from Core Platform.
func (c *Client) ProfileSummaryByID(ctx context.Context, id string) (*jobcontract.ProfileSummary, error) {
	var out jobcontract.ProfileSummary
	status, err := c.doJSON(ctx, http.MethodGet, "/api/internal/v1/profiles/"+url.PathEscape(id)+"/summary", nil, &out)
	if status == http.StatusNotFound {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &out, nil
}

// ProfileSummariesByIDs batch-fetches profile projections from Core Platform.
func (c *Client) ProfileSummariesByIDs(ctx context.Context, ids []string) (map[string]jobcontract.ProfileSummary, error) {
	var out map[string]jobcontract.ProfileSummary
	_, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/profiles/summaries", map[string]any{"ids": ids}, &out)
	return out, err
}

// ProfileSummaryByVerifiedEmail resolves a profile by verified email.
func (c *Client) ProfileSummaryByVerifiedEmail(ctx context.Context, email string) (*jobcontract.ProfileSummary, error) {
	var out jobcontract.ProfileSummary
	status, err := c.doJSON(ctx, http.MethodGet, "/api/internal/v1/profiles/by-verified-email?email="+url.QueryEscape(email), nil, &out)
	if status == http.StatusNotFound {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &out, nil
}

// ListProfileSummariesWithEmail pages through profiles with email addresses.
func (c *Client) ListProfileSummariesWithEmail(ctx context.Context, afterID string, limit int) ([]jobcontract.ProfileSummary, error) {
	q := url.Values{"after_id": {afterID}, "limit": {strconv.Itoa(limit)}}
	var out []jobcontract.ProfileSummary
	_, err := c.doJSON(ctx, http.MethodGet, "/api/internal/v1/profiles/with-email?"+q.Encode(), nil, &out)
	return out, err
}

// ListProfileIDsMatchingNameOrEmail searches profile IDs by name or email.
func (c *Client) ListProfileIDsMatchingNameOrEmail(ctx context.Context, query string, limit int) ([]string, error) {
	q := url.Values{"q": {query}, "limit": {strconv.Itoa(limit)}}
	var out []string
	_, err := c.doJSON(ctx, http.MethodGet, "/api/internal/v1/profiles/search?"+q.Encode(), nil, &out)
	return out, err
}

// ListProfileIDsMatchingEmail searches profile IDs by email.
func (c *Client) ListProfileIDsMatchingEmail(ctx context.Context, query string, limit int) ([]string, error) {
	q := url.Values{"q": {query}, "limit": {strconv.Itoa(limit)}, "email_only": {"1"}}
	var out []string
	_, err := c.doJSON(ctx, http.MethodGet, "/api/internal/v1/profiles/search?"+q.Encode(), nil, &out)
	return out, err
}

// ProfileByID fetches a full JobContract Profile snapshot.
func (c *Client) ProfileByID(ctx context.Context, id string) (*jobcontract.Profile, error) {
	var out jobcontract.Profile
	status, err := c.doJSON(ctx, http.MethodGet, "/api/internal/v1/profiles/"+url.PathEscape(id), nil, &out)
	if status == http.StatusNotFound {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &out, nil
}

// ListIssuedPublicCredentials fetches active public credentials from Learn.
func (c *Client) ListIssuedPublicCredentials(ctx context.Context, profileID string, limit int) ([]jobcontract.IssuedCredentialSummary, error) {
	q := url.Values{"limit": {strconv.Itoa(limit)}}
	var out []jobcontract.IssuedCredentialSummary
	_, err := c.doJSON(ctx, http.MethodGet, "/api/internal/v1/learn/profiles/"+url.PathEscape(profileID)+"/credentials?"+q.Encode(), nil, &out)
	return out, err
}

// ResumePortfolioProgress fetches learner progress metrics from Learn.
func (c *Client) ResumePortfolioProgress(ctx context.Context, profileID string) (jobcontract.ResumePortfolioProgress, error) {
	var out jobcontract.ResumePortfolioProgress
	_, err := c.doJSON(ctx, http.MethodGet, "/api/internal/v1/learn/profiles/"+url.PathEscape(profileID)+"/portfolio-progress", nil, &out)
	return out, err
}

// WeeklyLearningProgress fetches weekly learning metrics from Learn.
func (c *Client) WeeklyLearningProgress(ctx context.Context, profileID string, since, until time.Time) (jobcontract.WeeklyLearningProgress, error) {
	q := url.Values{"since": {since.UTC().Format(time.RFC3339)}, "until": {until.UTC().Format(time.RFC3339)}}
	var out jobcontract.WeeklyLearningProgress
	_, err := c.doJSON(ctx, http.MethodGet, "/api/internal/v1/learn/profiles/"+url.PathEscape(profileID)+"/weekly-progress?"+q.Encode(), nil, &out)
	return out, err
}

// BuildSkillPrep invokes Core Platform's Tech Encyclopedia skill prep builder.
func (c *Client) BuildSkillPrep(ctx context.Context, req jobcontract.SkillPrepRequest) (*jobcontract.SkillPrepPlan, error) {
	var out jobcontract.SkillPrepPlan
	_, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/learn/skill-prep", req, &out)
	if err != nil {
		return nil, err
	}
	return &out, nil
}
