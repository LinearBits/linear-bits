package billing

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/stripe/stripe-go/v82"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/planaccess"
	"github.com/LinearBits/linear-bits/shared/safe"
	"github.com/LinearBits/linear-bits/shared/textutil"
)

// normalizeCheckoutUIMode returns "hosted" or "embedded". Empty defaults to hosted.
func normalizeCheckoutUIMode(raw string) (string, error) {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "", "hosted":
		return "hosted", nil
	case "embedded":
		return "embedded", nil
	default:
		return "", ErrInvalidCheckoutUIMode
	}
}

func appendCheckoutSessionID(raw string) string {
	if strings.Contains(raw, "{CHECKOUT_SESSION_ID}") {
		return raw
	}
	base, fragment, hasFragment := strings.Cut(raw, "#")
	sep := "?"
	if strings.Contains(base, "?") {
		sep = "&"
	}
	out := base + sep + "session_id={CHECKOUT_SESSION_ID}"
	if hasFragment {
		out += "#" + fragment
	}
	return out
}

// createCheckoutSession starts a plan Checkout Session.
// Hosted mode returns checkoutURL; embedded mode returns clientSecret for Stripe.js.
func (h *Handler) createCheckoutSession(r *http.Request, p *identitykit.Profile, planID, interval, successURL, cancelURL, uiMode string) (checkoutURL, clientSecret, sessionID string, err error) {
	return h.createCheckoutSessionForBook(r, p, planID, interval, successURL, cancelURL, uiMode, PriceBookStandard, "", "")
}

func (h *Handler) createCheckoutSessionForBook(r *http.Request, p *identitykit.Profile, planID, interval, successURL, cancelURL, uiMode, priceBook, pricingCountry, campaign string) (checkoutURL, clientSecret, sessionID string, err error) {
	return h.createPlanCheckoutSession(r, p, planID, interval, successURL, cancelURL, uiMode, priceBook, pricingCountry, campaign, nil, nil)
}

type planCheckoutPriceQuote struct {
	PriceCents int    `json:"price_cents"`
	Currency   string `json:"currency"`
}

