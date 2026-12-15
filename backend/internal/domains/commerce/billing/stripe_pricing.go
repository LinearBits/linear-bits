package billing

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/stripe/stripe-go/v82"
)

func (h *Handler) createOfferCheckoutSession(r *http.Request, p *identitykit.Profile, offerID string, quantity int, successURL, cancelURL string) (string, string, error) {
	offerID = strings.TrimSpace(offerID)
	if offerID == "" || h.engine == nil {
		return "", "", ErrInvalidPlan
	}
	moved, err := offerMovedToJobs(r.Context(), h.engine.Registry, offerID)
	if err != nil {
		return "", "", err
	}
	if moved {
		return "", "", ErrCreditsMovedToJobs
	}
	offer, ok := h.engine.Registry.Offer(r.Context(), offerID)
	if !ok || !offer.Active || !offer.Visible {
		return "", "", ErrInvalidCreditPack
	}
	if offer.Kind == entitlement.OfferAddonRecurring {
		item, err := h.engine.GetSubscriptionItem(r.Context(), p.ID, offerID)
		if err != nil {
			return "", "", err
		}
		if item != nil && addonSubscriptionOpen(item.Status) {
			return "", "", ErrAlreadySubscribed
		}
	}
	priceID := strings.TrimSpace(offer.StripePriceID)
	if priceID == "" {
		// Legacy env-backed pack alias
		for _, cp := range h.creditPackCatalog() {
			if cp.ID == offerID && cp.PriceID != "" {
				priceID = cp.PriceID
				break
			}
		}
	}
	if priceID == "" {
		return "", "", ErrInvalidCreditPack
	}
	quantity = boundOfferQuantity(quantity, offer.MaxQuantity)
	if quantity <= 0 {
		return "", "", ErrInvalidCreditPack
	}
	if !h.allowReturnURL(successURL) || !h.allowReturnURL(cancelURL) {
		return "", "", ErrInvalidReturnURL
	}
	customerID, err := h.ensureCustomer(r, p)
	if err != nil {
		return "", "", err
	}
	successURL = firstNonEmpty(successURL, h.appURL+"/profile?billing=success")
	cancelURL = firstNonEmpty(cancelURL, h.appURL+"/profile?billing=cancel")
	mode := stripe.CheckoutSessionModePayment
	meta := map[string]string{
		"kind":       firstNonEmpty(offer.Kind, "offer"),
		"profile_id": p.ID,
		"offer_id":   offer.ID,
		"quantity":   fmt.Sprintf("%d", quantity),
	}
	params := &stripe.CheckoutSessionParams{
		Mode:       stripe.String(string(mode)),
		Customer:   stripe.String(customerID),
		SuccessURL: stripe.String(successURL),
		CancelURL:  stripe.String(cancelURL),
		LineItems: []*stripe.CheckoutSessionLineItemParams{
			{Price: stripe.String(priceID), Quantity: stripe.Int64(int64(quantity))},
		},
		ClientReferenceID: stripe.String(p.ID),
		Metadata:          meta,
	}
	if offer.Kind == entitlement.OfferAddonRecurring {
		params.Mode = stripe.String(string(stripe.CheckoutSessionModeSubscription))
		params.SubscriptionData = &stripe.CheckoutSessionSubscriptionDataParams{
			Metadata: meta,
		}
	}
	decorateCheckoutTrust(params)
	if key := stripeCheckoutIdempotencyKey(r, p.ID, fmt.Sprintf("offer:%s:%d", offer.ID, quantity)); key != "" {
		params.SetIdempotencyKey(key)
	}
	cctx, cancel := boundStripeContext(r.Context())
	defer cancel()
	params.Context = cctx
	sess, err := h.stripe.checkoutSessions.New(params)
	if err != nil {
		return "", "", err
	}
	return sess.URL, sess.ID, nil
}

func offerMovedToJobs(ctx context.Context, registry *entitlement.Registry, offerID string) (bool, error) {
	if strings.TrimSpace(offerID) == retiredCreditPackID {
		return true, nil
	}
	if registry == nil {
		return false, ErrBillingNotConfigured
	}
	snapshot, err := registry.Load(ctx)
	if err != nil {
		return false, err
	}
	for _, rule := range snapshot.GrantRules {
		if rule.SourceKind == entitlement.RuleSourceOffer && rule.SourceID == offerID && rule.EntitlementKey == entitlementkit.MeterJobApplies {
			return true, nil
		}
	}
	return false, nil
}

