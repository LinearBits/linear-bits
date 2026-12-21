package entitlement

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// Registry delegation methods allow consuming domains to depend on narrow
// interfaces without reaching through Engine.Registry.

func (e *Engine) InvalidateCatalog() {
	if e != nil && e.Registry != nil {
		e.Registry.Invalidate()
	}
}

func (e *Engine) Catalog(ctx context.Context) (*Catalog, error) {
	if e == nil || e.Registry == nil {
		return nil, errRegistryUnavailable
	}
	return e.Registry.Catalog(ctx)
}

func (e *Engine) CatalogAllWithRules(ctx context.Context) (*Catalog, []GrantRule, error) {
	if e == nil || e.Registry == nil {
		return nil, nil, errRegistryUnavailable
	}
	return e.Registry.CatalogAllWithRules(ctx)
}

func (e *Engine) CatalogAllWithRulesAndPaywalls(ctx context.Context) (*Catalog, []GrantRule, []Paywall, error) {
	if e == nil || e.Registry == nil {
		return nil, nil, nil, errRegistryUnavailable
	}
	return e.Registry.CatalogAllWithRulesAndPaywalls(ctx)
}

func (e *Engine) Entitlement(ctx context.Context, key string) (EntitlementDef, bool) {
	if e == nil || e.Registry == nil {
		return EntitlementDef{}, false
	}
	return e.Registry.Entitlement(ctx, key)
}

func (e *Engine) Offer(ctx context.Context, id string) (Offer, bool) {
	if e == nil || e.Registry == nil {
		return Offer{}, false
	}
	return e.Registry.Offer(ctx, id)
}

func (e *Engine) Plan(ctx context.Context, id string) (Plan, bool) {
	if e == nil || e.Registry == nil {
		return Plan{}, false
	}
	return e.Registry.Plan(ctx, id)
}

func (e *Engine) RulesFor(ctx context.Context, sourceKind, sourceID string) []GrantRule {
	if e == nil || e.Registry == nil {
		return nil
	}
	return e.Registry.RulesFor(ctx, sourceKind, sourceID)
}

// OfferGrantRules returns the grant rules for offerID or an error if the catalog cannot be loaded.
func (e *Engine) OfferGrantRules(ctx context.Context, offerID string) ([]GrantRule, error) {
	if e == nil || e.Registry == nil {
		return nil, errRegistryUnavailable
	}
	snap, err := e.Registry.Load(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]GrantRule, 0)
	for _, rule := range snap.GrantRules {
		if rule.SourceKind == RuleSourceOffer && rule.SourceID == offerID {
			out = append(out, rule)
		}
	}
	return out, nil
}

func (e *Engine) PlanIDForStripePrice(ctx context.Context, priceID string) (string, bool) {
	if e == nil || e.Registry == nil {
		return "", false
	}
	return e.Registry.PlanIDForStripePrice(ctx, priceID)
}

func (e *Engine) PriceBookForStripePrice(ctx context.Context, priceID string) (string, bool) {
	if e == nil || e.Registry == nil {
		return "", false
	}
	return e.Registry.PriceBookForStripePrice(ctx, priceID)
}

func (e *Engine) CountryEligibleForPriceBook(ctx context.Context, priceBook, countryCode string) bool {
	if e == nil || e.Registry == nil {
		return false
	}
	return e.Registry.CountryEligibleForPriceBook(ctx, priceBook, countryCode)
}

func (e *Engine) TokenPrices(ctx context.Context) []TokenPrice {
	if e == nil || e.Registry == nil {
		return nil
	}
	return e.Registry.TokenPrices(ctx)
}

func (e *Engine) TokenPricesAll(ctx context.Context) ([]TokenPrice, error) {
	if e == nil || e.Registry == nil {
		return nil, errRegistryUnavailable
	}
	return e.Registry.TokenPricesAll(ctx)
}

func (e *Engine) TokenPriceForE(ctx context.Context, actionKey string) (TokenPrice, bool, error) {
	if e == nil || e.Registry == nil {
		return TokenPrice{}, false, nil
	}
	return e.Registry.TokenPriceForE(ctx, actionKey)
}

func (e *Engine) HasRegistry() bool {
	return e != nil && e.Registry != nil
}

func (e *Engine) FreeLearningPolicyState(ctx context.Context) (active, known bool) {
	return FreeLearningPolicyState(ctx, e)
}

func (e *Engine) CodeExecutionPolicyState(ctx context.Context) (active, known bool) {
	return CodeExecutionPolicyState(ctx, e)
}

func (e *Engine) MinPlanFor(entitlementKey string) string {
	return MinPlanFor(e, entitlementKey)
}

func (e *Engine) MeteredAllowanceWindow(ctx context.Context, key string) string {
	return e.MeterAllowancePeriod(ctx, key)
}

func (e *Engine) MeteredWindow(ctx context.Context, key string, now time.Time) (period string, resetsAt time.Time) {
	m := e.MeteredAllowance(ctx, key, now)
	return m.Period, m.ResetsAt
}

func (e *Engine) MeteredBalance(ctx context.Context, ownerID, key string, limit int, now time.Time) (int, error) {
	return e.MeteredAllowance(ctx, key, now).Balance(ctx, ownerID, limit)
}

func (e *Engine) MeteredSpend(ctx context.Context, ownerID, key string, limit int, reason, ref string, now time.Time) (SpendResult, error) {
	return e.MeteredAllowance(ctx, key, now).Spend(ctx, ownerID, limit, reason, ref)
}

func (e *Engine) MeteredSpendWithReceipt(ctx context.Context, ownerID, key string, limit int, reason, ref string, now time.Time) (SpendReceipt, error) {
	return e.MeteredAllowance(ctx, key, now).SpendWithReceipt(ctx, ownerID, limit, reason, ref)
}

// Keep unused import check satisfied when referencing entitlementkit in future extensions.
var _ = entitlementkit.Unlimited