// createPlanCheckoutSession is createCheckoutSessionForBook with an optional
// promo code already validated by the caller (promo.go). The code's capacity is
// re-checked under its row lock before Stripe is asked for a session.
func (h *Handler) createPlanCheckoutSession(r *http.Request, p *identitykit.Profile, planID, interval, successURL, cancelURL, uiMode, priceBook, pricingCountry, campaign string, promo *PromoCode, expectedPrice *planCheckoutPriceQuote) (checkoutURL, clientSecret, sessionID string, err error) {
	priceBook, validPriceBook := normalizePriceBook(priceBook)
	if !validPriceBook {
		return "", "", "", ErrInvalidPlan
	}
	uiMode, err = normalizeCheckoutUIMode(uiMode)
	if err != nil {
		return "", "", "", err
	}

	planID = NormalizePlanID(planID)
	if normalizeInterval(interval) == "" {
		return "", "", "", ErrInvalidInterval
	}
	if priceBook == PriceBookAccess {
		if h.engine == nil || !h.engine.HasRegistry() {
			return "", "", "", ErrInvalidPlan
		}
		cat, catalogErr := h.engine.Catalog(r.Context())
		if catalogErr != nil || !h.accessPriceBookReady(r.Context(), cat.Plans) {
			return "", "", "", ErrInvalidPlan
		}
	}

	if p != nil && p.HasStaffEntitlements() {
		return "", "", "", ErrStaffAccessIncluded
	}

	// Plan changes for an existing Stripe subscription go through the portal.
	// Check this before resolving a new-checkout price: a catalog outage must not
	// weaken the double-subscription guard.
	var state *BillingState
	if h.repo != nil {
		state, err = h.repo.GetByProfileID(r.Context(), p.ID)
		if err != nil {
			return "", "", "", err
		}
		if state != nil && strings.TrimSpace(state.StripeSubscriptionID) != "" {
			// incomplete (first payment still confirming, e.g. 3DS) and paused
			// subscriptions can still bill: completing a second Checkout as well
			// charged twice for one plan.
			switch strings.ToLower(strings.TrimSpace(state.SubscriptionStatus)) {
			case "active", "trialing", "past_due", "unpaid", "incomplete", "paused":
				return "", "", "", ErrAlreadySubscribed
			}
		}
		// A live gift (comp) is not a Stripe subscription, so the guard above
		// never saw it. Selling the plan it already grants charged for held
		// access, and the new subscription overwrote the gift: cancelling it
		// later dropped the account to Free with gifted time still left.
		if state != nil && strings.EqualFold(strings.TrimSpace(state.SubscriptionStatus), "comp") &&
			EffectivePlanIDAt(state.PlanID, state.SubscriptionStatus, state.CurrentPeriodEnd, time.Now().UTC()) == planID {
			return "", "", "", ErrAlreadySubscribed
		}
		if state != nil && planaccess.SeatLive(state.CompanyAccessUntil, time.Now()) {
			return "", "", "", ErrCoveredByCompany
		}
	}

	price := h.planPriceForCheckout(r, planID, interval, priceBook)
	priceID := strings.TrimSpace(price.StripePriceID)
	if priceID == "" {
		// A plan that sells monthly but resolves no price for the requested
		// cycle must fail loudly — never silently start a subscription on a
		// different cycle than the one the customer chose.
		if !isMonthInterval(interval) && h.priceIDForPlanBook(r, planID, IntervalMonth, priceBook) != "" {
			return "", "", "", ErrCycleNotConfigured
		}
		return "", "", "", ErrInvalidPlan
	}
	if expectedPrice != nil && (price.PriceCents != expectedPrice.PriceCents ||
		!strings.EqualFold(strings.TrimSpace(price.Currency), strings.TrimSpace(expectedPrice.Currency))) {
		return "", "", "", ErrCheckoutPriceChanged
	}

	if uiMode == "embedded" {
		if !h.allowReturnURL(successURL) {
			return "", "", "", ErrInvalidReturnURL
		}
	} else if !h.allowReturnURL(successURL) || !h.allowReturnURL(cancelURL) {
		return "", "", "", ErrInvalidReturnURL
	}

	customerID, err := h.ensureCustomer(r, p)
	if err != nil {
		return "", "", "", err
	}

	successURL = textutil.FirstNonEmpty(successURL, h.appURL+"/subscribed?billing=success")
	successURL = appendCheckoutSessionID(successURL)

	params := &stripe.CheckoutSessionCreateParams{
		Mode:     stripe.String(string(stripe.CheckoutSessionModeSubscription)),
		Customer: stripe.String(customerID),
		LineItems: []*stripe.CheckoutSessionCreateLineItemParams{
			{Price: stripe.String(priceID), Quantity: stripe.Int64(1)},
		},
		ClientReferenceID: stripe.String(p.ID),
		Metadata: map[string]string{
			"profile_id": p.ID,
			"plan_id":    planID,
			"price_book": priceBook,
		},
		SubscriptionData: &stripe.CheckoutSessionCreateSubscriptionDataParams{
			Metadata: map[string]string{
				"profile_id": p.ID,
				"plan_id":    planID,
				"price_book": priceBook,
			},
		},
		BillingAddressCollection: stripe.String(string(stripe.CheckoutSessionBillingAddressCollectionAuto)),
		CustomerUpdate: &stripe.CheckoutSessionCreateCustomerUpdateParams{
			Address: stripe.String("auto"),
			Name:    stripe.String("auto"),
		},
	}
	pricingCountry = strings.ToUpper(strings.TrimSpace(pricingCountry))
	if priceBook == PriceBookAccess && len(pricingCountry) == 2 {
		params.Metadata["pricing_country"] = pricingCountry
		params.SubscriptionData.Metadata["pricing_country"] = pricingCountry
	}
	if campaign = normalizeAcquisitionCampaign(campaign); campaign != "" {
		params.Metadata["campaign"] = campaign
		params.SubscriptionData.Metadata["campaign"] = campaign
	}
	params.AdaptivePricing = &stripe.CheckoutSessionCreateAdaptivePricingParams{Enabled: stripe.Bool(priceBook == PriceBookAccess)}
	decorateCheckoutTrust(params)
	// One trial per customer: check both local subscription history and Stripe
	// whenever the cycle advertises a trial or a new-customers-only code applies.
	planTrial := h.planTrialDaysForBook(r, planID, interval, priceBook)
	var everSubscribed bool
	var lookupErr error
	if promoNeedsSubscriptionLookup(planTrial, promo) {
		everSubscribed, lookupErr = h.localEverSubscribed(r.Context(), p, state)
		if lookupErr == nil && !everSubscribed {
			everSubscribed, lookupErr = h.customerEverSubscribed(r, customerID)
		}
	}
	trialDays, err := checkoutTrialDays(planTrial, everSubscribed, lookupErr, promo)
	if err != nil {
		return "", "", "", err
	}
	decoratePlanCheckout(params, trialDays)
	decoratePromoCheckout(params, promo, interval, trialDays)
	promoRedemptionID := ""
	if promo != nil {
		promoRedemptionID, err = h.reservePromoForCheckout(r.Context(), p, promo, planID, normalizeInterval(interval), trialDays)
		if err != nil {
			return "", "", "", err
		}
	}
	if uiMode == "embedded" {
		params.UIMode = stripe.String(string(stripe.CheckoutSessionUIModeEmbedded))
		params.ReturnURL = stripe.String(successURL)
	} else {
		cancelURL = textutil.FirstNonEmpty(cancelURL, h.appURL+"/profile?billing=cancel")
		params.SuccessURL = stripe.String(successURL)
		params.CancelURL = stripe.String(cancelURL)
	}
	// The code is part of the intent: a retry that adds or changes a code must
	// not replay the session Stripe made without it.
	intent := "plan:" + planID + ":" + priceBook + ":" + interval + ":" + uiMode
	if promo != nil {
		intent += ":promo:" + promo.Code
	}
	if key := stripeCheckoutIdempotencyKey(r, p.ID, intent); key != "" {
		params.SetIdempotencyKey(key)
	}

	cctx, cancel := boundStripeContext(r.Context())
	sess, err := h.stripe.client.V1CheckoutSessions.Create(cctx, params)
	cancel()
	if err != nil {
		if isDefinitiveStripeRejection(err) {
			h.releasePromoReservation(r.Context(), promoRedemptionID)
		} else {
			slog.WarnContext(r.Context(), "billing: keeping promo reservation after ambiguous Stripe checkout error",
				"redemption", promoRedemptionID, "error", err)
		}
		return "", "", "", err
	}
	h.attachPromoSession(r.Context(), promoRedemptionID, sess.ID)
	// The customer is waiting on this session; closing older ones is a sweep
	// of up to openPlanCheckoutScan Stripe calls that must not delay it.
	goDetachedStripeSweep(func() { h.expireOlderPlanCheckouts(r.Context(), customerID, sess) })
	if uiMode == "embedded" {
		return "", sess.ClientSecret, sess.ID, nil
	}
	return sess.URL, "", sess.ID, nil
}

