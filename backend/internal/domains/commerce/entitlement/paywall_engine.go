package entitlement

import (
	"context"
	"errors"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

var errRegistryUnavailable = errors.New("entitlement registry not wired")

// HasPaywallRegistry reports whether the engine has a paywall registry attached.
func (e *Engine) HasPaywallRegistry() bool {
	return e != nil && e.Registry != nil
}

// ContentAccessResolved evaluates a paywall using a precomputed Resolve result.
func (e *Engine) ContentAccessResolved(
	ctx context.Context,
	opts entitlementkit.ResolveOptions,
	res *entitlementkit.Resolved,
	pw entitlementkit.Paywall,
	offerCache map[string]bool,
) (bool, entitlementkit.UnlockHint) {
	return ContentAccessResolved(ctx, e, opts, res, pw, offerCache)
}

// FreeLearningPolicy reports whether the personalization migration policy is active.
func (e *Engine) FreeLearningPolicy(ctx context.Context) bool {
	return FreeLearningPolicy(ctx, e)
}

// LoadPaywallCatalog ensures the paywall registry snapshot is loaded.
func (e *Engine) LoadPaywallCatalog(ctx context.Context) error {
	if e == nil || e.Registry == nil {
		return errRegistryUnavailable
	}
	_, err := e.Registry.Load(ctx)
	return err
}

// InvalidatePaywallCatalog clears the cached paywall registry snapshot.
func (e *Engine) InvalidatePaywallCatalog() {
	if e != nil && e.Registry != nil {
		e.Registry.Invalidate()
	}
}

// PaywallFor returns the explicit paywall for (refType, refID), if configured.
func (e *Engine) PaywallFor(ctx context.Context, refType, refID string) (entitlementkit.Paywall, bool) {
	if e == nil || e.Registry == nil {
		return entitlementkit.Paywall{}, false
	}
	return e.Registry.PaywallFor(ctx, refType, refID)
}

// HasPaywallRefType reports whether any paywall exists for refType.
func (e *Engine) HasPaywallRefType(ctx context.Context, refType string) bool {
	if e == nil || e.Registry == nil {
		return false
	}
	return e.Registry.HasPaywallRefType(ctx, refType)
}

// TokenPriceCredits returns the credit cost for a token action, if active.
func (e *Engine) TokenPriceCredits(ctx context.Context, action string) (int, bool, error) {
	if e == nil || e.Registry == nil {
		return 0, false, nil
	}
	price, ok, err := e.Registry.TokenPriceForE(ctx, action)
	return price.Cost, ok, err
}
