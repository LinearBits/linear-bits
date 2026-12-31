package httpport

import (
	"context"
	"net/http"
	"net/url"
	"strconv"

	"github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/logging"
	"github.com/LinearBits/linear-bits/shared/mcp"
	"github.com/LinearBits/linear-bits/shared/serviceauth"
	"github.com/LinearBits/linear-bits/shared/serviceclient"
)

// BridgeConfig configures an outbound Core/Learn -> Linear ERP internal client.
type BridgeConfig struct {
	BaseURL    string
	Signer     *serviceauth.Signer
	Scope      string
	Audience   string
	HTTPClient *http.Client
}

// BridgeClient invokes Linear ERP `/api/internal/v1/*` endpoints over
// serviceauth-signed HTTP from Core Platform or Linear Learn.
type BridgeClient struct {
	rpc *serviceclient.Client
}

// NewBridgeClient constructs a Core/Learn -> Linear ERP bridge HTTP client.
func NewBridgeClient(cfg BridgeConfig) (*BridgeClient, error) {
	aud := cfg.Audience
	if aud == "" {
		aud = "linear-erp"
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
		Name:       "erp_bridge_httpport",
		HTTPClient: cfg.HTTPClient,
	})
	if err != nil {
		return nil, err
	}
	return &BridgeClient{rpc: rpc}, nil
}

// MCPContribution describes ERP MCP tools/resources/prompts advertised to Core.
type MCPContribution struct {
	Tools             []mcp.RemoteTool       `json:"tools"`
	Resources         []mcp.Resource         `json:"resources"`
	ResourceTemplates []mcp.ResourceTemplate `json:"resource_templates"`
	Prompts           []mcp.Prompt           `json:"prompts"`
}

// PrivacyCheckResult reports workspaces that would lose their last admin on erasure.
type PrivacyCheckResult struct {
	BlockingWorkspaces []string `json:"blocking_workspaces"`
}

// PrivacyExportResult carries ERP workspace/account export data for GDPR Art. 20.
type PrivacyExportResult struct {
	Workspaces []erpcontract.WorkspaceSummary `json:"workspaces"`
	Tables     map[string]any                 `json:"tables,omitempty"`
}

func (c *BridgeClient) WorkspacePresenceForEmail(ctx context.Context, email string) ([]erpcontract.PersonWorkspace, error) {
	var out []erpcontract.PersonWorkspace
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/people/presence", map[string]string{"email": email}, &out)
	return out, err
}

func (c *BridgeClient) AccountsForPeople(ctx context.Context, refs []erpcontract.PersonRef) (map[string][]erpcontract.PersonAccount, error) {
	var out map[string][]erpcontract.PersonAccount
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/people/accounts", map[string]any{"refs": refs}, &out)
	return out, err
}

func (c *BridgeClient) SearchWorkspaceEntities(ctx context.Context, profileID, verifiedEmail, tenantID, query string, limit int) ([]erpcontract.ERPSearchHit, error) {
	var out []erpcontract.ERPSearchHit
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/search", map[string]any{
		"profile_id":     profileID,
		"verified_email": verifiedEmail,
		"tenant_id":      tenantID,
		"query":          query,
		"limit":          limit,
	}, &out)
	return out, err
}

func (c *BridgeClient) PostPlatformRevenue(ctx context.Context, ev erpcontract.PlatformRevenueEvent) (*erpcontract.PlatformRevenuePosting, error) {
	var out erpcontract.PlatformRevenuePosting
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/revenue/postings", ev, &out)
	if err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *BridgeClient) SyncLearnCourseProgress(ctx context.Context, progress erpcontract.LearnCourseProgress) (erpcontract.LearnSyncResult, error) {
	var out erpcontract.LearnSyncResult
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/training/progress", progress, &out)
	return out, err
}

func (c *BridgeClient) SyncEmployeeCertification(ctx context.Context, cert erpcontract.EmployeeCertificationSync) (int, error) {
	var out struct {
		Synced int `json:"synced"`
	}
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/training/certifications", cert, &out)
	return out.Synced, err
}

func (c *BridgeClient) OpenLearnAssignments(ctx context.Context, after erpcontract.LearnAssignment, limit int) ([]erpcontract.LearnAssignment, error) {
	q := url.Values{
		"after_profile_id": {after.ProfileID},
		"after_course_id":  {after.CourseID},
		"limit":            {strconv.Itoa(limit)},
	}
	var out []erpcontract.LearnAssignment
	_, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/training/open-assignments?"+q.Encode(), nil, &out)
	return out, err
}

func (c *BridgeClient) ImportLearnCourses(ctx context.Context, req erpcontract.ImportLearnCoursesRequest) (*erpcontract.ImportLearnCoursesResult, error) {
	var out erpcontract.ImportLearnCoursesResult
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/training/import-courses", req, &out)
	if err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *BridgeClient) ListWorkspacesForProfile(ctx context.Context, profileID, verifiedEmail string) ([]erpcontract.WorkspaceSummary, error) {
	var out []erpcontract.WorkspaceSummary
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/admin/workspaces", map[string]string{
		"profile_id":     profileID,
		"verified_email": verifiedEmail,
	}, &out)
	return out, err
}

func (c *BridgeClient) ListAllTenants(ctx context.Context, limit int) ([]erpcontract.TenantOverview, error) {
	var out []erpcontract.TenantOverview
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/admin/overview", map[string]int{"limit": limit}, &out)
	return out, err
}

func (c *BridgeClient) SyncPadProfile(ctx context.Context, profileID, email, displayName string) error {
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/admin/sync-profile", map[string]string{
		"profile_id":   profileID,
		"email":        email,
		"display_name": displayName,
	}, nil)
	return err
}

func (c *BridgeClient) WorkspacesLeftWithoutAdmin(ctx context.Context, profileID, email string) ([]string, error) {
	var out PrivacyCheckResult
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/privacy/check", map[string]string{
		"profile_id": profileID,
		"email":      email,
	}, &out)
	return out.BlockingWorkspaces, err
}

func (c *BridgeClient) PrivacyExport(ctx context.Context, profileID, email string) (PrivacyExportResult, error) {
	var out PrivacyExportResult
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/privacy/export", map[string]string{
		"profile_id": profileID,
		"email":      email,
	}, &out)
	return out, err
}

func (c *BridgeClient) DetachPadProfile(ctx context.Context, profileID, email string) error {
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/privacy/erase", map[string]string{
		"profile_id": profileID,
		"email":      email,
	}, nil)
	return err
}

func (c *BridgeClient) MCPDiscover(ctx context.Context, profileID, verifiedEmail string) (MCPContribution, error) {
	var out MCPContribution
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/mcp/discover", map[string]string{
		"profile_id":     profileID,
		"verified_email": verifiedEmail,
	}, &out)
	return out, err
}

func (c *BridgeClient) MCPCallTool(ctx context.Context, profileID, verifiedEmail, name string, args map[string]any) (mcp.CallResult, error) {
	var out mcp.CallResult
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/mcp/invoke", map[string]any{
		"op":             "tool",
		"profile_id":     profileID,
		"verified_email": verifiedEmail,
		"name":           name,
		"arguments":      args,
	}, &out)
	return out, err
}
