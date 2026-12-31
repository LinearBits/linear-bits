// Package httpport implements signed HTTP clients for bidirectional hiring
// synchronization between isolated Linear Jobs and Linear ERP deployments.
package httpport

import (
	"context"
	"net/http"

	"github.com/LinearBits/linear-bits/shared/hiringcontract"
	"github.com/LinearBits/linear-bits/shared/logging"
	"github.com/LinearBits/linear-bits/shared/serviceauth"
	"github.com/LinearBits/linear-bits/shared/serviceclient"
)

// Client calls Linear ERP's /api/internal/v1/hiring/* endpoints on behalf of
// standalone Linear Jobs.
type Client struct {
	rpc *serviceclient.Client
}

// Config configures a hiring HTTP client.
type Config struct {
	BaseURL    string
	Signer     *serviceauth.Signer
	Audience   string
	HTTPClient *http.Client
}

// NewClient constructs a hiring HTTP client targeting Linear ERP.
func NewClient(cfg Config) (*Client, error) {
	aud := cfg.Audience
	if aud == "" {
		aud = "linear-erp"
	}
	rpc, err := serviceclient.New(serviceclient.Config{
		BaseURL:    cfg.BaseURL,
		Signer:     cfg.Signer,
		Audience:   aud,
		Scope:      logging.ScopeJobs,
		Name:       "hiring_httpport",
		HTTPClient: cfg.HTTPClient,
	})
	if err != nil {
		return nil, err
	}
	return &Client{rpc: rpc}, nil
}

// Available probes whether the remote ERP internal hiring bridge responds healthy.
func (c *Client) Available(ctx context.Context) bool {
	if c == nil || c.rpc == nil {
		return false
	}
	status, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/hiring/status", nil, nil)
	return err == nil && status < http.StatusBadRequest
}

// AdministeredCompanies returns ERP companies administered by verifiedEmail.
func (c *Client) AdministeredCompanies(ctx context.Context, verifiedEmail string) ([]hiringcontract.CompanyChoice, error) {
	var out []hiringcontract.CompanyChoice
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/hiring/companies", map[string]string{
		"verified_email": verifiedEmail,
	}, &out)
	return out, err
}

// UpsertPosting mirrors a Jobs posting into a linked ERP company.
func (c *Client) UpsertPosting(ctx context.Context, posting hiringcontract.PostingMirror) error {
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/hiring/postings", posting, nil)
	return err
}

// UpsertApplication mirrors a Jobs applicant into a linked ERP company.
func (c *Client) UpsertApplication(ctx context.Context, app hiringcontract.ApplicationMirror) (hiringcontract.ApplicationState, error) {
	var out hiringcontract.ApplicationState
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/hiring/applications", app, &out)
	return out, err
}

// HiredApplications returns subset of submissionIDs marked hired in tenantID.
func (c *Client) HiredApplications(ctx context.Context, tenantID string, submissionIDs []string) ([]string, error) {
	var out []string
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/hiring/hired", map[string]any{
		"tenant_id":      tenantID,
		"submission_ids": submissionIDs,
	}, &out)
	return out, err
}

// ApplicationForEvent resolves an ERP hiring event's external Jobs submission ID and hired status.
func (c *Client) ApplicationForEvent(ctx context.Context, tenantID, entityID string) (string, bool, error) {
	var out hiringcontract.EventApplicationLookup
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/hiring/event-application", map[string]string{
		"tenant_id": tenantID,
		"entity_id": entityID,
	}, &out)
	return out.SubmissionID, out.Hired, err
}
