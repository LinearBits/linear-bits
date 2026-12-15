package app

import (
	"context"
	"net/http"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func requireProfileAIWriteEntitlement(ctx context.Context, engine *entitlement.Engine, p *identitykit.Profile, coach, jobs bool) (int, string) {
	if p == nil || p.IsAnonymous {
		return http.StatusUnauthorized, "sign in required"
	}
	// Any signed-in account may connect and manage its own BYOK LLM keys.
	// Platform-hosted AI remains restricted separately in ResolveAIFeatureClient.
	if coach || jobs {
		return 0, ""
	}
	if p.HasStaffEntitlements() {
		return 0, ""
	}
	if engine == nil {
		return http.StatusServiceUnavailable, "entitlements temporarily unavailable"
	}
	resolved, err := engine.ResolveProfile(ctx, p)
	if err != nil {
		return http.StatusServiceUnavailable, "entitlements temporarily unavailable"
	}
	if resolved != nil && resolved.HasFlag(entitlementkit.FlagPersonalization) {
		return 0, ""
	}
	return http.StatusPaymentRequired, "upgrade required"
}
