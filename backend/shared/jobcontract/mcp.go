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