// isDefinitiveStripeRejection reports whether Stripe explicitly rejected a
// request with a non-conflict 4xx response (so no session was created).
// Ambiguous errors (5xx, 409 idempotency/lock conflicts, timeouts, network)
// return false so callers keep reservations safe against in-flight creation.
func isDefinitiveStripeRejection(err error) bool {
	var stripeErr *stripe.Error
	if !errors.As(err, &stripeErr) {
		return false
	}
	return stripeErr.HTTPStatusCode >= 400 &&
		stripeErr.HTTPStatusCode < 500 &&
		stripeErr.HTTPStatusCode != http.StatusConflict
}

// detachedStripeSweeps tracks best-effort Stripe clean-up that runs after a
// checkout response has been written; tests wait on it.
var detachedStripeSweeps sync.WaitGroup

// goDetachedStripeSweep runs fn without holding up the response. fn must use a
// context detached from the request and bound each Stripe call itself.
func goDetachedStripeSweep(fn func()) {
	safe.GoWG(context.Background(), &detachedStripeSweeps, "billing.stripe_sweep", func(context.Context) {
		fn()
	})
}

// openPlanCheckoutScan bounds how many of a customer's open Checkout Sessions
// one plan checkout looks through. A person has a handful at most.
const openPlanCheckoutScan = 20

