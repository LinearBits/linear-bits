package httpport

import (
	"context"
	"net/http"
	"net/url"
	"strconv"
	"time"

	"github.com/LinearBits/linear-bits/shared/learncontract"
	"github.com/LinearBits/linear-bits/shared/logging"
	"github.com/LinearBits/linear-bits/shared/mcp"
	"github.com/LinearBits/linear-bits/shared/serviceauth"
	"github.com/LinearBits/linear-bits/shared/serviceclient"
)

// BridgeClient calls an isolated Linear Learn service (`/api/internal/v1/*`)
// on behalf of Core Platform or Linear ERP.
type BridgeClient struct {
	rpc *serviceclient.Client
}

// BridgeConfig configures an outbound HTTP client targeting Linear Learn.
type BridgeConfig struct {
	BaseURL    string
	Signer     *serviceauth.Signer
	Scope      string
	Audience   string
	HTTPClient *http.Client
}

// NewBridgeClient constructs a Core/ERP -> Linear Learn HTTP bridge client.
func NewBridgeClient(cfg BridgeConfig) (*BridgeClient, error) {
	aud := cfg.Audience
	if aud == "" {
		aud = "linear-learn"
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
		Name:       "learn_bridge_httpport",
		HTTPClient: cfg.HTTPClient,
	})
	if err != nil {
		return nil, err
	}
	return &BridgeClient{rpc: rpc}, nil
}

func (c *BridgeClient) Presence(ctx context.Context, profileID string) (learncontract.LearnPresence, error) {
	var out learncontract.LearnPresence
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/people/learn-presence", map[string]string{
		"profile_id": profileID,
	}, &out)
	return out, err
}

func (c *BridgeClient) Search(ctx context.Context, profileID, query string, limit int) ([]learncontract.LearnSearchHit, error) {
	var out []learncontract.LearnSearchHit
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/search", map[string]any{
		"profile_id": profileID,
		"query":      query,
		"limit":      limit,
	}, &out)
	return out, err
}

func (c *BridgeClient) ValueSummary(ctx context.Context, profileID string) (learncontract.LearnValueSummary, error) {
	var out learncontract.LearnValueSummary
	_, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/billing/learn-value/"+url.PathEscape(profileID), nil, &out)
	return out, err
}

func (c *BridgeClient) ProgressOf(ctx context.Context, profileID, courseID string) (*learncontract.EnrollmentProgress, error) {
	var out learncontract.EnrollmentProgress
	q := url.Values{"profile_id": {profileID}, "course_id": {courseID}}
	status, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/learn/enrollments/one?"+q.Encode(), nil, &out)
	if status == http.StatusNotFound {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *BridgeClient) ProgressChangedAfter(
	ctx context.Context,
	profileIDs []string,
	afterUpdatedAt time.Time,
	afterProfileID, afterCourseID string,
	limit int,
) ([]learncontract.EnrollmentProgress, error) {
	var out []learncontract.EnrollmentProgress
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/learn/enrollments/changed-after", map[string]any{
		"profile_ids":      profileIDs,
		"after_updated_at": afterUpdatedAt.UTC().Format(time.RFC3339Nano),
		"after_profile_id": afterProfileID,
		"after_course_id":  afterCourseID,
		"limit":            limit,
	}, &out)
	return out, err
}

func (c *BridgeClient) ProgressFor(ctx context.Context, pairs []learncontract.EnrollmentPair) ([]learncontract.EnrollmentProgress, error) {
	var out []learncontract.EnrollmentProgress
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/learn/enrollments/batch", map[string]any{
		"pairs": pairs,
	}, &out)
	return out, err
}

func (c *BridgeClient) CatalogCourses(ctx context.Context, courseIDs []string) ([]learncontract.CatalogCourse, error) {
	var out []learncontract.CatalogCourse
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/learn/catalog-courses", map[string]any{
		"course_ids": courseIDs,
	}, &out)
	return out, err
}

func (c *BridgeClient) AdminSummary(ctx context.Context) (learncontract.AdminSummary, error) {
	var out learncontract.AdminSummary
	_, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/admin/learn/summary?limit="+strconv.Itoa(100), nil, &out)
	return out, err
}

func (c *BridgeClient) MCPDiscover(ctx context.Context, profileID string, scopes []string) (learncontract.MCPContribution, error) {
	var out learncontract.MCPContribution
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/mcp/discover", map[string]any{
		"profile_id": profileID,
		"scopes":     scopes,
	}, &out)
	return out, err
}

func (c *BridgeClient) MCPCallTool(ctx context.Context, profileID string, scopes []string, name string, args map[string]any) (mcp.CallResult, error) {
	var out mcp.CallResult
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/mcp/invoke", map[string]any{
		"op":         "tool",
		"profile_id": profileID,
		"scopes":     scopes,
		"name":       name,
		"arguments":  args,
	}, &out)
	return out, err
}

func (c *BridgeClient) MCPReadResource(ctx context.Context, profileID string, scopes []string, uri string) (*mcp.ResourceContents, error) {
	var out mcp.ResourceContents
	status, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/mcp/invoke", map[string]any{
		"op":         "resource",
		"profile_id": profileID,
		"scopes":     scopes,
		"uri":        uri,
	}, &out)
	if status == http.StatusNotFound {
		return nil, nil
	}
	return &out, err
}

func (c *BridgeClient) MCPGetPrompt(ctx context.Context, profileID string, scopes []string, name string, args map[string]string) (string, error) {
	var out struct {
		Text string `json:"text"`
	}
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/mcp/invoke", map[string]any{
		"op":         "prompt",
		"profile_id": profileID,
		"scopes":     scopes,
		"name":       name,
		"arguments":  args,
	}, &out)
	return out.Text, err
}

func (c *BridgeClient) PrivacyExport(ctx context.Context, profileID string) (learncontract.PrivacyExportBundle, error) {
	var out learncontract.PrivacyExportBundle
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/privacy/export", map[string]string{
		"profile_id": profileID,
	}, &out)
	return out, err
}

func (c *BridgeClient) PrivacyErase(ctx context.Context, profileID string) (learncontract.PrivacyEraseResult, error) {
	var out learncontract.PrivacyEraseResult
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/privacy/erase", map[string]string{
		"profile_id": profileID,
	}, &out)
	return out, err
}

var _ learncontract.BridgePort = (*BridgeClient)(nil)
