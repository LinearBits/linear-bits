package entitlement

import "github.com/LinearBits/linear-bits/internal/platform/entitlementkit"

// Offer kinds.
const (
	OfferAddonRecurring = entitlementkit.OfferAddonRecurring
	OfferPackOneTime    = entitlementkit.OfferPackOneTime
	OfferProductOneTime = entitlementkit.OfferProductOneTime
)

// PurchaseRefunded is the billing.purchases status of a purchase whose payment
// was fully refunded or disputed. Only 'completed' rows grant offer access.
const PurchaseRefunded = entitlementkit.PurchaseRefunded

// Grant source kinds stored on billing.grants.
const (
	GrantPurchase = entitlementkit.GrantPurchase
	GrantAdmin    = entitlementkit.GrantAdmin
	GrantPromo    = entitlementkit.GrantPromo
	GrantReferral = entitlementkit.GrantReferral
	// GrantToken is an unlock funded by the learn_tokens meter rather than
	// money. Its grant row always carries an expires_at.
	GrantToken = entitlementkit.GrantToken
)

// Grant rule source kinds.
const (
	RuleSourcePlan  = entitlementkit.RuleSourcePlan
	RuleSourceOffer = entitlementkit.RuleSourceOffer
)

type Service = entitlementkit.Service
type EntitlementDef = entitlementkit.EntitlementDef
type TokenPrice = entitlementkit.TokenPrice
type PlanPrice = entitlementkit.PlanPrice
type Plan = entitlementkit.Plan
type PlanAllowance = entitlementkit.PlanAllowance
type Offer = entitlementkit.Offer
type GrantRule = entitlementkit.GrantRule
type Paywall = entitlementkit.Paywall
type SubscriptionItem = entitlementkit.SubscriptionItem
type Grant = entitlementkit.Grant
type Purchase = entitlementkit.Purchase
type Catalog = entitlementkit.Catalog
type PricingContext = entitlementkit.PricingContext
type SpendResult = entitlementkit.SpendResult
type LedgerEntry = entitlementkit.LedgerEntry