// expireOlderPlanCheckouts closes the customer's other open plan Checkouts
// once a new one exists. The already-subscribed guard only sees a subscription
// on file, so two Checkouts opened before either completed (two tabs, two
// devices) could both be paid, billing one person for two plans. The newest
// session is the one the customer is looking at; older ones close. Only
// strictly older sessions are touched, so two requests racing each other leave
// the newer open instead of closing both. A session created in the same second,
// or one this sweep could not close, is still caught after payment by the
// duplicate-subscription alert (checkDuplicatePlanSubscription). Best effort:
// the new Checkout opens whatever Stripe answers here.
func (h *Handler) expireOlderPlanCheckouts(ctx context.Context, customerID string, keep *stripe.CheckoutSession) {
	customerID = strings.TrimSpace(customerID)
	if h.secret == "" || customerID == "" || keep == nil || strings.TrimSpace(keep.ID) == "" {
		return
	}
	// The customer already has their session; a client that went away must
	// not leave the older ones open.
	ctx = context.WithoutCancel(ctx)
	lctx, cancel := boundStripeContext(ctx)
	params := &stripe.CheckoutSessionListParams{
		Customer: stripe.String(customerID),
		Status:   stripe.String(string(stripe.CheckoutSessionStatusOpen)),
	}
	params.Limit = stripe.Int64(openPlanCheckoutScan)
	var older []string
	var err error
	seen := 0
	for s, listErr := range h.stripe.client.V1CheckoutSessions.List(lctx, params) {
		if listErr != nil {
			err = listErr
			break
		}
		if olderOpenPlanCheckout(s, keep) {
			older = append(older, s.ID)
		}
		seen++
		if seen >= openPlanCheckoutScan {
			break
		}
	}
	cancel()
	if err != nil {
		slog.WarnContext(ctx, "billing: list open plan checkouts failed; relying on the duplicate alert",
			"customer", customerID, "session", keep.ID, "error", err)
	}
	for _, id := range older {
		ectx, cancel := boundStripeContext(ctx)
		if _, err := h.stripe.client.V1CheckoutSessions.Expire(ectx, id, &stripe.CheckoutSessionExpireParams{}); err != nil {
			// Completed or expired in the meantime: Stripe refuses, and a
			// completed one is what the duplicate alert exists for.
			slog.InfoContext(ctx, "billing: could not expire an older plan checkout",
				"customer", customerID, "session", id, "kept", keep.ID, "error", err)
		} else {
			slog.InfoContext(ctx, "billing: expired an older plan checkout",
				"customer", customerID, "session", id, "kept", keep.ID)
		}
		cancel()
	}
}

// olderOpenPlanCheckout reports whether s is another open plan Checkout created
// before keep. Offer, add-on and credit Checkouts carry no plan_id and are left
// alone: buying one beside a plan is not a duplicate.
func olderOpenPlanCheckout(s, keep *stripe.CheckoutSession) bool {
	if s == nil || keep == nil || s.ID == "" || s.ID == keep.ID {
		return false
	}
	if s.Status != "" && s.Status != stripe.CheckoutSessionStatusOpen {
		return false
	}
	if s.Mode != stripe.CheckoutSessionModeSubscription || strings.TrimSpace(s.Metadata["plan_id"]) == "" {
		return false
	}
	return s.Created < keep.Created
}

const maxOfferCheckoutQuantity = 100
