package httpport

import (
	"context"
	"net/http"
	"net/url"
	"strconv"

	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/LinearBits/linear-bits/shared/logging"
	"github.com/LinearBits/linear-bits/shared/mcp"
	"github.com/LinearBits/linear-bits/shared/serviceauth"
	"github.com/LinearBits/linear-bits/shared/serviceclient"
)

// BridgeConfig configures an outbound Core/ERP -> Linear Jobs internal client.
type BridgeConfig struct {
	BaseURL    string
	Signer     *serviceauth.Signer
	Scope      string
	Audience   string
	HTTPClient *http.Client
}

// BridgeClient calls Linear Jobs `/api/internal/v1/*` endpoints over
// serviceauth-signed HTTP from Core Platform or Linear ERP.
type BridgeClient struct {
	rpc *serviceclient.Client
}

// NewBridgeClient constructs a Core/ERP -> Linear Jobs HTTP bridge client.
func NewBridgeClient(cfg BridgeConfig) (*BridgeClient, error) {
	aud := cfg.Audience
	if aud == "" {
		aud = "linear-jobs"
	}
	scope := cfg.Scope
	if scope == "" {
		scope = logging.ScopePlatform
	}
	rpc, err := serviceclient.New(serviceclient.Config{
		BaseURL:    cfg.BaseURL,
		Signer:     cfg.Signer,
		Audience:   aud,
		Scope:      scope,
		Name:       "jobs_bridge_httpport",
		HTTPClient: cfg.HTTPClient,
	})
	if err != nil {
		return nil, err
	}
	return &BridgeClient{rpc: rpc}, nil
}

// RemoteMCPContribution carries JSON-serializable MCP descriptors returned by Jobs.
type RemoteMCPContribution struct {
	Tools             []mcp.RemoteTool       `json:"tools"`
	Resources         []mcp.Resource         `json:"resources"`
	ResourceTemplates []mcp.ResourceTemplate `json:"resource_templates"`
	Prompts           []mcp.Prompt           `json:"prompts"`
}

func (c *BridgeClient) CareerPresence(ctx context.Context, profileID string) (jobcontract.CareerPresence, error) {
	var out jobcontract.CareerPresence
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/people/career-presence", map[string]string{
		"profile_id": profileID,
	}, &out)
	return out, err
}

func (c *BridgeClient) MembershipsForProfiles(ctx context.Context, profileIDs []string) (map[string][]jobcontract.MembershipSummary, error) {
	var out map[string][]jobcontract.MembershipSummary
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/people/memberships", map[string]any{
		"profile_ids": profileIDs,
	}, &out)
	return out, err
}

func (c *BridgeClient) SearchCareerEntities(ctx context.Context, profileID, query string, limit int) ([]jobcontract.CareerSearchHit, error) {
	var out []jobcontract.CareerSearchHit
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/search", map[string]any{
		"profile_id": profileID,
		"query":      query,
		"limit":      limit,
	}, &out)
	return out, err
}

func (c *BridgeClient) CareerValue(ctx context.Context, profileID string) (jobcontract.CareerValue, error) {
	var out jobcontract.CareerValue
	_, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/billing/career-value/"+url.PathEscape(profileID), nil, &out)
	return out, err
}

func (c *BridgeClient) DashboardMetrics(ctx context.Context) (jobcontract.DashboardMetrics, error) {
	var out jobcontract.DashboardMetrics
	_, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/admin/dashboard-metrics", nil, &out)
	return out, err
}

func (c *BridgeClient) HostedResumeDraftUsage(ctx context.Context, profileID string) (*jobcontract.Allowance, error) {
	var out jobcontract.Allowance
	status, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/billing/hosted-draft-usage/"+url.PathEscape(profileID), nil, &out)
	if status == http.StatusNotFound {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *BridgeClient) GetCreditBalance(ctx context.Context, profileID string, initialGrant int) (int, error) {
	q := url.Values{"initial_grant": {strconv.Itoa(initialGrant)}}
	var out struct {
		Balance int `json:"balance"`
	}
	_, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/admin/credits/"+url.PathEscape(profileID)+"?"+q.Encode(), nil, &out)
	return out.Balance, err
}

func (c *BridgeClient) AdjustCreditsAudited(ctx context.Context, req jobcontract.CreditAdjustmentRequest) (jobcontract.CreditAdjustmentResult, error) {
	var out jobcontract.CreditAdjustmentResult
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/admin/credits/adjust", req, &out)
	return out, err
}

func (c *BridgeClient) GrantMonthlyCredits(ctx context.Context, profileID string, allotment int, periodRef string) (bool, error) {
	var out struct {
		Granted bool `json:"granted"`
	}
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/admin/credits/grant-monthly", map[string]any{
		"profile_id": profileID,
		"allotment":  allotment,
		"period_ref": periodRef,
	}, &out)
	return out.Granted, err
}

func (c *BridgeClient) OwnsApplication(ctx context.Context, ownerID, applicationID string) (bool, error) {
	q := url.Values{"owner_id": {ownerID}, "application_id": {applicationID}}
	var out struct {
		Owns bool `json:"owns"`
	}
	_, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/calendly/ownership-check?"+q.Encode(), nil, &out)
	return out.Owns, err
}

func (c *BridgeClient) OwnsJob(ctx context.Context, ownerID, jobID string) (bool, error) {
	q := url.Values{"owner_id": {ownerID}, "job_id": {jobID}}
	var out struct {
		Owns bool `json:"owns"`
	}
	_, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/calendly/ownership-check?"+q.Encode(), nil, &out)
	return out.Owns, err
}

func (c *BridgeClient) PrivacyExport(ctx context.Context, profileID string) (map[string]any, error) {
	var out map[string]any
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/privacy/export", map[string]string{
		"profile_id": profileID,
	}, &out)
	return out, err
}

func (c *BridgeClient) PrivacyErase(ctx context.Context, profileID string) error {
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/privacy/erase", map[string]string{
		"profile_id": profileID,
	}, nil)
	return err
}

func (c *BridgeClient) MCPDiscover(ctx context.Context, profileID string) (RemoteMCPContribution, error) {
	var out RemoteMCPContribution
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/mcp/discover", map[string]string{
		"profile_id": profileID,
	}, &out)
	return out, err
}

func (c *BridgeClient) MCPCallTool(ctx context.Context, profileID, name string, args map[string]any) (mcp.CallResult, error) {
	var out mcp.CallResult
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/mcp/invoke", map[string]any{
		"op":         "tool",
		"profile_id": profileID,
		"name":       name,
		"arguments":  args,
	}, &out)
	return out, err
}

func (c *BridgeClient) NotifyERPEvent(ctx context.Context, eventType, tenantID, entityID string) error {
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/events/erp", map[string]string{
		"event_type": eventType,
		"tenant_id":  tenantID,
		"entity_id":  entityID,
	}, nil)
	return err
}
