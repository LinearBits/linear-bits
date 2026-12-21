package billing

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/stripe/stripe-go/v82"
)

// ErrTrialEligibilityUnavailable means the new-customer trial check could not
// reach Stripe or the billing store. Checkout refuses with 503 rather than
// silently dropping the advertised trial and charging upfront.
var ErrTrialEligibilityUnavailable = errors.New("could not verify trial eligibility — try again")

type subscriptionHistoryStore interface {
	HasPriorPlanSubscription(ctx context.Context, profileID string) (bool, error)
}

func statusSpentTrial(status string) bool {
	switch strings.ToLower(strings.TrimSpace(status)) {
	case "active", "trialing", "past_due", "unpaid", "canceled":
		return true
	default:
		return false
	}
}

// subscriptionNeverStarted reports a subscription whose first payment never
// went through: Stripe's incomplete states. It never trialed or billed.
func subscriptionNeverStarted(status string) bool {
	switch strings.ToLower(strings.TrimSpace(status)) {
	case "incomplete", "incomplete_expired":
		return true
	default:
		return false
	}
}

// localEverSubscribed checks local billing state and subscription history for
// any prior or active plan subscription. Combined with customerEverSubscribed
// at Stripe, this ensures a profile that ever trialed or subscribed cannot
// claim a second new-subscriber trial.
//
// A subscription that never became trialing or active does not count, the
// same rule customerEverSubscribed applies at Stripe: someone whose first
// payment was declined keeps the trial they were offered. That covers the
// incomplete subscription on file and the cancellation recorded when it
// expires (HasPriorPlanSubscription).
func (h *Handler) localEverSubscribed(ctx context.Context, p *identitykit.Profile, state *BillingState) (bool, error) {
	if ever, known := h.subscribedOnFile(p, state); known {
		return ever, nil
	}
	if hist, ok := h.repo.(subscriptionHistoryStore); ok {
		return hist.HasPriorPlanSubscription(ctx, p.ID)
	}
	if h.promos != nil {
		return h.promos.CustomerPaidBefore(ctx, p.ID)
	}
	return false, nil
}

// subscribedOnFile answers localEverSubscribed when the rows already loaded
// settle it; known is false when only the stored history can.
func (h *Handler) subscribedOnFile(p *identitykit.Profile, state *BillingState) (ever, known bool) {
	if state != nil {
		recorded := strings.TrimSpace(state.StripeSubscriptionID) != "" &&
			!subscriptionNeverStarted(state.SubscriptionStatus)
		if recorded || statusSpentTrial(state.SubscriptionStatus) {
			return true, true
		}
	}
	if p != nil && statusSpentTrial(p.SubscriptionStatus) {
		return true, true
	}
	return false, h == nil || p == nil || p.IsAnonymous || strings.TrimSpace(p.ID) == ""
}

// profileTrialEligible reports whether a signed-in account is eligible for the
// new-subscriber plan trial surfaced on /api/billing/me. Any account already on
// a non-free plan, holding staff entitlements, or with prior subscription
// history in the database answers false; a lookup failure also fails closed.
func (h *Handler) profileTrialEligible(ctx context.Context, p *identitykit.Profile, state *BillingState, effectivePlan string) bool {
	if !trialOffered(p, effectivePlan) {
		return false
	}
	ever, err := h.localEverSubscribed(ctx, p, state)
	if err != nil {
		slog.Warn("billing: local trial eligibility lookup failed; hiding trial",
			"profile", p.ID, "error", err)
		return false
	}
	return !ever
}

func trialOffered(p *identitykit.Profile, effectivePlan string) bool {
	return p != nil && !p.IsAnonymous && !p.HasStaffEntitlements() &&
		NormalizePlanID(effectivePlan) == PlanFree
}

