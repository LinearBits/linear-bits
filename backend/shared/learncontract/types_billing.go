package learncontract

import "time"

// EntitlementResolveOptions mirrors entitlementkit.ResolveOptions across HTTP.
type EntitlementResolveOptions struct {
	ProfileID          string     `json:"profile_id"`
	PlanID             string     `json:"plan_id"`
	SubscriptionStatus string     `json:"subscription_status"`
	CurrentPeriodEnd   *time.Time `json:"current_period_end,omitempty"`
	IsAdmin            bool       `json:"is_admin"`
}

// EntitlementResolved mirrors entitlementkit.Resolved across HTTP.
type EntitlementResolved struct {
	EffectivePlan  string          `json:"effective_plan"`
	Flags          map[string]bool `json:"flags"`
	Limits         map[string]int  `json:"limits"`
	Content        map[string]bool `json:"content,omitempty"`
	EarliestExpiry *time.Time      `json:"earliest_expiry,omitempty"`
}

// EntitlementServiceDTO mirrors entitlementkit.Service.
type EntitlementServiceDTO struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Description string `json:"description"`
	SortOrder   int    `json:"sort_order"`
	Active      bool   `json:"active"`
}

// EntitlementDefDTO mirrors entitlementkit.EntitlementDef.
type EntitlementDefDTO struct {
	Key                string `json:"key"`
	ServiceID          string `json:"service_id"`
	Kind               string `json:"kind"`
	Unit               string `json:"unit"`
	ResetPeriod        string `json:"reset_period"`
	Rollover           bool   `json:"rollover"`
	RolloverCapPeriods int    `json:"rollover_cap_periods,omitempty"`
	DisplayName        string `json:"display_name"`
	Description        string `json:"description"`
	Active             bool   `json:"active"`
}

// EntitlementPlanPriceDTO mirrors entitlementkit.PlanPrice.
type EntitlementPlanPriceDTO struct {
	PriceBook        string `json:"price_book"`
	Interval         string `json:"interval"`
	PriceCents       int    `json:"price_cents"`
	Currency         string `json:"currency"`
	StripeConfigured bool   `json:"stripe_configured"`
	TrialDays        int    `json:"trial_days"`
	SortOrder        int    `json:"sort_order"`
	Visible          bool   `json:"visible"`
	Active           bool   `json:"active"`
}

// EntitlementPlanAllowanceDTO mirrors entitlementkit.PlanAllowance.
type EntitlementPlanAllowanceDTO struct {
	Limit  int    `json:"limit"`
	Period string `json:"period"`
}

// EntitlementPlanDTO mirrors entitlementkit.Plan.
type EntitlementPlanDTO struct {
	ID          string                                `json:"id"`
	Name        string                                `json:"name"`
	PriceCents  int                                   `json:"price_cents"`
	Currency    string                                `json:"currency"`
	Interval    string                                `json:"interval"`
	Description string                                `json:"description"`
	Features    []string                              `json:"features"`
	TrialDays   int                                   `json:"trial_days"`
	Highlight   bool                                  `json:"highlight,omitempty"`
	SortOrder   int                                   `json:"sort_order"`
	Visible     bool                                  `json:"visible"`
	Active      bool                                  `json:"active"`
	Prices      []EntitlementPlanPriceDTO             `json:"prices,omitempty"`
	Allowances  map[string]EntitlementPlanAllowanceDTO `json:"allowances"`
}

// EntitlementOfferDTO mirrors entitlementkit.Offer.
type EntitlementOfferDTO struct {
	ID               string `json:"id"`
	Kind             string `json:"kind"`
	Title            string `json:"title"`
	Description      string `json:"description"`
	PriceCents       int    `json:"price_cents"`
	Currency         string `json:"currency"`
	StripeConfigured bool   `json:"stripe_configured,omitempty"`
	RefType          string `json:"ref_type,omitempty"`
	RefID            string `json:"ref_id,omitempty"`
	MaxQuantity      int    `json:"max_quantity"`
	SortOrder        int    `json:"sort_order"`
	Visible          bool   `json:"visible"`
	Active           bool   `json:"active"`
}

// EntitlementGrantRuleDTO mirrors entitlementkit.GrantRule.
type EntitlementGrantRuleDTO struct {
	ID             int64  `json:"id"`
	SourceKind     string `json:"source_kind"`
	SourceID       string `json:"source_id"`
	EntitlementKey string `json:"entitlement_key"`
	Amount         *int   `json:"amount,omitempty"`
	ContentRefType string `json:"content_ref_type"`
	ContentRefID   string `json:"content_ref_id"`
}

// EntitlementPaywallDTO mirrors entitlementkit.Paywall.
type EntitlementPaywallDTO struct {
	ID                  int64  `json:"id"`
	RefType             string `json:"ref_type"`
	RefID               string `json:"ref_id"`
	RequiredEntitlement string `json:"required_entitlement,omitempty"`
	RequiredOfferID     string `json:"required_offer_id,omitempty"`
	Preview             bool   `json:"preview"`
}

