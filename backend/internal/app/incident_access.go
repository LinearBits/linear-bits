package app

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/learning/techskills"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// incidentAnswerAccess opens every Tech Prep incident answer to company_loops
// holders, the same rule the timed and incident drill routes apply.
func incidentAnswerAccess(engine *entitlement.Engine) techskills.IncidentAccess {
	return func(ctx context.Context, p *identitykit.Profile) bool {
		if p == nil || p.IsAnonymous {
			return false
		}
		code, _ := entitlement.Require(ctx, engine, entitlementkit.ResolveOptions{
			ProfileID: p.ID, PlanID: p.PlanID, SubscriptionStatus: p.SubscriptionStatus,
			CurrentPeriodEnd: p.CurrentPeriodEnd, IsAdmin: p.HasStaffEntitlements(),
		}, entitlementkit.FlagCompanyLoops)
		return code == 0
	}
}
