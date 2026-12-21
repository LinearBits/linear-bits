package learning

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func (h *Handler) canSavePersonalization(ctx context.Context, p *identitykit.Profile) bool {
	if !freeLearningPolicy(ctx, h.engine) {
		return p != nil && !p.IsAnonymous
	}
	if p == nil || p.IsAnonymous {
		return false
	}
	code, _ := entitlementkit.Require(ctx, h.engine, tokenResolveOptions(p), entitlementkit.FlagPersonalization)
	return code == 0
}
