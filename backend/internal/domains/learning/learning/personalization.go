package learning

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func (h *Handler) canSavePersonalization(ctx context.Context, p *identitykit.Profile) bool {
	if !entitlement.FreeLearningPolicy(ctx, h.engine) {
		return p != nil && !p.IsAnonymous
	}
	if p == nil || p.IsAnonymous {
		return false
	}
	code, _ := entitlement.Require(ctx, h.engine, tokenResolveOptions(p), entitlementkit.FlagPersonalization)
	return code == 0
}