// Billing cycles this service sells. A plan sells exactly the intervals it has
// billing.plan_prices rows for.
const (
	IntervalWeek  = "week"
	IntervalMonth = "month"
	IntervalYear  = "year"
)

// normalizeInterval maps a request value onto a known cycle. Empty means month:
// the checkout API has always treated an absent interval as monthly and clients
// in the wild still omit it. An unrecognized value returns "" so callers reject
// it rather than quietly charging a cycle nobody asked for.
func normalizeInterval(interval string) string {
	switch strings.ToLower(strings.TrimSpace(interval)) {
	case "", IntervalMonth:
		return IntervalMonth
	case IntervalWeek:
		return IntervalWeek
	case IntervalYear:
		return IntervalYear
	default:
		return ""
	}
}

func isMonthInterval(interval string) bool {
	return normalizeInterval(interval) == IntervalMonth
}

// stripePriceIDFor resolves the Stripe price a checkout at this interval would
// charge for this plan row. This is THE single resolver, shared by catalog
// synthesis (appendPriceRows) and checkout (priceIDForPlanBook), so an advertised
// cycle and the price actually charged can never diverge.
//
// Empty means the plan does not sell that cycle. It must NEVER fall back to
// another interval to fill a gap: silently starting a monthly subscription for
// someone who asked to pay yearly is the exact failure this guards.
func (h *Handler) stripePriceIDFor(p entitlement.Plan, interval string) string {
	return h.stripePriceIDForBook(p, interval, PriceBookStandard)
}

func (h *Handler) stripePriceIDForBook(p entitlement.Plan, interval, priceBook string) string {
	interval = normalizeInterval(interval)
	if interval == "" {
		return ""
	}
	if price, ok := p.PriceForBook(interval, priceBook); ok {
		// An active cycle row is authoritative. Falling through to a legacy
		// column or env value here could display this row's amount while Stripe
		// charges the older price, so a missing id makes the cycle unsellable.
		return strings.TrimSpace(price.StripePriceID)
	}
	// Legacy plan columns and environment values are reverse-lookup-only for
	// grandfathered subscriptions. New checkout fails closed without an exact
	// normalized cycle row and its own Stripe Price ID.
	return ""
}

// priceIDForPlanBook resolves a Stripe price for a plan id at an interval in a
// price book. Returns "" when that cycle is not sellable, so callers hard-fail
// instead of billing a different cycle.
func (h *Handler) priceIDForPlanBook(r *http.Request, planID, interval, priceBook string) string {
	return strings.TrimSpace(h.planPriceForCheckout(r, planID, interval, priceBook).StripePriceID)
}

func (h *Handler) planPriceForCheckout(r *http.Request, planID, interval, priceBook string) entitlement.PlanPrice {
	if h.engine == nil || h.engine.Registry == nil {
		return entitlement.PlanPrice{}
	}
	plan, ok := h.engine.Registry.Plan(r.Context(), NormalizePlanID(planID))
	if !ok {
		return entitlement.PlanPrice{}
	}
	price, _ := plan.PriceForBook(normalizeInterval(interval), priceBook)
	return price
}

func (h *Handler) priceBookFromPrice(r *http.Request, priceID string) (string, bool) {
	priceID = strings.TrimSpace(priceID)
	if priceID == "" {
		return "", false
	}
	if h.engine != nil && h.engine.Registry != nil {
		if cat, err := h.engine.Registry.Catalog(r.Context()); err == nil {
			for _, p := range cat.Plans {
				for _, price := range p.Prices {
					if strings.TrimSpace(price.StripePriceID) == priceID {
						book, ok := normalizePriceBook(price.PriceBook)
						return book, ok
					}
				}
			}
		}
		if book, ok := h.engine.Registry.PriceBookForStripePrice(r.Context(), priceID); ok {
			return normalizePriceBook(book)
		}
	}
	return "", false
}

// planIDFromPrice resolves a plan id from a Stripe price using the DB catalog
// then the historical alias table. This is reverse lookup for webhook and
// subscription recognition only; the alias fallback cannot start checkout.
func (h *Handler) planIDFromPrice(r *http.Request, priceID string) string {
	priceID = strings.TrimSpace(priceID)
	if priceID == "" {
		return PlanFree
	}
	if h.engine != nil {
		if cat, err := h.engine.Registry.Catalog(r.Context()); err == nil {
			for _, p := range cat.Plans {
				// plan_prices first: every cycle a plan sells lives here, so a
				// newly added weekly or repriced monthly price resolves without
				// touching this code again. Missing this is how a paying
				// subscriber on a new price id ends up mapped to "free" — the
				// webhook would strip the entitlements they just paid for.
				for _, price := range p.Prices {
					if strings.TrimSpace(price.StripePriceID) == priceID {
						return NormalizePlanID(p.ID)
					}
				}
			}
		}
		if planID, ok := h.engine.Registry.PlanIDForStripePrice(r.Context(), priceID); ok {
			return NormalizePlanID(planID)
		}
	}
	return PlanFree
}

