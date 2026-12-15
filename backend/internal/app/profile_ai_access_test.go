package app

import (
	"context"
	"net/http"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestProfileAIWriteEntitlementMatchesAvailableSurface(t *testing.T) {
	engine := entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPersonalization},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "starter", EntitlementKey: entitlementkit.FlagAutoApply},
	}, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagPersonalization: {Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true},
		entitlementkit.FlagAutoApply:       {Key: entitlementkit.FlagAutoApply, Kind: "flag", Active: true},
	})
	ctx := context.Background()
	for _, tc := range []struct {
		name         string
		plan, status string
		anonymous    bool
		coach, jobs  bool
		want         int
	}{
		{"anonymous rejected", "free", "none", true, true, false, http.StatusUnauthorized},
		{"free coach BYOK", "free", "none", false, true, false, 0},
		{"free jobs BYOK", "free", "none", false, false, true, 0},
		{"pro coach", "pro", "active", false, true, false, 0},
		{"starter Jobs grant", "starter", "active", false, false, true, 0},
		{"canceled pro BYOK", "pro", "canceled", false, true, false, 0},
	} {
		t.Run(tc.name, func(t *testing.T) {
			code, _ := requireProfileAIWriteEntitlement(ctx, engine, &identitykit.Profile{PlanID: tc.plan, SubscriptionStatus: tc.status, IsAnonymous: tc.anonymous}, tc.coach, tc.jobs)
			if code != tc.want {
				t.Fatalf("status = %d, want %d", code, tc.want)
			}
		})
	}
	code, _ := requireProfileAIWriteEntitlement(ctx, nil, &identitykit.Profile{PlanID: "free"}, false, false)
	if code != http.StatusServiceUnavailable {
		t.Fatalf("missing engine status = %d, want 503", code)
	}
	code, _ = requireProfileAIWriteEntitlement(ctx, nil, &identitykit.Profile{AdminRole: identitykit.RoleAdmin}, true, false)
	if code != 0 {
		t.Fatalf("staff status = %d, want allowed", code)
	}
}
