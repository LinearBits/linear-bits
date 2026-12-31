// Package httpport implements transport-agnostic HTTP clients authenticated
// with shared/serviceauth so standalone Linear ERP can integrate with Core
// Platform (sessions, Learn progress, and revenue posting) without sharing a DB.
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
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/egress"
	"github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/logging"
	"github.com/LinearBits/linear-bits/shared/safe"
	"github.com/LinearBits/linear-bits/shared/serviceauth"
)

// Client calls Core Platform internal HTTP endpoints on behalf of standalone ERP.
type Client struct {
	baseURL    string
	httpClient *http.Client
	signer     *serviceauth.Signer
	audience   string
}

// Config configures a standalone ERP -> Core Platform HTTP client.
type Config struct {
	BaseURL    string
	Signer     *serviceauth.Signer
	Audience   string
	HTTPClient *http.Client
}

// NewClient constructs a validated ERP HTTP port client.
func NewClient(cfg Config) (*Client, error) {
	base := strings.TrimRight(strings.TrimSpace(cfg.BaseURL), "/")
	if base == "" {
		return nil, errors.New("erpcontract/httpport: BaseURL is required")
	}
	if _, err := url.ParseRequestURI(base); err != nil {
		return nil, fmt.Errorf("erpcontract/httpport: invalid BaseURL: %w", err)
	}
	if cfg.Signer == nil {
		return nil, errors.New("erpcontract/httpport: Signer is required")
	}
	aud := strings.TrimSpace(cfg.Audience)
	if aud == "" {
		aud = "linear-core"
	}
	hc := cfg.HTTPClient
	if hc == nil {
		hc = egress.NewClient(egress.Options{Name: "erp_httpport", Timeout: 10 * time.Second})
	}
	return &Client{
		baseURL:    base,
		httpClient: hc,
		signer:     cfg.Signer,
		audience:   aud,
	}, nil
}

func (c *Client) doJSON(ctx context.Context, method, path string, body, out any) (int, error) {
	var reader io.Reader
	if body != nil {
		encoded, err := json.Marshal(body)
		if err != nil {
			return 0, fmt.Errorf("erp httpport marshal: %w", err)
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
		Scope:          logging.ScopeERP,
		ActorProfileID: logging.UserIDFromContext(ctx),
		TenantID:       logging.TenantIDFromContext(ctx),
		CompanyID:      logging.CompanyIDFromContext(ctx),
	})
	if err != nil {
		return 0, err
	}
	req.Header.Set(serviceauth.AuthorizationHeader, serviceauth.BearerPrefix+tok)
	req.Header.Set(serviceauth.ScopeHeader, logging.ScopeERP)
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
		if json.Unmarshal(raw, &p) == nil && p.Detail != "" {
			return resp.StatusCode, &StatusError{Status: resp.StatusCode, Code: p.Code, Message: p.Detail}
		}
		return resp.StatusCode, &StatusError{Status: resp.StatusCode, Message: fmt.Sprintf("core platform returned HTTP %d", resp.StatusCode)}
	}
	if out != nil && resp.StatusCode != http.StatusNoContent {
		if err := json.NewDecoder(resp.Body).Decode(out); err != nil {
			return resp.StatusCode, fmt.Errorf("erp httpport decode: %w", err)
		}
	}
	return resp.StatusCode, nil
}

// ResolveSession validates a forwarded session cookie against Core Platform.
// Returns a *CoreStatusError on 403 so callers preserve "account suspended" /
// "account not activated" instead of flattening to 503.
func (c *Client) ResolveSession(ctx context.Context, cookieHeader string) (*erpcontract.PadIdentity, error) {
	var out erpcontract.PadIdentity
	status, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/auth/resolve-session", map[string]string{
		"cookie": cookieHeader,
	}, &out)
	if status == http.StatusUnauthorized || status == http.StatusNotFound {
		return nil, nil
	}
	if status == http.StatusForbidden {
		detail := "forbidden"
		var se *StatusError
		if errors.As(err, &se) && strings.TrimSpace(se.Message) != "" {
			detail = strings.TrimSpace(se.Message)
		}
		return nil, &StatusError{Status: http.StatusForbidden, Code: "forbidden", Message: detail}
	}
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(out.ProfileID) == "" {
		return nil, nil
	}
	return &out, nil
}

