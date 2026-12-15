package entitlement

import "time"

// Offer kinds.
const (
	OfferAddonRecurring = "addon_recurring"
	OfferPackOneTime    = "pack_one_time"
	OfferProductOneTime = "product_one_time"
)

// PurchaseRefunded is the billing.purchases status of a purchase whose payment
// was fully refunded or disputed. Only 'completed' rows grant offer access.
const PurchaseRefunded = "refunded"

// Grant source kinds stored on billing.grants.
const (
	GrantPurchase = "purchase"
	GrantAdmin    = "admin"
	GrantPromo    = "promo"
	GrantReferral = "referral"
	// GrantToken is an unlock funded by the learn_tokens meter rather than
	// money. Its grant row always carries an expires_at.
	GrantToken = "token"
)

// Grant rule source kinds.
const (
	RuleSourcePlan  = "plan"
	RuleSourceOffer = "offer"
)

type Service struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Description string `json:"description"`
	SortOrder   int    `json:"sort_order"`
	Active      bool   `json:"active"`
}

type EntitlementDef struct {
	Key         string `json:"key"`
	ServiceID   string `json:"service_id"`
	Kind        string `json:"kind"`
	Unit        string `json:"unit"`
	ResetPeriod string `json:"reset_period"`
	Rollover    bool   `json:"rollover"`
	// RolloverCapPeriods bounds accumulation for a rollover meter, in periods
	// of its own allowance: 3 with a 10/month allowance stops at 30. Zero means
	// uncapped, which is also what a pre-222 schema reads as.
	RolloverCapPeriods int    `json:"rollover_cap_periods,omitempty"`
	DisplayName        string `json:"display_name"`
	Description        string `json:"description"`
	Active             bool   `json:"active"`
}

// TokenPrice is one priced action from billing.token_prices. An inactive row is
// never loaded into the shared snapshot, which returns that surface to its
// pre-token gating; only the admin read (TokenPricesAll) carries inactive rows,
// so an operator can switch a deactivated action back on.
type TokenPrice struct {
	ActionKey   string `json:"action_key"`
	TargetKind  string `json:"target_kind"`
	Cost        int    `json:"cost"`
	DisplayName string `json:"display_name"`
	Description string `json:"description,omitempty"`
	Active      bool   `json:"active"`
}

// PlanPrice is one purchasable billing cycle for a plan, from billing.plan_prices.
//
// A plan sells exactly the intervals it has rows for. Absence of a row means the
// cycle is not sold, and callers must never fall back to another interval to
// fill the gap — billing a monthly price for a requested annual checkout is the
// failure mode this whole shape exists to make impossible.
type PlanPrice struct {
	PriceBook  string `json:"price_book"`
	Interval   string `json:"interval"`
	PriceCents int    `json:"price_cents"`
	Currency   string `json:"currency"`
	// StripePriceID is server-only. The public catalog is cached
	// `public, max-age=300`, so anything serialized here lands in shared caches;
	// clients get StripeConfigured instead, which is all they need to decide
	// whether to render the cycle.
	StripePriceID    string `json:"-"`
	StripeConfigured bool   `json:"stripe_configured"`
	// TrialDays is per cycle, not per plan: a 7-day trial is right for a yearly
	// price and hands over the entire first period on a weekly one.
	TrialDays int  `json:"trial_days"`
	SortOrder int  `json:"sort_order"`
	Visible   bool `json:"visible"`
	Active    bool `json:"active"`
}

type Plan struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	PriceCents  int    `json:"price_cents"`
	Currency    string `json:"currency"`
	Interval    string `json:"interval"`
	Description string `json:"description"`
	// Features is always sent (an empty list included): a plan stripped of
	// every feature must not read as "unknown" and fall back to a client's
	// bundled default.
	Features  []string `json:"features"`
	TrialDays int      `json:"trial_days"`
	Highlight bool     `json:"highlight,omitempty"`
	SortOrder int      `json:"sort_order"`
	Visible   bool     `json:"visible"`
	Active    bool     `json:"active"`
	// Prices is authoritative for every checkout and public price.
	Prices []PlanPrice `json:"prices,omitempty"`
	// Allowances is each active meter the plan grants, keyed by meter: the
	// amount Usage limits set and the meter's period. Pricing and upsell copy
	// read it so "500 runs a day" is never a literal that drifts from what
	// SpendAllowance enforces.
	Allowances map[string]PlanAllowance `json:"allowances"`
}

// PlanAllowance is one plan's grant of one meter. Limit is Unlimited (-1)
// for a NULL amount.
type PlanAllowance struct {
	Limit  int    `json:"limit"`
	Period string `json:"period"`
}

// PriceFor returns the active price row for an interval. Callers that need to
// know whether a cycle is sold at all should check ok rather than inspecting
// PriceCents, which is legitimately 0 for a free plan.
func (p Plan) PriceFor(interval string) (PlanPrice, bool) {
	return p.PriceForBook(interval, "standard")
}