// EntitlementTokenPriceDTO mirrors entitlementkit.TokenPrice.
type EntitlementTokenPriceDTO struct {
	ActionKey   string `json:"action_key"`
	TargetKind  string `json:"target_kind"`
	Cost        int    `json:"cost"`
	DisplayName string `json:"display_name"`
	Description string `json:"description,omitempty"`
	Active      bool   `json:"active"`
}

// EntitlementCatalogSnapshot mirrors entitlementkit.CatalogSnapshot across HTTP.
type EntitlementCatalogSnapshot struct {
	Version             string                              `json:"version"`
	LoadedAt            time.Time                           `json:"loaded_at"`
	Services            []EntitlementServiceDTO             `json:"services"`
	Entitlements        map[string]EntitlementDefDTO        `json:"entitlements"`
	Plans               map[string]EntitlementPlanDTO       `json:"plans"`
	PlanPriceAliases    map[string]string                   `json:"plan_price_aliases,omitempty"`
	PlanPriceAliasBooks map[string]string                   `json:"plan_price_alias_books,omitempty"`
	PriceBookCountries  map[string]map[string]bool          `json:"price_book_countries,omitempty"`
	PlanOrder           []string                            `json:"plan_order"`
	Offers              map[string]EntitlementOfferDTO      `json:"offers"`
	GrantRules          []EntitlementGrantRuleDTO           `json:"grant_rules"`
	Paywalls            map[string]EntitlementPaywallDTO    `json:"paywalls"`
	TokenPrices         map[string]EntitlementTokenPriceDTO `json:"token_prices"`
}

// EntitlementAllowanceDTO mirrors entitlementkit.Allowance across HTTP.
type EntitlementAllowanceDTO struct {
	Key       string     `json:"key"`
	Unlimited bool       `json:"unlimited"`
	Limit     int        `json:"limit"`
	Remaining int        `json:"remaining"`
	Period    string     `json:"period"`
	ResetsAt  *time.Time `json:"resets_at,omitempty"`
	ChargedAt time.Time  `json:"charged_at,omitzero"`
	Replayed  bool       `json:"replayed,omitempty"`
}

// EntitlementSpendResultDTO mirrors entitlementkit.SpendResult.
type EntitlementSpendResultDTO struct {
	OK      bool `json:"ok"`
	Balance int  `json:"balance"`
}

// EntitlementSpendReceiptDTO mirrors entitlementkit.SpendReceipt.
type EntitlementSpendReceiptDTO struct {
	OK        bool      `json:"ok"`
	Balance   int       `json:"balance"`
	ChargedAt time.Time `json:"charged_at,omitzero"`
	Replayed  bool      `json:"replayed"`
}

// TokenStateDTO mirrors entitlementkit.TokenState.
type TokenStateDTO struct {
	Balance   int       `json:"balance"`
	Allowance int       `json:"allowance"`
	Cap       int       `json:"cap"`
	PeriodRef string    `json:"period_ref"`
	PeriodEnd time.Time `json:"period_end"`
	Unlimited bool      `json:"unlimited"`
}

// TokenUnlockDTO mirrors entitlementkit.TokenUnlock.
type TokenUnlockDTO struct {
	ActionKey  string    `json:"action_key"`
	TargetKind string    `json:"target_kind"`
	TargetID   string    `json:"target_id"`
	ExpiresAt  time.Time `json:"expires_at,omitempty"`
}

// TokenUsageActionDTO mirrors entitlementkit.TokenUsageAction.
type TokenUsageActionDTO struct {
	ActionKey string `json:"action_key"`
	Count     int    `json:"count"`
	Tokens    int    `json:"tokens"`
}

// TokenUsageDTO mirrors entitlementkit.TokenUsage.
type TokenUsageDTO struct {
	Spent        int                   `json:"spent"`
	FirstSpendAt *time.Time            `json:"first_spend_at,omitempty"`
	Actions      []TokenUsageActionDTO `json:"actions"`
}

// TokenWalletDTO mirrors entitlementkit.TokenWallet.
type TokenWalletDTO struct {
	State   TokenStateDTO    `json:"state"`
	Unlocks []TokenUnlockDTO `json:"unlocks"`
	Usage   *TokenUsageDTO   `json:"usage,omitempty"`
}

// TokenSpendResultDTO mirrors entitlementkit.TokenSpendResult.
type TokenSpendResultDTO struct {
	Unlimited       bool      `json:"unlimited"`
	AlreadyUnlocked bool      `json:"already_unlocked"`
	Balance         int       `json:"balance"`
	Cost            int       `json:"cost"`
	Allowance       int       `json:"allowance"`
	PeriodEnd       time.Time `json:"period_end"`
	ChargedAt       time.Time `json:"charged_at,omitzero"`
	ExpiresAt       time.Time `json:"expires_at,omitempty"`
}

// IdentitySummaryDTO carries display/leaderboard identity fields from Core.
type IdentitySummaryDTO struct {
	ID          string `json:"id"`
	DisplayName string `json:"display_name"`
	AvatarSeed  string `json:"avatar_seed,omitempty"`
	IsAnonymous bool   `json:"is_anonymous"`
}
