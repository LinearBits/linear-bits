package billing

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/telemetry"
	"github.com/stripe/stripe-go/v82"
)

// periodAllowanceMeters are claimed per period (ClaimAllowance) by the route
// that spends them, so until the first spend of a new period their raw balance
// is the last period's leftover. /me and /usage read them as the spend path
// does, through AllowanceFor.
var periodAllowanceMeters = map[string]bool{
	entitlementkit.MeterSandboxRuns:       true,
	entitlementkit.MeterDebugTraces:       true,
	entitlementkit.MeterAIRequests:        true,
	entitlementkit.MeterPrintablePacks:    true,
	entitlementkit.MeterTimedAssessments:  true,
	entitlementkit.MeterCertificateClaims: true,
}

// standingCountMeters cap rows a member keeps (CountAllowance in the owning
// surface) and have no ledger balance.
var standingCountMeters = map[string]bool{
	entitlementkit.MeterInterviewBoards: true,
	entitlementkit.MeterBookingLinks:    true,
	entitlementkit.MeterBoardGuests:     true,
	entitlementkit.MeterStreakFreezes:   true,
}

// periodMeterBalance is what is left of key for the current period, its
// allowance claimed first. handled is false when key is not a period
// allowance or none applies, and the caller reads the ledger instead.
func (h *Handler) periodMeterBalance(ctx context.Context, opts entitlementkit.ResolveOptions, key string, now time.Time) (balance int, handled bool, err error) {
	if !periodAllowanceMeters[key] {
		return 0, false, nil
	}
	a, known, err := h.engine.AllowanceFor(ctx, opts, key, now)
	if err != nil {
		return 0, true, err
	}
	if !known {
		return 0, false, nil
	}
	if a.Unlimited {
		return entitlementkit.Unlimited, true, nil
	}
	return a.Remaining, true, nil
}

// meterInitialGrant is the balance a missing meter row starts at: job applies
// open at the full limit, every other meter at zero.
func meterInitialGrant(key string, limit int) int {
	if key == entitlementkit.MeterJobApplies {
		return limit
	}
	return 0
}

func billingUsageMeter(limit, balance int) map[string]int {
	if limit == entitlementkit.Unlimited {
		return map[string]int{"balance": entitlementkit.Unlimited, "limit": limit, "used": 0}
	}
	used := 0
	if limit > 0 {
		used = limit - balance
		if used < 0 {
			used = 0
		}
	}
	return map[string]int{"balance": balance, "limit": limit, "used": used}
}

func (h *Handler) handleBillingUsage(w http.ResponseWriter, r *http.Request) {
	setBillingPrivateNoStore(w)
	p, code, msg := h.requireSignedIn(r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if h.engine == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "entitlement engine unavailable")
		return
	}
	opts, _, err := h.authoritativeBillingOptions(r.Context(), p)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "billing state unavailable")
		return
	}
	res, err := h.engine.Resolve(r.Context(), opts)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "resolve failed")
		return
	}
	filter := strings.TrimSpace(r.URL.Query().Get("meter"))
	ledgerFilter := strings.TrimSpace(r.URL.Query().Get("ledger_meter"))
	surface := strings.TrimSpace(strings.ToLower(r.URL.Query().Get("surface")))
	meters := map[string]any{}
	meterMeta := map[string]any{}
	standingLimits := map[string]int{}
	selected := map[string]int{}
	wanted := map[string]int{}
	read := map[string]int{}
	now := time.Now().UTC()
	limits, hostedDrafts := h.displayedBillingLimits(r.Context(), p, res)
	periodKeys := make([]string, 0, len(periodAllowanceMeters))
	for key, lim := range limits {
		if filter != "" && key != filter {
			continue
		}
		// A count of owned rows has no ledger to report used from, but still
		// exposes its plan cap so learners can see their standing limits.
		if standingCountMeters[key] {
			standingLimits[key] = lim
			continue
		}
		selected[key] = lim
		if lim == entitlementkit.Unlimited {
			continue
		}
		if key == entitlementkit.MeterHostedResumeDrafts {
			read[key] = hostedDrafts.Remaining
			meterMeta[key] = map[string]any{"period": hostedDrafts.Period, "resets_at": hostedDrafts.ResetsAt}
			continue
		}
		if periodAllowanceMeters[key] {
			periodKeys = append(periodKeys, key)
			continue
		}
		wanted[key] = meterInitialGrant(key, lim)
	}
	if len(periodKeys) > 0 {
		allowances, allowErr := h.engine.AllowancesFor(r.Context(), opts, res, periodKeys, now)
		if allowErr != nil {
			httputil.LogAndWriteErr(w, allowErr, http.StatusInternalServerError, "billing usage unavailable")
			return
		}
		for _, key := range periodKeys {
			a, known := allowances[key]
			if !known {
				wanted[key] = meterInitialGrant(key, selected[key])
				continue
			}
			if a.Unlimited {
				read[key] = entitlementkit.Unlimited
			} else {
				read[key] = a.Remaining
			}
			meta := map[string]any{"period": a.Period}
			if a.ResetsAt != nil {
				meta["resets_at"] = *a.ResetsAt
			}
			meterMeta[key] = meta
		}
	}
	if len(wanted) > 0 {
		ledgerRead, err := h.engine.Balances(r.Context(), p.ID, wanted)
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "billing usage unavailable")
			return
		}
		for key, bal := range ledgerRead {
			read[key] = bal
		}
	}
	for key, lim := range selected {
		bal := 0
		if lim != entitlementkit.Unlimited {
			var ok bool
			bal, ok = read[key]
			if !ok {
				slog.Error("billing: meter balance absent", "profile", p.ID, "meter", key)
				httputil.WriteErr(w, http.StatusInternalServerError, "billing usage unavailable")
				return
			}
		}
		meters[key] = billingUsageMeter(lim, bal)
	}
	ledgerMeter := ledgerFilter
	if ledgerMeter == "" {
		ledgerMeter = filter
	}
	if ledgerMeter == "" {
		if surface == "learn" {
			ledgerMeter = entitlementkit.MeterSandboxRuns
		} else {
			ledgerMeter = entitlementkit.MeterJobApplies
		}
	}
	ledger, err := h.engine.ListLedger(r.Context(), p.ID, ledgerMeter, 50)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "billing usage unavailable")
		return
	}
	if ledger == nil {
		ledger = []entitlementkit.LedgerEntry{}
	}
	telemetry.EntitlementEvent(r.Context(), "billing_usage_read", "", ledgerMeter, "ok", "plan_id", res.EffectivePlan, "meters", len(meters))
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"meters":          meters,
		"meter_meta":      meterMeta,
		"standing_limits": standingLimits,
		"ledger_meter":    ledgerMeter,
		"ledger":          ledger,
	})
}

