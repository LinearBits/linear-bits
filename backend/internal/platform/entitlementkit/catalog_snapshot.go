package entitlementkit

import "time"

// CatalogSnapshot is the immutable, point-in-time snapshot of billing catalog
// tables loaded by commerce/billing and cached by commerce/entitlement.
type CatalogSnapshot struct {
	Version             string
	LoadedAt            time.Time
	Services            []Service
	Entitlements        map[string]EntitlementDef
	Plans               map[string]Plan
	PlanPriceAliases    map[string]string
	PlanPriceAliasBooks map[string]string
	PriceBookCountries  map[string]map[string]bool
	PlanOrder           []string
	Offers              map[string]Offer
	GrantRules          []GrantRule
	Paywalls            map[string]Paywall
	TokenPrices         map[string]TokenPrice
}
