// Package billingkit holds pure billing plan constants, subscription snapshots,
// and formatting/normalization helpers shared between commerce/billing, admin,
// and enterprise bridges without domain-to-domain imports.
package billingkit

import (
	"context"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/shared/planaccess"
)

const (
	PlanFree    = planaccess.PlanFree
	PlanStarter = planaccess.PlanStarter
	PlanPro     = planaccess.PlanPro

	PriceBookStandard = "standard"
	PriceBookAccess   = "access"
)

var promoCodePattern = regexp.MustCompile(`^[A-Z0-9][A-Z0-9_-]{2,31}$`)

// BillingState is the subscription snapshot stored on a profile.
type BillingState struct {
	ProfileID            string     `json:"profile_id"`
	PlanID               string     `json:"plan_id"`
	SubscriptionStatus   string     `json:"subscription_status"`
	StripeCustomerID     string     `json:"stripe_customer_id"`
	StripeSubscriptionID string     `json:"stripe_subscription_id"`
	CurrentPeriodEnd     *time.Time `json:"current_period_end"`
	PriceBook            string     `json:"price_book"`
	CancelAtPeriodEnd    bool       `json:"cancel_at_period_end"`
	CancelAt             *time.Time `json:"cancel_at"`
	AccessRevokedThrough *time.Time `json:"access_revoked_through"`
	// CompanyAccessUntil is the end of a company seat's Pro, kept apart from
	// the member's own subscription, which every other field here describes.
	CompanyAccessUntil *time.Time `json:"company_access_until"`
}

// AccessPlan is the plan, status and period end that decide access at now,
// with a live company seat counted.
func (s BillingState) AccessPlan(now time.Time) (string, string, *time.Time) {
	return planaccess.WithCompanySeat(s.PlanID, s.SubscriptionStatus, s.CurrentPeriodEnd, s.CompanyAccessUntil, now)
}

// RefundTotals is the aggregate the ops dashboard shows.
type RefundTotals struct {
	Count30d       int   `json:"count_30d"`
	AmountCents30d int64 `json:"amount_cents_30d"`
	NonUSDCount30d int   `json:"non_usd_count_30d"`
	CountAll       int   `json:"count_all"`
	AmountCentsAll int64 `json:"amount_cents_all"`
	NonUSDCountAll int   `json:"non_usd_count_all"`
}

// RegionalPriceCandidate describes one active Pro price row under validation.
type RegionalPriceCandidate struct {
	Interval      string
	PriceCents    int
	StripePriceID string
}

// StaleSubscription identifies a profile carrying an active Stripe
// subscription that has not heard from Stripe recently.
type StaleSubscription struct {
	ProfileID      string
	SubscriptionID string
}

// ProfileContact is the minimal profile identity snapshot billing displays on
// refunds and company rosters.
type ProfileContact struct {
	DisplayName string
	Email       string
}

// NormalizePriceBook validates and normalizes a billing price book identifier.
func NormalizePriceBook(raw string) (string, bool) {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case PriceBookStandard:
		return PriceBookStandard, true
	case PriceBookAccess:
		return PriceBookAccess, true
	default:
		return "", false
	}
}

// NormalizePlanID maps unknown values to free.
func NormalizePlanID(planID string) string { return planaccess.NormalizePlanID(planID) }

// EffectivePlanIDAt returns the active plan gating access at now.
func EffectivePlanIDAt(planID, subscriptionStatus string, periodEnd *time.Time, now time.Time) string {
	return planaccess.EffectivePlanIDAt(planID, subscriptionStatus, periodEnd, now)
}

// ApplyCreditsCatalog is the entitlement engine's plan table, which
// internal/domains/commerce/entitlement's Engine implements.
type ApplyCreditsCatalog interface {
	MonthlyApplyCreditsForPlanAt(ctx context.Context, planID, subscriptionStatus string, periodEnd *time.Time) int
}

// MonthlyApplyCreditsAt resolves monthly apply credits using engine if wired,
// otherwise falling back to the built-in plan table.
func MonthlyApplyCreditsAt(engine ApplyCreditsCatalog, planID, subscriptionStatus string, periodEnd *time.Time) int {
	if engine != nil {
		return engine.MonthlyApplyCreditsForPlanAt(context.Background(), planID, subscriptionStatus, periodEnd)
	}
	plan := EffectivePlanIDAt(planID, subscriptionStatus, periodEnd, time.Now().UTC())
	return entitlementkit.DefaultMeterLimit(plan, entitlementkit.MeterJobApplies)
}

// NormalizePromoCode trims and upper-cases a promo code and validates its shape.
func NormalizePromoCode(raw string) (string, bool) {
	code := strings.ToUpper(strings.TrimSpace(raw))
	return code, promoCodePattern.MatchString(code)
}

// PromoSharePath is the pricing link an operator hands out for a code.
func PromoSharePath(code string) string {
	return "/pricing?promo=" + url.QueryEscape(code)
}
