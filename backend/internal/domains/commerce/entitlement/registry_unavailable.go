package entitlement

import (
	"context"
	"fmt"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// NewUnavailableEngine returns an Engine whose catalog loads always fail and
// whose ledger is unattached. Intended for unit tests asserting fail-closed behavior.
func NewUnavailableEngine() *Engine {
	reg := &Registry{
		ttl: time.Hour,
		loader: func(context.Context) (*catalogSnapshot, error) {
			return nil, fmt.Errorf("database unavailable")
		},
	}
	e := &Engine{Registry: reg, resolveCache: map[string]resolveCacheEntry{}}
	reg.onInvalidate = func() { e.InvalidateResolveCache("") }
	return e
}

// NewMemoryEngine builds an Engine backed by an in-memory catalog snapshot
// (no database). Intended for unit tests of paywall gating and resolve paths.
func NewMemoryEngine(paywalls []Paywall, rules []GrantRule, ents map[string]EntitlementDef) *Engine {
	pwMap := make(map[string]Paywall, len(paywalls))
	for _, p := range paywalls {
		pwMap[entitlementkit.ContentKey(p.RefType, p.RefID)] = p
	}
	if ents == nil {
		ents = map[string]EntitlementDef{}
	}
	reg := &Registry{ttl: time.Hour}
	reg.cache = &catalogSnapshot{
		LoadedAt:            time.Now().UTC(),
		Paywalls:            pwMap,
		GrantRules:          rules,
		Entitlements:        ents,
		Plans:               map[string]Plan{planFree: {}, planStarter: {}, planPro: {}},
		PlanPriceAliases:    map[string]string{},
		PlanPriceAliasBooks: map[string]string{},
		PriceBookCountries:  map[string]map[string]bool{},
		PlanOrder:           []string{planFree, planStarter, planPro},
		Offers:              map[string]Offer{},
		TokenPrices:         map[string]TokenPrice{},
	}
	e := &Engine{Registry: reg, resolveCache: map[string]resolveCacheEntry{}}
	reg.onInvalidate = func() { e.InvalidateResolveCache("") }
	return e
}

// NewMemoryEngineWithTokenPrices builds an in-memory catalog whose token
// actions are priced, for tests outside this package that exercise spend
// surfaces. Without prices every spend is a 404, which is the correct default
// but makes the priced path unreachable.
func NewMemoryEngineWithTokenPrices(
	rules []GrantRule, ents map[string]EntitlementDef, prices []TokenPrice,
) *Engine {
	return NewMemoryEngineWithPaywallsAndTokenPrices(nil, rules, ents, prices)
}

// NewMemoryEngineWithPaywallsAndTokenPrices is the in-memory catalog for tests
// that need both halves of the shipped economy at once: content walls and a
// priced token meter. A wall alone leaves the meter off, which reads every
// problem as free to a signed-in account; prices alone leave nothing to gate.
func NewMemoryEngineWithPaywallsAndTokenPrices(
	paywalls []Paywall, rules []GrantRule, ents map[string]EntitlementDef, prices []TokenPrice,
) *Engine {
	e := NewMemoryEngine(paywalls, rules, ents)
	e.Registry.mu.Lock()
	for _, tp := range prices {
		e.Registry.cache.TokenPrices[tp.ActionKey] = tp
	}
	e.Registry.mu.Unlock()
	return e
}

// NewMemoryEngineWithPlans builds the focused in-memory catalog used by
// billing contract tests that need exact price-book rows.
func NewMemoryEngineWithPlans(plans []Plan) *Engine {
	return NewMemoryEngineWithPlanAliases(plans, nil, nil)
}

// NewMemoryEngineWithPlanAliases builds a focused in-memory catalog with
// historical Stripe Price mappings for webhook and portal contract tests.
func NewMemoryEngineWithPlanAliases(plans []Plan, aliases, aliasBooks map[string]string) *Engine {
	e := NewMemoryEngine(nil, nil, nil)
	e.Registry.mu.Lock()
	e.Registry.cache.Plans = map[string]Plan{}
	e.Registry.cache.PlanOrder = make([]string, 0, len(plans))
	for _, plan := range plans {
		e.Registry.cache.Plans[plan.ID] = plan
		e.Registry.cache.PlanOrder = append(e.Registry.cache.PlanOrder, plan.ID)
	}
	for priceID, planID := range aliases {
		e.Registry.cache.PlanPriceAliases[priceID] = planID
	}
	for priceID, priceBook := range aliasBooks {
		e.Registry.cache.PlanPriceAliasBooks[priceID] = priceBook
	}
	e.Registry.mu.Unlock()
	return e
}
