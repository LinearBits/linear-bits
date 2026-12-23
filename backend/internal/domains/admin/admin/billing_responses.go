package admin

import (
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

type billingCatalogResponse struct {
	Services     []entitlementkit.Service        `json:"services"`
	Entitlements []entitlementkit.EntitlementDef `json:"entitlements"`
	Plans        []entitlementkit.Plan           `json:"plans"`
	Offers       []entitlementkit.Offer          `json:"offers"`
	PlanPrices   []adminPlanPrice                `json:"plan_prices"`
	GrantRules   []entitlementkit.GrantRule      `json:"grant_rules"`
	Paywalls     []entitlementkit.Paywall        `json:"paywalls"`
}

type planPriceMutationResponse struct {
	OK        bool   `json:"ok"`
	ID        string `json:"id"`
	PriceBook string `json:"price_book"`
	Interval  string `json:"interval"`
}

type adminGrantCreateResponse struct {
	OK       bool   `json:"ok"`
	ID       string `json:"id"`
	Replayed bool   `json:"replayed"`
}

type adminGrantsListResponse struct {
	Rows  []adminGrantRow `json:"rows"`
	Total int             `json:"total"`
}

type adminGrantRevokeResponse struct {
	OK                  bool      `json:"ok"`
	ID                  string    `json:"id"`
	RevokedAt           time.Time `json:"revoked_at"`
	ReversedMeterAmount int       `json:"reversed_meter_amount"`
}

type balanceConflictResponse struct {
	Error   string `json:"error"`
	Balance int    `json:"balance"`
}

type creditAdjustResponse struct {
	Balance int  `json:"balance"`
	OK      bool `json:"ok"`
}

type learnTokensWalletResponse struct {
	ProfileID string                       `json:"profile_id"`
	PlanID    string                       `json:"plan_id"`
	Balance   int                          `json:"balance"`
	Allowance int                          `json:"allowance"`
	Cap       int                          `json:"cap"`
	Unlimited bool                         `json:"unlimited"`
	PeriodRef string                       `json:"period_ref"`
	PeriodEnd time.Time                    `json:"period_end"`
	Ledger    []entitlementkit.LedgerEntry `json:"ledger"`
	Unlocks   []entitlementkit.TokenUnlock `json:"unlocks"`
}

type learnTokensAdjustResponse struct {
	OK        bool   `json:"ok"`
	ProfileID string `json:"profile_id"`
	Delta     int    `json:"delta"`
	Balance   int    `json:"balance"`
}

type tokenPricesListResponse struct {
	Prices []entitlementkit.TokenPrice `json:"prices"`
}

type tokenPriceUpsertResponse struct {
	OK        bool   `json:"ok"`
	ActionKey string `json:"action_key"`
}

type catalogPlanOption struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	Active bool   `json:"active"`
}

type catalogOfferOption struct {
	ID     string `json:"id"`
	Title  string `json:"title"`
	Kind   string `json:"kind"`
	Active bool   `json:"active"`
}

type planFeaturesListResponse struct {
	Plans    []catalogPlanOption            `json:"plans"`
	Offers   []catalogOfferOption           `json:"offers"`
	Features []planFeatureRow               `json:"features"`
	Modules  []entitlementkit.FeatureModule `json:"modules"`
}

type usageLimitsListResponse struct {
	Plans   []catalogPlanOption  `json:"plans"`
	Offers  []catalogOfferOption `json:"offers"`
	Limits  []usageLimitRow      `json:"limits"`
	Periods []string             `json:"periods"`
}

type planTemplatesListResponse struct {
	Rows  []adminPlanTemplate `json:"rows"`
	Total int                 `json:"total"`
}

type refundLedgerResponse struct {
	Rows   []refundLedgerRow     `json:"rows"`
	Total  int                   `json:"total"`
	Totals []refundCurrencyTotal `json:"totals"`
}

type subscriptionEventsResponse struct {
	Rows  []subscriptionEventRow `json:"rows"`
	Total int                    `json:"total"`
	Types []string               `json:"types"`
}

type pastDueListResponse struct {
	Rows  []pastDueRow `json:"rows"`
	Total int          `json:"total"`
}

type payingSeriesResponse struct {
	Points  []payingPoint `json:"points"`
	Current int           `json:"current"`
	Days    int           `json:"days"`
}
