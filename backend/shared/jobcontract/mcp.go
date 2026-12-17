package jobcontract

import (
	"context"

	"github.com/LinearBits/linear-bits/shared/mcp"
)

// MCPProvider contributes host tools to the shared connector. A nil profile
// is used only for public OAuth scope discovery. The connector supplies the
// current member from the grant on every authenticated request.
type MCPProvider func(context.Context, *Profile) []mcp.Tool

// MCPConnector is optional so hosts and embedded Jobs can upgrade separately.
type MCPConnector interface {
	SetMCPProvider(MCPProvider)
}

// MCPContribution bundles Jobs' request-scoped tools, resources, templates, and prompts
// when the host owns the /api/mcp endpoint and OAuth server.
type MCPContribution struct {
	Tools             []mcp.Tool
	Resources         []mcp.Resource
	ResourceTemplates []mcp.ResourceTemplate
	Prompts           []mcp.Prompt
}

// MCPHostContributor is implemented by an embedded Jobs runtime to contribute
// Jobs tools, resources, and prompts to the host-owned MCP server.
type MCPHostContributor interface {
	MCPContribution(ctx context.Context, p *Profile) MCPContribution
	MCPConnectorAllowed(ctx context.Context, p *Profile) bool
}