func (h *Handler) offerIDFromPrice(r *http.Request, priceID string) (string, error) {
	priceID = strings.TrimSpace(priceID)
	if priceID == "" {
		return "", nil
	}
	if h.engine == nil || h.engine.Registry == nil {
		return "", ErrBillingNotConfigured
	}
	cat, err := h.engine.Registry.Catalog(r.Context())
	if err != nil {
		return "", err
	}
	for _, o := range cat.Offers {
		if strings.TrimSpace(o.StripePriceID) == priceID {
			return o.ID, nil
		}
	}
	return "", nil
}

func (h *Handler) createPortalSession(r *http.Request, p *identitykit.Profile, returnURL string) (string, error) {
	if !h.allowReturnURL(returnURL) {
		return "", ErrInvalidReturnURL
	}
	state, err := h.repo.GetByProfileID(r.Context(), p.ID)
	if err != nil {
		return "", err
	}
	if !billingStateCanOpenPortal(state) {
		billable, err := h.hasBillableAddonSubscription(r.Context(), p.ID, state)
		if err != nil {
			return "", err
		}
		if !billable {
			return "", ErrNoBillingAccount
		}
		// An add-on still bills this customer though no plan does: open the
		// Standard non-Pro portal so they can update the card, see invoices and
		// cancel there, never a Pro configuration they hold no plan for.
		addonOnly := *state
		addonOnly.PlanID = PlanFree
		addonOnly.PriceBook = PriceBookStandard
		state = &addonOnly
	}
	if !h.portalConfiguredForState(r.Context(), state) {
		return "", ErrBillingNotConfigured
	}
	params := &stripe.BillingPortalSessionParams{
		Customer:  stripe.String(state.StripeCustomerID),
		ReturnURL: stripe.String(firstNonEmpty(returnURL, h.appURL+"/profile")),
	}
	priceBook, _ := normalizePriceBook(state.PriceBook)
	isPro := NormalizePlanID(state.PlanID) == PlanPro
	if !isPro && priceBook == PriceBookAccess {
		return "", ErrBillingNotConfigured
	}
	if isPro {
		configuration := h.portalStandard
		if priceBook == PriceBookAccess {
			configuration = h.portalAccess
		}
		if configuration == "" {
			return "", ErrBillingNotConfigured
		}
		freeze := !featureflags.Enabled(r.Context(), h.flags, featureflags.Billing)
		live, err := h.validatePortalConfigurationForBook(r.Context(), configuration, priceBook)
		if err != nil {
			if live, err = h.portalConfigurationToFreeze(r.Context(), configuration, priceBook, err); err != nil {
				return "", err
			}
			freeze = true
		}
		// The validated Pro configuration allows a price update across the three
		// cycle prices, which bills a proration. While `billing` is off, or when
		// that configuration could not be validated, swap in the price-locked
		// twin: cancelling and card changes survive, starting new spend does not.
		// See the freeze block in regional_readiness.go.
		if freeze {
			frozen, err := h.frozenPortalConfiguration(r.Context(), live)
			if err != nil {
				return "", fmt.Errorf("freeze %s portal configuration: %w", priceBook, err)
			}
			configuration = frozen
		}
		params.Configuration = stripe.String(configuration)
	} else if !featureflags.Enabled(r.Context(), h.flags, featureflags.Billing) {
		// Starter's Stripe-default portal can still start new spend. While
		// billing is frozen, pin it to the price-locked standard twin.
		if h.portalStandard == "" {
			return "", ErrBillingNotConfigured
		}
		live, err := h.validatePortalConfigurationForBook(r.Context(), h.portalStandard, PriceBookStandard)
		if err != nil {
			if live, err = h.portalConfigurationToFreeze(r.Context(), h.portalStandard, PriceBookStandard, err); err != nil {
				return "", err
			}
		}
		frozen, err := h.frozenPortalConfiguration(r.Context(), live)
		if err != nil {
			return "", fmt.Errorf("freeze standard portal configuration: %w", err)
		}
		params.Configuration = stripe.String(frozen)
	}
	pctx, cancel := boundStripeContext(r.Context())
	defer cancel()
	params.Context = pctx
	sess, err := h.stripe.portalSessions.New(params)
	if err != nil {
		return "", err
	}
	return sess.URL, nil
}