// StatusError carries a non-transport HTTP status and sanitized detail returned by Core Platform.
type StatusError struct {
	Status  int
	Code    string
	Message string
}

func (e *StatusError) Error() string { return e.Message }

// PublishDomainEvent forwards an ERP domain event to Core Platform.
func (c *Client) PublishDomainEvent(ctx context.Context, eventType, tenantID, entityID string, payload map[string]any) error {
	_, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/events/erp", map[string]any{
		"event_type": eventType,
		"tenant_id":  tenantID,
		"entity_id":  entityID,
		"payload":    payload,
	}, nil)
	return err
}

// ListPlatformRevenuePostings fetches pending/posted revenue ledger records.
func (c *Client) ListPlatformRevenuePostings(ctx context.Context, limit int) ([]erpcontract.PlatformRevenuePosting, error) {
	var out []erpcontract.PlatformRevenuePosting
	_, err := c.doJSON(ctx, http.MethodGet, fmt.Sprintf("/api/internal/v1/billing/revenue-postings?limit=%d", limit), nil, &out)
	return out, err
}

// RevenuePostingJob is one leased Core billing event ready for standalone ERP booking.
type RevenuePostingJob struct {
	ID    string                           `json:"id"`
	Event erpcontract.PlatformRevenueEvent `json:"event"`
}

// RevenuePostingBatch is a lease-protected batch of Core revenue events.
type RevenuePostingBatch struct {
	LeaseToken string              `json:"lease_token"`
	Jobs       []RevenuePostingJob `json:"jobs"`
}

// RevenuePostingAck records the outcome for one leased revenue posting job.
type RevenuePostingAck struct {
	ID      string                              `json:"id"`
	Status  string                              `json:"status"` // "posted" or "failed"
	Error   string                              `json:"error,omitempty"`
	Posting *erpcontract.PlatformRevenuePosting `json:"posting,omitempty"`
}

// ClaimPlatformRevenuePostings leases pending Core billing events for standalone ERP booking.
func (c *Client) ClaimPlatformRevenuePostings(ctx context.Context, consumerID string, limit int) (RevenuePostingBatch, error) {
	var out RevenuePostingBatch
	_, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/billing/revenue-postings/claim", map[string]any{
		"consumer_id": consumerID,
		"limit":       limit,
	}, &out)
	return out, err
}

// AckPlatformRevenuePostings acknowledges booked/failed leased revenue events back to Core.
func (c *Client) AckPlatformRevenuePostings(ctx context.Context, leaseToken string, results []RevenuePostingAck) error {
	_, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/billing/revenue-postings/ack", map[string]any{
		"lease_token": leaseToken,
		"results":     results,
	}, nil)
	return err
}

// ListLearnCatalogCourses fetches published Learn course metadata for ERP training imports.
func (c *Client) ListLearnCatalogCourses(ctx context.Context, courseIDs []string) ([]erpcontract.LearnCatalogCourse, error) {
	var out []erpcontract.LearnCatalogCourse
	_, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/learn/catalog-courses", map[string]any{
		"course_ids": courseIDs,
	}, &out)
	return out, err
}

// SendNotification persists and dispatches one notification through Core Platform.
func (c *Client) SendNotification(ctx context.Context, recipientProfileID, kind, title, body, linkURL, dedupeKey string) error {
	_, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/notifications", map[string]string{
		"recipient_profile_id": recipientProfileID,
		"kind":                 kind,
		"title":                title,
		"body":                 body,
		"link_url":             linkURL,
		"dedupe_key":           dedupeKey,
	}, nil)
	return err
}

// RecordAudit writes an ERP operational/operator audit log entry to Core Platform.
func (c *Client) RecordAudit(ctx context.Context, actorProfileID, action, resourceType, resourceID, summary string) error {
	_, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/audit", map[string]string{
		"actor_profile_id": actorProfileID,
		"action":           action,
		"resource_type":    resourceType,
		"resource_id":      resourceID,
		"summary":          summary,
	}, nil)
	return err
}