func (h *Handler) handleBillingPurchases(w http.ResponseWriter, r *http.Request) {
	setBillingPrivateNoStore(w)
	p, code, msg := h.requireSignedIn(r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if h.engine == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "entitlement engine unavailable")
		return
	}
	purchases, err := h.engine.ListPurchases(r.Context(), p.ID, 50)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"purchases": purchases})
}

func setBillingPrivateNoStore(w http.ResponseWriter) {
	w.Header().Set("Cache-Control", "no-store")
}

func (h *Handler) authoritativeBillingOptions(
	ctx context.Context,
	p *identitykit.Profile,
) (entitlementkit.ResolveOptions, *BillingState, error) {
	opts := profileEntitlementOpts(p)
	if h.repo == nil || p == nil {
		return opts, nil, nil
	}
	state, err := h.repo.GetByProfileID(ctx, p.ID)
	if err != nil {
		return entitlementkit.ResolveOptions{}, nil, err
	}
	if state != nil {
		opts.PlanID, opts.SubscriptionStatus, opts.CurrentPeriodEnd = state.AccessPlan(time.Now().UTC())
	}
	return opts, state, nil
}

func (h *Handler) handleAddAddon(w http.ResponseWriter, r *http.Request) {
	// Release gate first, before the configuration check: this route reaches
	// live Stripe (attach-to-subscription, then an offer Checkout session), so
	// it must refuse identically to the other two checkout routes when an
	// operator pulls the `billing` kill switch. CheckoutEnabled() below is a
	// pure config predicate and never reads the flag.
	if !h.requireCheckoutEnabled(w, r) {
		return
	}
	if !h.CheckoutEnabled() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, ErrBillingNotConfigured.Error())
		return
	}
	p, code, msg := h.requireSignedIn(r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	var body struct {
		OfferID    string `json:"offer_id"`
		Quantity   int    `json:"quantity"`
		SuccessURL string `json:"success_url"`
		CancelURL  string `json:"cancel_url"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	// Prefer attaching to an existing Stripe subscription when present.
	item, attachErr := h.addAddonToExistingSubscription(r, p, body.OfferID, body.Quantity)
	if attachErr == nil && item != nil {
		h.invalidateProfileAccess(p.ID)
		telemetry.BillingEvent(r.Context(), "addon_attached", p.PlanID, "ok", "offer_id", item.OfferID, "quantity", item.Quantity)
		httputil.WriteJSON(w, http.StatusOK, map[string]any{
			"offer_id": item.OfferID, "quantity": item.Quantity,
		})
		return
	}
	// Only fall through to checkout when there is no subscription; other attach
	// failures must surface with the correct status so clients can retry or fix input.
	if attachErr != nil && !errors.Is(attachErr, ErrNoActiveSubscription) {
		switch {
		case errors.Is(attachErr, ErrCreditsMovedToJobs):
			httputil.WriteErr(w, http.StatusServiceUnavailable, ErrCreditsMovedToJobs.Error())
		case errors.Is(attachErr, ErrInvalidCreditPack), errors.Is(attachErr, ErrInvalidPlan), errors.Is(attachErr, ErrInvalidReturnURL):
			httputil.WriteClientErr(w, attachErr, http.StatusBadRequest, "invalid request")
		case errors.Is(attachErr, ErrAlreadySubscribed):
			httputil.WriteClientErr(w, attachErr, http.StatusConflict, "already subscribed")
		case errors.Is(attachErr, ErrBillingNotConfigured):
			httputil.WriteErr(w, http.StatusServiceUnavailable, ErrBillingNotConfigured.Error())
		default:
			httputil.LogAndWriteErr(w, attachErr, http.StatusBadGateway, "addon attach failed")
		}
		return
	}
	url, sessionID, err := h.createOfferCheckoutSession(r, p, body.OfferID, body.Quantity, body.SuccessURL, body.CancelURL)
	if err != nil {
		telemetry.BillingEvent(r.Context(), "offer_checkout", p.PlanID, "failure", "offer_id", body.OfferID)
		switch {
		case errors.Is(err, ErrCreditsMovedToJobs):
			httputil.WriteErr(w, http.StatusServiceUnavailable, ErrCreditsMovedToJobs.Error())
		case errors.Is(err, ErrInvalidCreditPack), errors.Is(err, ErrInvalidPlan), errors.Is(err, ErrInvalidReturnURL):
			httputil.WriteClientErr(w, err, http.StatusBadRequest, "invalid request")
		case errors.Is(err, ErrAlreadySubscribed):
			httputil.WriteClientErr(w, err, http.StatusConflict, "already subscribed")
		default:
			httputil.LogAndWriteErr(w, err, http.StatusBadGateway, "checkout failed")
		}
		return
	}
	telemetry.BillingEvent(r.Context(), "offer_checkout_session_created", p.PlanID, "ok", "offer_id", body.OfferID, "quantity", body.Quantity)
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"url": url, "session_id": sessionID})
}

// handleRemoveAddon is deliberately NOT behind requireCheckoutEnabled. The
// `billing` flag is a freeze on starting spend, not on ending it — a customer
// must always be able to cancel an addon while the switch is off, for the same
// reason /api/billing/portal stays reachable. Adding a gate here would trap
// paying customers in a subscription they are actively trying to leave.
func (h *Handler) handleRemoveAddon(w http.ResponseWriter, r *http.Request) {
	p, code, msg := h.requireSignedIn(r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if h.engine == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "entitlement engine unavailable")
		return
	}
	offerID := strings.TrimSpace(r.PathValue("offer_id"))
	if offerID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "offer_id required")
		return
	}
	atPeriodEnd, err := h.removeAddon(r, p.ID, offerID)
	if errors.Is(err, ErrAddonBillingUnresolved) {
		httputil.WriteErr(w, http.StatusConflict, err.Error())
		return
	}
	if err != nil {
		telemetry.BillingEvent(r.Context(), "addon_remove", p.PlanID, "failure", "offer_id", offerID)
		httputil.LogAndWriteErr(w, err, http.StatusBadGateway, "cancel failed")
		return
	}
	h.invalidateProfileAccess(p.ID)
	telemetry.BillingEvent(r.Context(), "addon_removed", p.PlanID, "ok", "offer_id", offerID, "at_period_end", atPeriodEnd)
	httputil.WriteJSON(w, http.StatusOK, map[string]bool{"ok": true, "cancel_at_period_end": atPeriodEnd})
}

// removeAddon stops Stripe billing an add-on and, when it ends now, closes the
// local row. It runs under the per-profile lock subscription webhooks apply
// under (as attach does): a webhook that fetched the subscription before the
// removal otherwise wrote the item back as active after it. A webhook queued
// behind the lock re-fetches the subscription, so it sees the removal.
func (h *Handler) removeAddon(r *http.Request, profileID, offerID string) (bool, error) {
	remove := func(locked *Handler) (bool, error) {
		atPeriodEnd, err := locked.cancelStripeAddon(r, profileID, offerID)
		// An add-on ending with its paid period keeps access until then; Stripe's
		// deletion event closes the row.
		if err != nil || atPeriodEnd {
			return atPeriodEnd, err
		}
		return false, locked.engine.CancelSubscriptionItem(r.Context(), profileID, offerID)
	}
	// The add-on lease orders removal with a concurrent attach for the same
	// profile on any replica; attach does not hold the profile row lock while it
	// calls Stripe.
	// The write runs on the lease's connection, so removal holds at most that
	// connection plus one transient connection for entitlement effects.
	unlock, serializer, err := h.lockAddonProfile(r.Context(), profileID)
	if err != nil {
		return false, err
	}
	defer unlock()
	if serializer == nil {
		return remove(h)
	}
	var atPeriodEnd bool
	applied, err := serializer.WithSubscriptionEvent(r.Context(), profileID, "", time.Time{}, func(txStore Store) error {
		locked := *h
		locked.repo = txStore
		var removeErr error
		atPeriodEnd, removeErr = remove(&locked)
		return removeErr
	})
	if err != nil {
		return false, err
	}
	if !applied {
		return false, fmt.Errorf("addon removal serialization skipped for profile %s", profileID)
	}
	return atPeriodEnd, nil
}

func (h *Handler) fulfillOfferCheckout(r *http.Request, profileID string, sess stripeCheckoutSession) error {
	if h.engine == nil {
		return ErrBillingNotConfigured
	}
	offerID := sess.metadataOfferID()
	if offerID == "" {
		return ErrInvalidPlan
	}
	// Record 'pending' first so a failed FulfillOffer never unlocks completed
	// HasOfferAccess; promote to 'completed' only after fulfillment succeeds.
	if _, err := h.engine.RecordPurchase(r.Context(), entitlementkit.Purchase{
		ProfileID: profileID, OfferID: offerID, StripeSessionID: sess.id, AmountCents: sess.amountCents, Status: "pending",
	}); err != nil {
		return err
	}
	qty := sess.quantity
	if qty <= 0 {
		qty = 1
	}
	if err := h.engine.FulfillOffer(r.Context(), profileID, offerID, sess.id, qty); err != nil {
		return err
	}
	_, err := h.engine.RecordPurchase(r.Context(), entitlementkit.Purchase{
		ProfileID: profileID, OfferID: offerID, StripeSessionID: sess.id, AmountCents: sess.amountCents, Status: "completed",
	})
	return err
}

// stripeCheckoutSession is a tiny adapter so engine_api does not import stripe in tests.
type stripeCheckoutSession struct {
	id          string
	metadata    map[string]string
	quantity    int
	amountCents int
}

func (s stripeCheckoutSession) metadataOfferID() string {
	if s.metadata == nil {
		return ""
	}
	if v := strings.TrimSpace(s.metadata["offer_id"]); v != "" {
		return v
	}
	return strings.TrimSpace(s.metadata["pack_id"])
}

// fulfillOfferCheckoutSession fulfills DB-backed offers from a Stripe checkout session.
func (h *Handler) fulfillOfferCheckoutSession(r *http.Request, profileID string, sess *stripe.CheckoutSession) error {
	if sess == nil {
		return ErrInvalidPlan
	}
	if checkoutPaymentReversed(sess) {
		// Acknowledged without granting: the money is already back with the
		// customer, and charge.refunded found nothing to revoke when it ran
		// ahead of this (retried) event.
		slog.Warn("billing: checkout payment already refunded or disputed; offer not fulfilled",
			"session", sess.ID, "profile", profileID)
		return nil
	}
	return h.fulfillOfferCheckout(r, profileID, stripeCheckoutSession{
		id: sess.ID, metadata: sess.Metadata, quantity: checkoutSessionQuantity(sess), amountCents: int(sess.AmountTotal),
	})
}

// checkoutPaymentReversed reports whether the charge that paid for sess was
// already fully refunded or disputed. Stripe retries a failed checkout event
// for days, so support can refund the "I paid and got nothing" customer before
// fulfilment runs: revokeCharge then found no grants, purchase or credits to
// take back, and fulfilling afterwards handed out the offer for free. Reads the
// expanded payment_intent.latest_charge (refreshCheckoutSession); an
// unexpanded or absent charge reads as not reversed.
func checkoutPaymentReversed(sess *stripe.CheckoutSession) bool {
	if sess == nil || sess.PaymentIntent == nil {
		return false
	}
	ch := sess.PaymentIntent.LatestCharge
	return ch != nil && (chargeFullyRefunded(ch) || ch.Disputed)
}

// profileEntitlementOpts builds resolve options for a profile row.
func profileEntitlementOpts(p *identitykit.Profile) entitlementkit.ResolveOptions {
	if p == nil {
		return entitlementkit.ResolveOptions{PlanID: PlanFree, SubscriptionStatus: "none"}
	}
	return entitlementkit.ResolveOptions{
		ProfileID: p.ID, PlanID: p.PlanID, SubscriptionStatus: p.SubscriptionStatus,
		CurrentPeriodEnd: p.CurrentPeriodEnd, IsAdmin: p.HasStaffEntitlements(),
	}
}