func billingStateCanOpenPortal(state *BillingState) bool {
	if state == nil || strings.TrimSpace(state.StripeCustomerID) == "" ||
		strings.TrimSpace(state.StripeSubscriptionID) == "" {
		return false
	}
	if _, ok := normalizePriceBook(state.PriceBook); !ok {
		return false
	}
	switch strings.ToLower(strings.TrimSpace(state.SubscriptionStatus)) {
	case "active", "trialing", "past_due", "unpaid":
		return true
	default:
		return false
	}
}

// hasBillableAddonSubscription reports whether a Stripe customer with no plan
// subscription is still billed for a recurring add-on.
func (h *Handler) hasBillableAddonSubscription(ctx context.Context, profileID string, state *BillingState) (bool, error) {
	if state == nil || strings.TrimSpace(state.StripeCustomerID) == "" {
		return false, nil
	}
	lister, ok := h.repo.(addonSubscriptionLister)
	if !ok {
		return false, nil
	}
	ids, err := lister.ListBillableAddonSubscriptionIDs(ctx, profileID)
	if err != nil {
		return false, err
	}
	return len(ids) > 0, nil
}

func (h *Handler) ensureCustomer(r *http.Request, p *identitykit.Profile) (string, error) {
	state, err := h.repo.GetByProfileID(r.Context(), p.ID)
	if err != nil {
		return "", err
	}
	if state != nil && state.StripeCustomerID != "" {
		return state.StripeCustomerID, nil
	}
	params := &stripe.CustomerParams{
		Metadata: map[string]string{"profile_id": p.ID},
	}
	cctx, cancel := boundStripeContext(r.Context())
	defer cancel()
	params.Context = cctx
	if p.Email != "" {
		params.Email = stripe.String(p.Email)
	}
	if p.DisplayName != "" {
		params.Name = stripe.String(p.DisplayName)
	}
	params.SetIdempotencyKey(stripeCustomerIdempotencyKey(p.ID))
	c, err := h.stripe.customers.New(params)
	if err != nil {
		return "", err
	}
	return h.bindOrLoadStripeCustomer(r.Context(), p.ID, c.ID)
}

func stripeCustomerIdempotencyKey(profileID string) string {
	digest := sha256.Sum256([]byte(strings.TrimSpace(profileID)))
	return "linear-pad-customer-v1-" + hex.EncodeToString(digest[:16])
}

func stripeCheckoutIdempotencyKey(r *http.Request, profileID, intent string) string {
	if r == nil {
		return ""
	}
	clientKey := strings.TrimSpace(r.Header.Get("Idempotency-Key"))
	if clientKey == "" {
		return ""
	}
	digest := sha256.Sum256([]byte(strings.TrimSpace(profileID) + "\x00" + intent + "\x00" + clientKey))
	return "linear-pad-checkout-v1-" + hex.EncodeToString(digest[:16])
}

// bindOrLoadStripeCustomer closes the concurrent-first-checkout race. If two
// requests both create a customer, the profile's immutable binding chooses one;
// the loser must use that winner rather than starting a subscription on an
// untracked customer whose portal and invoice events cannot be reconciled.
func (h *Handler) bindOrLoadStripeCustomer(ctx context.Context, profileID, candidateID string) (string, error) {
	if err := h.repo.SetStripeCustomerID(ctx, profileID, candidateID); err == nil {
		return candidateID, nil
	} else if !errors.Is(err, ErrStripeCustomerConflict) {
		return "", err
	}
	state, err := h.repo.GetByProfileID(ctx, profileID)
	if err != nil {
		return "", err
	}
	if state == nil || strings.TrimSpace(state.StripeCustomerID) == "" {
		return "", ErrStripeCustomerConflict
	}
	slog.Warn("billing: concurrent Stripe customer creation used existing binding",
		"profile", profileID, "candidate", candidateID, "winner", state.StripeCustomerID)
	return state.StripeCustomerID, nil
}

// applyCreditPackCheckoutSession no longer grants into pad meters after the
// Jobs cutover. Returning an error releases the webhook claim so Stripe retries
// instead of treating an empty ACK as fulfillment.
func (h *Handler) applyCreditPackCheckoutSession(r *http.Request, profileID string, sess *stripe.CheckoutSession) error {
	slog.Error("billing: credit-pack fulfillment refused on pad after Jobs cutover",
		"session", sess.ID, "profile", profileID)
	return ErrCreditsMovedToJobs
}