// PriceForBook returns the active cycle for one regional price book. Empty
// price_book values are treated as standard for pre-migration test fixtures.
func (p Plan) PriceForBook(interval, priceBook string) (PlanPrice, bool) {
	priceBook = normalizePriceBook(priceBook)
	for _, pr := range p.Prices {
		if pr.Active && pr.Interval == interval && normalizePriceBook(pr.PriceBook) == priceBook {
			return pr, true
		}
	}
	return PlanPrice{}, false
}

func normalizePriceBook(priceBook string) string {
	if priceBook == "access" {
		return "access"
	}
	return "standard"
}

type Offer struct {
	ID               string `json:"id"`
	Kind             string `json:"kind"`
	Title            string `json:"title"`
	Description      string `json:"description"`
	PriceCents       int    `json:"price_cents"`
	Currency         string `json:"currency"`
	StripePriceID    string `json:"stripe_price_id,omitempty"`
	StripeConfigured bool   `json:"stripe_configured,omitempty"`
	RefType          string `json:"ref_type,omitempty"`
	RefID            string `json:"ref_id,omitempty"`
	MaxQuantity      int    `json:"max_quantity"`
	SortOrder        int    `json:"sort_order"`
	Visible          bool   `json:"visible"`
	Active           bool   `json:"active"`
}

type GrantRule struct {
	ID             int64  `json:"id"`
	SourceKind     string `json:"source_kind"`
	SourceID       string `json:"source_id"`
	EntitlementKey string `json:"entitlement_key"`
	Amount         *int   `json:"amount,omitempty"`
	ContentRefType string `json:"content_ref_type"`
	ContentRefID   string `json:"content_ref_id"`
}

type Paywall struct {
	ID                  int64  `json:"id"`
	RefType             string `json:"ref_type"`
	RefID               string `json:"ref_id"`
	RequiredEntitlement string `json:"required_entitlement,omitempty"`
	RequiredOfferID     string `json:"required_offer_id,omitempty"`
	Preview             bool   `json:"preview"`
}

type SubscriptionItem struct {
	ID                       string     `json:"id"`
	ProfileID                string     `json:"profile_id"`
	OfferID                  string     `json:"offer_id"`
	Quantity                 int        `json:"quantity"`
	StripeSubscriptionItemID string     `json:"stripe_subscription_item_id,omitempty"`
	StripeSubscriptionID     string     `json:"stripe_subscription_id,omitempty"`
	Status                   string     `json:"status"`
	CurrentPeriodEnd         *time.Time `json:"current_period_end,omitempty"`
}

type Grant struct {
	ID             string     `json:"id"`
	ProfileID      string     `json:"profile_id"`
	SourceKind     string     `json:"source_kind"`
	SourceID       string     `json:"source_id,omitempty"`
	EntitlementKey string     `json:"entitlement_key,omitempty"`
	ContentRefType string     `json:"content_ref_type,omitempty"`
	ContentRefID   string     `json:"content_ref_id,omitempty"`
	Amount         *int       `json:"amount,omitempty"`
	StartsAt       *time.Time `json:"starts_at,omitempty"`
	ExpiresAt      *time.Time `json:"expires_at,omitempty"`
	StripeRef      string     `json:"stripe_ref,omitempty"`
}

type Purchase struct {
	ID              string    `json:"id"`
	ProfileID       string    `json:"profile_id"`
	OfferID         string    `json:"offer_id"`
	StripeSessionID string    `json:"stripe_session_id,omitempty"`
	AmountCents     int       `json:"amount_cents"`
	Status          string    `json:"status"`
	CreatedAt       time.Time `json:"created_at"`
}

type Catalog struct {
	Services        []Service        `json:"services"`
	Entitlements    []EntitlementDef `json:"entitlements"`
	Plans           []Plan           `json:"plans"`
	Offers          []Offer          `json:"offers"`
	Enabled         bool             `json:"enabled"`
	CheckoutEnabled bool             `json:"checkout_enabled"`
	WebhookEnabled  bool             `json:"webhook_enabled"`
	PricingContext  *PricingContext  `json:"pricing_context,omitempty"`
}

type PricingContext struct {
	PriceBook       string  `json:"price_book"`
	CountryCode     *string `json:"country_code"`
	BaseCurrency    string  `json:"base_currency"`
	AdaptivePricing bool    `json:"adaptive_pricing"`
	// Stripe Checkout adds tax to the charge (STRIPE_AUTOMATIC_TAX).
	AutomaticTax bool `json:"automatic_tax"`
}

type SpendResult struct {
	OK      bool `json:"ok"`
	Balance int  `json:"balance"`
}

type LedgerEntry struct {
	ID        int64     `json:"id"`
	Delta     int       `json:"delta"`
	Reason    string    `json:"reason"`
	RefID     string    `json:"ref_id"`
	PeriodRef string    `json:"period_ref"`
	CreatedAt time.Time `json:"created_at"`
}
