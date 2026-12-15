package billing

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/stripe/stripe-go/v82"
)

// Ineligibility reasons. The learner preview and the checkout 422 answer with
// the same words so the client can render one message table.
const (
	PromoReasonUnknown             = "unknown"
	PromoReasonInactive            = "inactive"
	PromoReasonNotStarted          = "not_started"
	PromoReasonExpired             = "expired"
	PromoReasonExhausted           = "exhausted"
	PromoReasonPlanNotEligible     = "plan_not_eligible"
	PromoReasonIntervalNotEligible = "interval_not_eligible"
	PromoReasonAlreadyUsed         = "already_used"
	PromoReasonNotNewCustomer      = "not_new_customer"
)

var promoCodePattern = regexp.MustCompile(`^[A-Z0-9][A-Z0-9_-]{2,31}$`)

// ErrPromoEligibilityUnavailable means the new-customer check could not reach
// Stripe. Checkout refuses rather than silently dropping the advertised trial.
var ErrPromoEligibilityUnavailable = errors.New("could not verify promo code eligibility — try again")

// PromoRejection is a code that exists in the request but cannot be applied.
type PromoRejection struct{ Reason string }

func (e *PromoRejection) Error() string { return PromoReasonMessage(e.Reason) }

// NormalizePromoCode trims and upper-cases what a form or URL carried and
// reports whether it has the shape of a code at all.
func NormalizePromoCode(raw string) (string, bool) {
	code := strings.ToUpper(strings.TrimSpace(raw))
	return code, promoCodePattern.MatchString(code)
}

// PromoHeadline is the offer in the words the pricing page shows.
func PromoHeadline(trialDays int) string {
	switch {
	case trialDays >= 28 && trialDays <= 31:
		return "First month free"
	case trialDays == 14:
		return "First 2 weeks free"
	case trialDays == 1:
		return "First day free"
	default:
		return fmt.Sprintf("First %d days free", trialDays)
	}
}

// PromoSharePath is the link an operator hands out for a code.
func PromoSharePath(code string) string {
	return "/pricing?promo=" + url.QueryEscape(code)
}

// PromoReasonMessage is the sentence shown for an ineligibility reason.
func PromoReasonMessage(reason string) string {
	switch reason {
	case PromoReasonInactive:
		return "This promo code is no longer active."
	case PromoReasonNotStarted:
		return "This promo code isn't active yet."
	case PromoReasonExpired:
		return "This promo code has expired."
	case PromoReasonExhausted:
		return "This promo code has been fully redeemed."
	case PromoReasonPlanNotEligible:
		return "This promo code doesn't apply to this plan."
	case PromoReasonIntervalNotEligible:
		return "This promo code doesn't apply to this billing cycle."
	case PromoReasonAlreadyUsed:
		return "You've already used this promo code."
	case PromoReasonNotNewCustomer:
		return "This promo code is for new subscribers only."
	default:
		return "We don't recognise that promo code."
	}
}

// PromoCode is the stored offer.
type PromoCode struct {
	ID               string
	Code             string
	Description      string
	TrialDays        int
	PlanIDs          []string
	Intervals        []string
	NewCustomersOnly bool
	MaxRedemptions   *int
	PerCustomerLimit int
	StartsAt         *time.Time
	ExpiresAt        *time.Time
	Active           bool
	ArchivedAt       *time.Time
}

// PromoUsage is what the capacity rules count.
type PromoUsage struct {
	// Held spends max_redemptions: trialing, converted and canceled
	// redemptions, plus profiles holding a started one younger than 24 h.
	Held int
	// Customer counts the asking profile's trialing, converted and canceled
	// redemptions of this code.
	Customer int
}

// promoCheck is everything promoIneligibility weighs besides the code.
type promoCheck struct {
	PlanID     string
	Interval   string
	Now        time.Time
	Usage      PromoUsage
	SignedIn   bool
	PaidBefore bool
}

// promoIneligibility returns "" when the code may be applied, otherwise the
// first reason it may not, most general first.
func promoIneligibility(c *PromoCode, in promoCheck) string {
	if c == nil {
		return PromoReasonUnknown
	}
	if c.ArchivedAt != nil || !c.Active {
		return PromoReasonInactive
	}
	if c.StartsAt != nil && in.Now.Before(*c.StartsAt) {
		return PromoReasonNotStarted
	}
	if c.ExpiresAt != nil && !in.Now.Before(*c.ExpiresAt) {
		return PromoReasonExpired
	}
	if in.PlanID != "" && !slices.Contains(c.PlanIDs, in.PlanID) {
		return PromoReasonPlanNotEligible
	}
	if in.Interval != "" && !slices.Contains(c.Intervals, in.Interval) {
		return PromoReasonIntervalNotEligible
	}
	if c.MaxRedemptions != nil && in.Usage.Held >= *c.MaxRedemptions {
		return PromoReasonExhausted
	}
	if !in.SignedIn {
		return ""
	}
	limit := c.PerCustomerLimit
	if limit < 1 {
		limit = 1
	}
	if in.Usage.Customer >= limit {
		return PromoReasonAlreadyUsed
	}
	if c.NewCustomersOnly && in.PaidBefore {
		return PromoReasonNotNewCustomer
	}
	return ""
}

