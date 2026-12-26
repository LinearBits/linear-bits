package app

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// mcpProfileStoreAdapter hydrates EmailVerifiedAt on host /api/mcp bearer
// lookups so email verification checks (e.g. ERP MCP tools) reflect the
// account's current verification state rather than a nil column projection.
type mcpProfileStoreAdapter struct {
	repo *profile.Repository
}

func (a mcpProfileStoreAdapter) ProfileByID(ctx context.Context, id string) (*identitykit.Profile, error) {
	if a.repo == nil {
		return nil, nil
	}
	p, fields, err := a.repo.ProfileWithAuthFields(ctx, id)
	if p != nil {
		p.EmailVerifiedAt = fields.EmailVerifiedAt
	}
	return p, err
}