// planTrialDaysForBook returns the catalog trial length for a plan on a given
// billing cycle, or 0 when there is none. Env-only deployments (nil engine)
// carry no trial config.
//
// Trial length is per cycle. The plan-level projection is never a fallback: a
// missing normalized row means the cycle is not sellable.
func (h *Handler) planTrialDaysForBook(r *http.Request, planID, interval, priceBook string) int {
	if h.engine == nil {
		return 0
	}
	p, ok := h.engine.Plan(r.Context(), NormalizePlanID(planID))
	if !ok {
		return 0
	}
	if price, found := p.PriceForBook(normalizeInterval(interval), priceBook); found {
		if price.TrialDays < 0 {
			return 0
		}
		return price.TrialDays
	}
	return 0
}

// customerEverSubscribed reports whether the Stripe customer has ever held a
// real plan subscription. ClearSubscription nulls the local
// stripe_subscription_id on cancellation, so "has this person already used
// their trial" can only be answered by Stripe. Incomplete subscriptions don't
// count: a declined first payment must not cost a genuine new subscriber their
// advertised trial. Neither does a subscription that only bills add-ons: buying
// an add-on is not having tried the plan.
func (h *Handler) customerEverSubscribed(r *http.Request, customerID string) (bool, error) {
	params := &stripe.SubscriptionListParams{
		Customer: stripe.String(customerID),
		Status:   stripe.String("all"),
	}
	lctx, cancel := boundStripeContext(r.Context())
	defer cancel()
	params.Context = lctx
	params.Limit = stripe.Int64(10)
	iter := h.stripe.subscriptions.List(params)
	for iter.Next() {
		sub := iter.Subscription()
		switch sub.Status {
		case stripe.SubscriptionStatusIncomplete, stripe.SubscriptionStatusIncompleteExpired:
			continue
		}
		if h.addonOnlySubscription(r, sub) {
			continue
		}
		return true, nil
	}
	if err := iter.Err(); err != nil {
		slog.Warn("billing: trial eligibility check failed; denying trial",
			"customer", customerID, "error", err)
		return false, err
	}
	return false, nil
}

// addonOnlySubscription reports whether every item sub bills is a recurring
// add-on and none is a plan. Anything it cannot place counts as a plan, so an
// unknown subscription still uses up the trial.
func (h *Handler) addonOnlySubscription(r *http.Request, sub *stripe.Subscription) bool {
	if sub == nil || sub.Items == nil || len(sub.Items.Data) == 0 || h.subscriptionHasPlanPrice(r, sub) {
		return false
	}
	if sub.Metadata != nil && NormalizePlanID(sub.Metadata["plan_id"]) != PlanFree {
		return false
	}
	for _, item := range sub.Items.Data {
		offerID, err := h.offerIDForAddonItem(r, sub, item)
		if err != nil || offerID == "" {
			return false
		}
	}
	return true
}

// trialDaysAfterEligibility keeps a trial only when Stripe confirmed the
// customer has never held a real subscription. A lookup error fails closed.
func trialDaysAfterEligibility(trialDays int, everSubscribed bool, lookupErr error) int {
	if trialDays <= 0 || lookupErr != nil || everSubscribed {
		return 0
	}
	return trialDays
}

// decoratePlanCheckout adds the promotion-code field to every plan Checkout
// and, when trialDays > 0, starts the subscription on a free trial. The card
// is still collected up front (payment_method_collection=always) so the trial
// converts to a paid subscription unless the visitor cancels first.
func decoratePlanCheckout(params *stripe.CheckoutSessionParams, trialDays int) {
	params.AllowPromotionCodes = stripe.Bool(true)
	if trialDays <= 0 {
		return
	}
	params.PaymentMethodCollection = stripe.String(string(stripe.CheckoutSessionPaymentMethodCollectionAlways))
	if params.SubscriptionData == nil {
		params.SubscriptionData = &stripe.CheckoutSessionSubscriptionDataParams{}
	}
	params.SubscriptionData.TrialPeriodDays = stripe.Int64(int64(trialDays))
}