// checkoutTrialDays picks the trial a plan Checkout starts with.
func checkoutTrialDays(planTrial int, everSubscribed bool, lookupErr error, promo *PromoCode) (int, error) {
	trial := trialDaysAfterEligibility(planTrial, everSubscribed, lookupErr)
	if promo == nil {
		if planTrial > 0 && lookupErr != nil {
			return 0, ErrTrialEligibilityUnavailable
		}
		return trial, nil
	}
	if promo.NewCustomersOnly {
		if lookupErr != nil {
			return 0, ErrPromoEligibilityUnavailable
		}
		if everSubscribed {
			return 0, &PromoRejection{Reason: PromoReasonNotNewCustomer}
		}
	}
	if planTrial > promo.TrialDays && lookupErr != nil {
		return 0, ErrTrialEligibilityUnavailable
	}
	return max(trial, promo.TrialDays), nil
}

// promoNeedsSubscriptionLookup reports whether checkout must ask Stripe
// whether the customer ever subscribed.
func promoNeedsSubscriptionLookup(planTrial int, promo *PromoCode) bool {
	return planTrial > 0 || (promo != nil && promo.NewCustomersOnly)
}

// PromoReservation is the started redemption a checkout writes before it asks
// Stripe for a session.
type PromoReservation struct {
	PromoCodeID string
	ProfileID   string
	PlanID      string
	Interval    string
	TrialDays   int
}

// PromoTrialStart records a completed Checkout Session that carried a code.
type PromoTrialStart struct {
	CheckoutSessionID    string
	StripeSubscriptionID string
	PromoCodeID          string
	ProfileID            string
	PlanID               string
	Interval             string
	TrialDays            int
}

// Outcomes a subscription event can move a redemption to.
const (
	promoOutcomeConverted = "converted"
	promoOutcomeCanceled  = "canceled"
)

// PromoCodes is the optional store behind promo codes.
type PromoCodes interface {
	FindPromoCode(ctx context.Context, code string) (*PromoCode, error)
	PromoCodeUsage(ctx context.Context, promoCodeID, profileID string) (PromoUsage, error)
	CustomerPaidBefore(ctx context.Context, profileID string) (bool, error)
	ReservePromoRedemption(ctx context.Context, res PromoReservation, check func(*PromoCode, PromoUsage) string) (string, string, error)
	ReleasePromoRedemption(ctx context.Context, redemptionID string) error
	AttachPromoCheckoutSession(ctx context.Context, redemptionID, sessionID string) error
	SupersedePromoSessions(ctx context.Context, keepRedemptionID string) ([]string, error)
	MarkPromoTrialing(ctx context.Context, rec PromoTrialStart) error
	MarkPromoSubscription(ctx context.Context, subscriptionID, promoCodeID, profileID, outcome string) error
}

// Metadata keys a promo Checkout carries.
const (
	metaPromoCode      = "promo_code"
	metaPromoCodeID    = "promo_code_id"
	metaPromoInterval  = "promo_interval"
	metaPromoTrialDays = "promo_trial_days"
)

func decoratePromoCheckout(params *stripe.CheckoutSessionParams, promo *PromoCode, interval string, trialDays int) {
	if promo == nil {
		return
	}
	if params.Metadata == nil {
		params.Metadata = map[string]string{}
	}
	if params.SubscriptionData == nil {
		params.SubscriptionData = &stripe.CheckoutSessionSubscriptionDataParams{}
	}
	if params.SubscriptionData.Metadata == nil {
		params.SubscriptionData.Metadata = map[string]string{}
	}
	for _, meta := range []map[string]string{params.Metadata, params.SubscriptionData.Metadata} {
		meta[metaPromoCode] = promo.Code
		meta[metaPromoCodeID] = promo.ID
	}
	params.Metadata[metaPromoInterval] = normalizeInterval(interval)
	params.Metadata[metaPromoTrialDays] = fmt.Sprintf("%d", trialDays)
	params.AllowPromotionCodes = stripe.Bool(false)
}

func promoMetaID(meta map[string]string) string {
	if meta == nil {
		return ""
	}
	id := strings.TrimSpace(meta[metaPromoCodeID])
	if _, err := database.ParseUUID(id); err != nil {
		return ""
	}
	return id
}

func validProfileID(id string) string {
	id = strings.TrimSpace(id)
	if _, err := database.ParseUUID(id); err != nil {
		return ""
	}
	return id
}

func promoSubscriptionOutcome(status stripe.SubscriptionStatus, deleted bool) string {
	if deleted {
		return promoOutcomeCanceled
	}
	switch status {
	case stripe.SubscriptionStatusActive:
		return promoOutcomeConverted
	case stripe.SubscriptionStatusCanceled, stripe.SubscriptionStatusIncompleteExpired:
		return promoOutcomeCanceled
	default:
		return ""
	}
}
