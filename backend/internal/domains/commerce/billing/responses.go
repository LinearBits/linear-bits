package billing

import (
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

type checkoutURLResponse struct {
	URL       string `json:"url"`
	SessionID string `json:"session_id"`
}

type checkoutClientSecretResponse struct {
	ClientSecret string `json:"client_secret"`
	SessionID    string `json:"session_id"`
}

type creditPacksResponse struct {
	Packs []CreditPack `json:"packs"`
}

type billingPortalResponse struct {
	URL string `json:"url"`
}

type cancelOffersResponse struct {
	Offers []string `json:"offers"`
}

type cancelIntentResponse struct {
	Recorded     bool   `json:"recorded"`
	OfferApplied bool   `json:"offer_applied"`
	Error        string `json:"error,omitempty"`
}

type billingEntitlementsResponse struct {
	ProfileID           string                            `json:"profile_id"`
	PlanID              string                            `json:"plan_id"`
	EffectivePlanID     string                            `json:"effective_plan_id"`
	SubscriptionStatus  string                            `json:"subscription_status"`
	CurrentPeriodEnd    *time.Time                        `json:"current_period_end"`
	Flags               map[string]bool                   `json:"flags"`
	Limits              map[string]int                    `json:"limits"`
	Balances            map[string]int                    `json:"balances"`
	UnavailableBalances []string                          `json:"unavailable_balances"`
	Content             map[string]bool                   `json:"content"`
	Addons              []entitlementkit.SubscriptionItem `json:"addons"`
	IsAdmin             bool                              `json:"is_admin"`
	PortalAvailable     bool                              `json:"portal_available"`
	TrialEligible       bool                              `json:"trial_eligible"`
	CancelAtPeriodEnd   bool                              `json:"cancel_at_period_end"`
	CancelAt            *time.Time                        `json:"cancel_at"`
	RefundedPeriodEnd   *time.Time                        `json:"refunded_period_end"`
	CompanyAccessUntil  *time.Time                        `json:"company_access_until"`
}

type billingUsageResponse struct {
	Meters         map[string]map[string]int    `json:"meters"`
	MeterMeta      map[string]any               `json:"meter_meta"`
	StandingLimits map[string]int               `json:"standing_limits"`
	LedgerMeter    string                       `json:"ledger_meter"`
	Ledger         []entitlementkit.LedgerEntry `json:"ledger"`
}

type billingPurchasesResponse struct {
	Purchases []entitlementkit.Purchase `json:"purchases"`
}

type addonAttachedResponse struct {
	OfferID  string `json:"offer_id"`
	Quantity int    `json:"quantity"`
}

type promoInvalidResponse struct {
	Valid   bool   `json:"valid"`
	Code    string `json:"code"`
	Reason  string `json:"reason"`
	Message string `json:"message"`
}

type promoValidResponse struct {
	Valid        bool     `json:"valid"`
	Code         string   `json:"code"`
	TrialDays    int      `json:"trial_days"`
	Headline     string   `json:"headline"`
	Description  string   `json:"description"`
	PlanIDs      []string `json:"plan_ids"`
	Intervals    []string `json:"intervals"`
	CardRequired bool     `json:"card_required"`
	ExpiresAt    *string  `json:"expires_at"`
}

type promoRejectionResponse struct {
	Error  string `json:"error"`
	Reason string `json:"reason"`
}

type adminPaymentsResponse struct {
	Payments         []paymentView  `json:"payments"`
	Refunds          []RefundRecord `json:"refunds"`
	StripeCustomerID string         `json:"stripe_customer_id"`
}

type adminRefundResponse struct {
	Refund RefundRecord `json:"refund"`
}

type adminCancelSubscriptionResponse struct {
	Action            string `json:"action"`
	CancelAtPeriodEnd bool   `json:"cancel_at_period_end"`
	Status            string `json:"status"`
}

type adminExtendTrialResponse struct {
	TrialEnd time.Time `json:"trial_end"`
	Status   string    `json:"status"`
	Replayed bool      `json:"replayed,omitempty"`
}

type billingValueSummaryResponse struct {
	PlanID     string                `json:"planId"`
	Metrics    BillingValueMetrics   `json:"metrics"`
	Pricing    BillingPlanComparison `json:"pricing"`
	Highlights []string              `json:"highlights"`
}
