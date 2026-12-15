package app

import (
	"context"
	"fmt"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// prioritySupportResolver answers feedback's SupportTierResolver from the
// entitlement engine, so "does this reporter have priority support" is decided
// by the same rules as every other paid feature — including admin grants and
// comped accounts — rather than by a second plan-id comparison that would drift
// from the catalog the moment anyone edits it.
type prioritySupportResolver struct {
	engine   *entitlement.Engine
	profiles *profile.Repository
}

func (r prioritySupportResolver) HasPrioritySupport(ctx context.Context, profileID string) (bool, error) {
	if r.engine == nil || r.profiles == nil || profileID == "" {
		return false, nil
	}
	p, err := r.profiles.ProfileByID(ctx, profileID)
	if err != nil {
		return false, err
	}
	if p == nil {
		return false, fmt.Errorf("profile %s not found", profileID)
	}
	res, err := r.engine.ResolveProfile(ctx, p)
	if err != nil {
		return false, err
	}
	return res.HasFlag(entitlementkit.FlagPrioritySupport), nil
}
