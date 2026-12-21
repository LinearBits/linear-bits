package entitlementkit

import (
	"context"
	"errors"
	"slices"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/shared/planaccess"
)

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

// MaxMeterBalance caps integer meter balances and single adjustments (Postgres int32 max).
const MaxMeterBalance = 1<<31 - 1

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

type SpendReceipt struct {
	OK        bool
	Balance   int
	ChargedAt time.Time
	Replayed  bool
}

type LedgerEntry struct {
	ID        int64     `json:"id"`
	Delta     int       `json:"delta"`
	Reason    string    `json:"reason"`
	RefID     string    `json:"ref_id"`
	PeriodRef string    `json:"period_ref"`
	CreatedAt time.Time `json:"created_at"`
}

// AdminCreateGrantParams is the atomic admin grant path used by the catalog UI.
type AdminCreateGrantParams struct {
	ProfileID      string
	ActorProfileID string
	EntitlementKey string
	ContentRefType string
	ContentRefID   string
	// MeterAmount, when non-nil, adjusts the meter ledger only. The grant row
	// stores Amount=nil so Resolve Limits are not double-inflated.
	MeterAmount *int
	Reason      string
	ExpiresAt   *time.Time
	Replace     bool
	// OperationRef names the operator's intent (derived from the request's
	// Idempotency-Key). A second call with the same ref returns the first
	// grant with Replayed set and writes nothing. Empty means unkeyed.
	OperationRef string
}

var (
	ErrAdminGrantInvalid     = errors.New("invalid admin grant")
	ErrAdminGrantNotFound    = errors.New("admin grant not found")
	ErrAdminGrantNotActive   = errors.New("admin grant is not active")
	ErrAdminGrantWrongSource = errors.New("only admin grants can be revoked")
	ErrAdminGrantLegacyMeter = errors.New("meter grant has no durable operation reference")
	// ErrAdminGrantKeyReused means an Idempotency-Key already created a grant
	// with different terms. Answering with the first grant would tell the
	// operator that a grant they never made had landed.
	ErrAdminGrantKeyReused = errors.New("idempotency key was already used for a different grant")
)

type AdminGrantMutation struct {
	ID                  string
	ProfileID           string
	EntitlementKey      string
	ContentRefType      string
	ContentRefID        string
	Reason              string
	RevocationReason    string
	RevokedAt           time.Time
	MeterAmount         int
	ReversedMeterAmount int
	ReplacedGrantIDs    []string
	// Replayed is set when OperationRef matched an earlier grant: the
	// mutation describes that grant and nothing was written this time.
	Replayed bool
}

// AdminGrantAudit writes the operator audit row in the grant mutation's transaction.
type AdminGrantAudit func(context.Context, audit.Executor, AdminGrantMutation) error

// ErrAllowanceUnavailable means the engine could not say what is left.
var ErrAllowanceUnavailable = errors.New("usage allowance unavailable")

// AllowancePeriods are the reset periods a usage limit can run on. The admin
// writes these to billing.entitlements.reset_period.
var AllowancePeriods = []string{"day", "week", "month", "never"}

// NormalizeAllowancePeriod maps a stored reset_period onto a supported key.
func NormalizeAllowancePeriod(period string) string {
	return planaccess.NormalizeAllowancePeriod(period)
}

// AllowancePeriodRef is the claim prefix for now's period and when the next one starts.
func AllowancePeriodRef(period string, now time.Time) (ref string, resetsAt *time.Time) {
	return planaccess.AllowancePeriodRef(period, now)
}

// TokenUnlockMinWindow floors how long a token-funded unlock lasts.
const TokenUnlockMinWindow = 72 * time.Hour

var (
	ErrTokenActionUnknown       = errors.New("token action unavailable")
	ErrInsufficientTokens       = errors.New("insufficient tokens")
	ErrTokenActionNotUnlock     = errors.New("token action is not an unlock")
	ErrTokenActionNotUsage      = errors.New("token action is not a consumable")
	ErrTokenPriceChanged        = errors.New("token price changed")
	ErrTokenExpectedCostInvalid = errors.New("expected_cost must be a non-negative integer")
	ErrTokenUnlockRevoked       = errors.New("token unlock revoked")
)

// TokenPeriodRef is the ledger period key for the calendar month containing now, in UTC.
func TokenPeriodRef(now time.Time) string {
	return "month:" + now.UTC().Format("2006-01")
}

// TokenPeriodEnd is the first instant of the next UTC month.
func TokenPeriodEnd(now time.Time) time.Time {
	utc := now.UTC()
	return time.Date(utc.Year(), utc.Month(), 1, 0, 0, 0, 0, time.UTC).AddDate(0, 1, 0)
}

// TokenUnlockExpiry is when an unlock bought at now stops granting access.
func TokenUnlockExpiry(now time.Time) time.Time {
	expires := TokenPeriodEnd(now)
	if floor := now.UTC().Add(TokenUnlockMinWindow); floor.After(expires) {
		return floor
	}
	return expires
}

// TokenState is the account's token standing for one period.
type TokenState struct {
	Balance   int       `json:"balance"`
	Allowance int       `json:"allowance"`
	Cap       int       `json:"cap"`
	Unlimited bool      `json:"unlimited"`
	PeriodRef string    `json:"period_ref"`
	PeriodEnd time.Time `json:"period_end"`
}

// TokenUnlock is one live token-funded unlock.
type TokenUnlock struct {
	ActionKey  string    `json:"action_key"`
	TargetKind string    `json:"target_kind"`
	TargetID   string    `json:"target_id"`
	ExpiresAt  time.Time `json:"expires_at"`
}

// TokenSpendResult reports the outcome of a spend attempt.
type TokenSpendResult struct {
	Cost            int       `json:"cost"`
	Balance         int       `json:"balance"`
	Allowance       int       `json:"-"`
	Unlimited       bool      `json:"unlimited"`
	AlreadyUnlocked bool      `json:"already_unlocked"`
	ExpiresAt       time.Time `json:"expires_at,omitempty"`
	PeriodEnd       time.Time `json:"-"`
	ChargedAt       time.Time `json:"-"`
}

// TokenUsageAction is what one priced action cost an account over a period.
type TokenUsageAction struct {
	ActionKey string `json:"action_key"`
	Count     int    `json:"count"`
	Tokens    int    `json:"tokens"`
}

// TokenUsage is one period's spending, read off the ledger.
type TokenUsage struct {
	Spent        int                `json:"spent"`
	FirstSpendAt *time.Time         `json:"first_spend_at,omitempty"`
	Actions      []TokenUsageAction `json:"actions"`
}

// TokenWallet is an account's token standing with what its tokens bought.
// Usage only describes, and is never an input to a charge: it is nil for an
// unlimited wallet and when it could not be read.
type TokenWallet struct {
	State   TokenState
	Unlocks []TokenUnlock
	Usage   *TokenUsage
}

// AddonAccessStatuses returns a copy of the add-on statuses that keep access
// through their current_period_end (mirroring planaccess.EffectivePlanIDAt).
func AddonAccessStatuses() []string {
	return []string{"active", "trialing", "past_due", "unpaid"}
}

// AddonStatusGrantsAccess reports whether an add-on item in this status keeps
// access through its current_period_end.
func AddonStatusGrantsAccess(status string) bool {
	return slices.Contains(AddonAccessStatuses(), strings.ToLower(strings.TrimSpace(status)))
}
