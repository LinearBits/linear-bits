package billing

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/stripe/stripe-go/v82"
)

// markInvoicePastDue writes the lapsed state a failed renewal produces. Logging
// the event and waiting for customer.subscription.updated left the profile on a
// paid plan for as long as Stripe's dunning ran (and forever if that event was
// never delivered).
func (h *Handler) markInvoicePastDue(r *http.Request, inv *stripe.Invoice) error {
	return h.markInvoicePastDueAt(r, inv, time.Time{})
}

func (h *Handler) markInvoicePastDueAt(r *http.Request, inv *stripe.Invoice, eventAt time.Time) error {
	if inv == nil {
		return nil
	}
	if inv.Status == stripe.InvoiceStatusPaid || inv.Status == stripe.InvoiceStatusVoid {
		slog.Info("billing: ignoring stale invoice payment failure",
			"invoice", inv.ID, "status", inv.Status)
		return nil
	}
	if inv.Customer == nil || inv.Customer.ID == "" {
		slog.Warn("billing: invoice payment failed with no customer", "invoice", inv.ID)
		return nil
	}
	state, err := h.repo.GetByStripeCustomerID(r.Context(), inv.Customer.ID)
	if err != nil {
		return err
	}
	if state == nil {
		slog.Warn("billing: invoice payment failed for unknown customer", "customer", inv.Customer.ID)
		return nil
	}
	// Only the subscription backing the profile's plan can move it to past_due.
	// A failed invoice on a separate add-on, a one-off charge, or a malformed
	// invoice with no parent subscription must not suspend the plan.
	invSub := invoiceSubscriptionID(inv)
	if invSub == "" {
		slog.Info("billing: invoice payment failed with no subscription — ignoring for plan status",
			"invoice", inv.ID, "profile", state.ProfileID)
		return nil
	}
	recorded := strings.TrimSpace(state.StripeSubscriptionID)
	if recorded == "" || recorded != invSub {
		slog.Info("billing: invoice payment failed on non-plan subscription",
			"invoice", inv.ID, "profile", state.ProfileID,
			"subscription", invSub, "plan_subscription", recorded)
		return nil
	}
	if serializer, ok := h.repo.(subscriptionEventSerializer); ok && !eventAt.IsZero() {
		applied, err := serializer.WithSubscriptionEvent(r.Context(), state.ProfileID, invSub, eventAt, func(txStore Store) error {
			freshState, err := txStore.GetByProfileID(r.Context(), state.ProfileID)
			if err != nil {
				return err
			}
			if freshState == nil || strings.TrimSpace(freshState.StripeSubscriptionID) != invSub {
				return nil
			}
			slog.Info("billing: invoice payment failed", "invoice", inv.ID, "profile", freshState.ProfileID)
			locked := *h
			locked.repo = txStore
			locked.recordSubscriptionTransition(r, freshState.ProfileID, freshState.PlanID, "past_due", freshState.StripeSubscriptionID)
			return txStore.UpdateSubscription(
				r.Context(), freshState.ProfileID, freshState.PlanID, "past_due",
				freshState.StripeSubscriptionID, freshState.CurrentPeriodEnd,
			)
		})
		if err != nil {
			return err
		}
		if !applied {
			slog.Info("billing: ignoring stale invoice.payment_failed webhook",
				"profile", state.ProfileID, "subscription", invSub, "event_at", eventAt)
			return nil
		}
		h.invalidateProfileAccess(state.ProfileID)
		return nil
	}
	if !eventAt.IsZero() {
		ok, err := h.repo.ShouldApplySubscriptionEvent(r.Context(), state.ProfileID, eventAt)
		if err != nil {
			return err
		}
		if !ok {
			slog.Info("billing: ignoring stale invoice.payment_failed webhook",
				"profile", state.ProfileID, "subscription", invSub, "event_at", eventAt)
			return nil
		}
	}
	slog.Info("billing: invoice payment failed", "invoice", inv.ID, "profile", state.ProfileID)
	h.recordSubscriptionTransition(r, state.ProfileID, state.PlanID, "past_due", state.StripeSubscriptionID)
	if err := h.repo.UpdateSubscription(
		r.Context(), state.ProfileID, state.PlanID, "past_due",
		state.StripeSubscriptionID, state.CurrentPeriodEnd,
	); err != nil {
		return err
	}
	if !eventAt.IsZero() {
		if err := h.repo.MarkSubscriptionEventApplied(r.Context(), state.ProfileID, eventAt); err != nil {
			return err
		}
	}
	h.invalidateProfileAccess(state.ProfileID)
	return nil
}

// invoiceSubscriptionID returns the subscription that generated inv, or "" when
// the invoice is not subscription-driven (one-off credit-pack purchases).
func invoiceSubscriptionID(inv *stripe.Invoice) string {
	if inv == nil {
		return ""
	}
	if inv.Parent != nil && inv.Parent.SubscriptionDetails != nil {
		if sub := inv.Parent.SubscriptionDetails.Subscription; sub != nil {
			if id := strings.TrimSpace(sub.ID); id != "" {
				return id
			}
		}
	}
	return ""
}

// legacyInvoiceSubscriptionID reads the pre-basil top-level `subscription`
// field from a 2020-08-27 (etc.) invoice event body. The v82 Invoice struct no
// longer has that JSON field, so unmarshal drops it.
func legacyInvoiceSubscriptionID(raw json.RawMessage) string {
	if len(raw) == 0 {
		return ""
	}
	var legacy struct {
		Subscription json.RawMessage `json:"subscription"`
	}
	if err := json.Unmarshal(raw, &legacy); err != nil || len(legacy.Subscription) == 0 || string(legacy.Subscription) == "null" {
		return ""
	}
	// Expanded object or bare id string.
	var asString string
	if err := json.Unmarshal(legacy.Subscription, &asString); err == nil {
		return strings.TrimSpace(asString)
	}
	var asObj struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(legacy.Subscription, &asObj); err == nil {
		return strings.TrimSpace(asObj.ID)
	}
	return ""
}

func attachInvoiceSubscription(inv *stripe.Invoice, subID string) {
	subID = strings.TrimSpace(subID)
	if inv == nil || subID == "" {
		return
	}
	if invoiceSubscriptionID(inv) != "" {
		return
	}
	inv.Parent = &stripe.InvoiceParent{
		Type: stripe.InvoiceParentTypeSubscriptionDetails,
		SubscriptionDetails: &stripe.InvoiceParentSubscriptionDetails{
			Subscription: &stripe.Subscription{ID: subID},
		},
	}
}

// revokeCharge undoes the entitlements a payment bought once that payment is
// refunded or disputed. Without it a buyer keeps everything the charge granted
// after the money is gone.
func (h *Handler) revokeCharge(r *http.Request, ch *stripe.Charge, reason string) error {
	if ch == nil {
		return nil
	}
	if reason == "refund" && !chargeFullyRefunded(ch) {
		slog.Info("billing: partial refund does not revoke whole purchase",
			"charge", ch.ID, "amount", ch.Amount, "amount_refunded", ch.AmountRefunded)
		return nil
	}
	profileID := ""
	if ch.Metadata != nil {
		profileID = strings.TrimSpace(ch.Metadata["profile_id"])
	}
	if profileID == "" && ch.Customer != nil && ch.Customer.ID != "" {
		state, err := h.repo.GetByStripeCustomerID(r.Context(), ch.Customer.ID)
		if err != nil {
			return err
		}
		if state != nil {
			profileID = state.ProfileID
		}
	}
	if profileID == "" {
		// Nothing to claw back from; ACK so Stripe stops retrying forever.
		slog.Warn("billing: "+reason+" for unresolved profile", "charge", ch.ID)
		return nil
	}

	refs, err := h.chargeGrantRefs(r.Context(), ch)
	if err != nil {
		return err
	}
	for _, ref := range refs {
		if h.engine != nil {
			revoked, err := h.engine.RevokeGrantsByStripeRef(r.Context(), profileID, ref)
			if err != nil {
				return err
			}
			// The purchase row is what HasOfferAccess reads for a one-time offer;
			// left 'completed' it kept the offer open after the grants were gone.
			purchases, err := h.engine.MarkPurchasesRefunded(r.Context(), profileID, ref)
			if err != nil {
				return err
			}
			// Every meter the offer credited, not only job applies: the offer's
			// grant rules choose the meter, and the ledger records which.
			if err := h.engine.ReverseMeterGrantsByRef(r.Context(), profileID, ref, reason); err != nil {
				return err
			}
			slog.Info("billing: revoked purchase", "reason", reason,
				"profile", profileID, "ref", ref, "grants", revoked, "purchases", purchases)
		}
	}
	return h.revokeChargeSubscription(r, profileID, ch, reason)
}

// revokeChargeSubscription clears paid PLAN access when this charge funded the
// profile's current plan subscription. RevokeGrantsByStripeRef above only ever
// touched one-time-offer grants — it never read or wrote profiles.plan_id /
// subscription_status — so before this a refunded or disputed subscriber kept
// full Pro access, and the subscription kept renewing and charging. Only the
// recorded plan subscription can affect the plan: an add-on or credit-pack
// charge must never clear it, and a separately billed add-on's charge ends only
// that add-on (revokeChargeAddonSubscription).
func (h *Handler) revokeChargeSubscription(r *http.Request, profileID string, ch *stripe.Charge, reason string) error {
	subID, err := h.chargeSubscriptionID(r.Context(), ch)
	if err != nil {
		return err
	}
	if subID == "" {
		return nil
	}
	state, err := h.repo.GetByProfileID(r.Context(), profileID)
	if err != nil {
		return err
	}
	if state == nil || strings.TrimSpace(state.StripeSubscriptionID) != subID {
		return h.revokeChargeAddonSubscription(r, profileID, subID, ch, reason)
	}
	if reason == "dispute" {
		// A dispute is customer-initiated and fully unattended — cancel at
		// Stripe immediately rather than waiting on a human, and let
		// applySubscriptionForProfile (the same path support's manual cancel
		// uses) be the single writer of the resulting local state; the eventual
		// customer.subscription.deleted webhook reconciles idempotently.
		sctx, cancel := boundStripeContext(r.Context())
		cancelParams := &stripe.SubscriptionCancelParams{}
		cancelParams.Context = sctx
		sub, err := h.stripe.subscriptions.Cancel(subID, cancelParams)
		cancel()
		if err != nil {
			// Stripe refuses to cancel an ended subscription. One the customer
			// already cancelled, whose deletion event has not been applied yet,
			// still has to be cleared here: failing kept the dispute retrying,
			// and its operator alert unsent, until that other event landed.
			current, getErr := h.stripe.fetchSubscriptionForBilling(r.Context(), subID)
			if getErr != nil || current == nil || !subscriptionEnded(current.Status) {
				return fmt.Errorf("cancel disputed subscription %s: %w", subID, err)
			}
			sub = current
		}
		if err := h.applySubscriptionForProfile(r, profileID, sub, time.Time{}); err != nil {
			return err
		}
		rawPeriodEnd := h.subscriptionPeriodEnd(r, sub)
		if rawPeriodEnd != nil {
			if err := h.reverseBillingCycleMeters(r.Context(), profileID, *rawPeriodEnd, reason); err != nil {
				return err
			}
		}
		if state.CurrentPeriodEnd != nil && (rawPeriodEnd == nil || !state.CurrentPeriodEnd.Equal(*rawPeriodEnd)) {
			if err := h.reverseBillingCycleMeters(r.Context(), profileID, *state.CurrentPeriodEnd, reason); err != nil {
				return err
			}
		}
		slog.Info("billing: canceled subscription for disputed charge",
			"profile", profileID, "subscription", subID, "charge", ch.ID)
		return nil
	}
	// A full refund does not necessarily mean the customer wants to stop the
	// subscription — support may resolve it another way — so this does not
	// cancel it at Stripe.
	//
	// When the refunded charge is the one that paid for the period the profile
	// is in now, that period ends now: past_due with a period end that has
	// passed resolves to free. Left at the old period end, the buyer kept Pro for
	// the whole period they had just been refunded for. The refund marker
	// (RevokePeriodAccess) is what /api/billing/me reports, so the billing page
	// says "refunded" rather than "your payment failed".
	//
	// A refund of an EARLIER period's charge leaves the plan alone: the period
	// the subscriber is in now is paid for. Writing past_due here told a paying
	// member their card had failed, recorded a dunning transition that never
	// happened, and (migration 347) started a 14-day clock that ended access to
	// a paid period.
	period, refundedThrough, err := h.chargeFundedCurrentPeriod(r, subID, ch)
	if err != nil {
		return err
	}
	if period == refundedPeriodEarlier {
		slog.Info("billing: refunded charge paid for an earlier period; plan left as is",
			"profile", profileID, "subscription", subID, "charge", ch.ID)
		return nil
	}
	current := period == refundedPeriodCurrent
	var reverseThrough *time.Time
	applyRefund := func(txStore Store) (bool, error) {
		liveState, getErr := txStore.GetByProfileID(r.Context(), profileID)
		if getErr != nil {
			return false, getErr
		}
		if liveState == nil || strings.TrimSpace(liveState.StripeSubscriptionID) != subID {
			return false, nil
		}
		periodEnd := liveState.CurrentPeriodEnd
		if current {
			now := time.Now().UTC()
			periodEnd = &now
			through := refundedThrough
			if through == nil {
				through = liveState.CurrentPeriodEnd
			}
			if through != nil {
				if revoker, ok := txStore.(periodAccessRevoker); ok {
					if err := revoker.RevokePeriodAccess(r.Context(), profileID, *through); err != nil {
						return false, err
					}
				}
				copied := *through
				reverseThrough = &copied
			}
		}
		locked := *h
		locked.repo = txStore
		locked.recordSubscriptionTransition(r, profileID, liveState.PlanID, "past_due", liveState.StripeSubscriptionID)
		if err := txStore.UpdateSubscription(
			r.Context(), profileID, liveState.PlanID, "past_due", liveState.StripeSubscriptionID, periodEnd,
		); err != nil {
			return false, err
		}
		return true, nil
	}
	updated := false
	if serializer, ok := h.repo.(subscriptionEventSerializer); ok {
		applied, serErr := serializer.WithSubscriptionEvent(r.Context(), profileID, subID, time.Time{}, func(txStore Store) error {
			var err error
			updated, err = applyRefund(txStore)
			return err
		})
		if serErr != nil {
			return serErr
		}
		if !applied {
			return nil
		}
	} else {
		var applyErr error
		updated, applyErr = applyRefund(h.repo)
		if applyErr != nil {
			return applyErr
		}
	}
	if !updated {
		return nil
	}
	if reverseThrough != nil {
		if err := h.reverseBillingCycleMeters(r.Context(), profileID, *reverseThrough, reason); err != nil {
			return err
		}
	}
	h.invalidateProfileAccess(profileID)
	slog.Info("billing: marked subscription past_due for refunded charge",
		"profile", profileID, "subscription", subID, "charge", ch.ID, "access_ended", current)
	return nil
}

// revokeChargeAddonSubscription ends a separately billed add-on whose charge was
// fully refunded or disputed: cancelled at Stripe now, with no proration credit,
// and closed locally without waiting for the deletion webhook. A subscription
// that is not one of the profile's open add-ons is left alone.
func (h *Handler) revokeChargeAddonSubscription(r *http.Request, profileID, subID string, ch *stripe.Charge, reason string) error {
	lister, ok := h.repo.(addonSubscriptionLister)
	if !ok {
		return nil
	}
	addonSubs, err := lister.ListBillableAddonSubscriptionIDs(r.Context(), profileID)
	if err != nil {
		return err
	}
	if !slices.Contains(addonSubs, subID) {
		return nil
	}
	var customerID string
	if ch.Customer != nil {
		customerID = ch.Customer.ID
	}
	if err := h.stripe.cancelStripeSubscription(r.Context(), subID, customerID); err != nil {
		return fmt.Errorf("cancel add-on subscription %s after %s: %w", subID, reason, err)
	}
	if h.engine != nil {
		if err := h.engine.CancelSubscriptionItemsForStripeSubExcept(r.Context(), profileID, subID, nil); err != nil {
			return fmt.Errorf("close add-on items for subscription %s: %w", subID, err)
		}
	}
	h.invalidateProfileAccess(profileID)
	slog.Info("billing: canceled add-on subscription for "+reason,
		"profile", profileID, "subscription", subID, "charge", ch.ID)
	return nil
}

// refundedChargePeriod is which billing period a refunded plan charge paid for.
type refundedChargePeriod int

const (
	// refundedPeriodUnknown: the charge or the subscription carries no date to
	// tell. The period is marked unpaid but keeps its grace.
	refundedPeriodUnknown refundedChargePeriod = iota
	// refundedPeriodEarlier: an earlier period's charge. The current period is
	// paid for and the plan is left alone.
	refundedPeriodEarlier
	// refundedPeriodCurrent: the charge that paid for the period the subscriber
	// is in now. Access ends now.
	refundedPeriodCurrent
)

// chargeFundedCurrentPeriod reports whether ch paid for the billing period the
// subscription is in now, an earlier one, or cannot be told. Refunding an old
// charge says nothing about a period the subscriber has paid for since, so only
// a charge from the current period may end their access.
//
// Only Stripe knows when the current period began, so this reads it from the
// live subscription. Anything it cannot establish — a charge with no timestamp,
// a subscription that reports no period — is unknown, never current: ending
// someone's paid access has to be the case that is certain, not the case that
// is likely.
//
// The second result is the end of that period, which the caller records so a
// later sync of the same period cannot hand the access back.
func (h *Handler) chargeFundedCurrentPeriod(r *http.Request, subID string, ch *stripe.Charge) (refundedChargePeriod, *time.Time, error) {
	if ch == nil || ch.Created <= 0 {
		return refundedPeriodUnknown, nil, nil
	}
	sub, err := h.stripe.fetchSubscriptionForBilling(r.Context(), subID)
	if err != nil {
		return refundedPeriodUnknown, nil, err
	}
	start := h.subscriptionPeriodStart(r, sub)
	if start == nil {
		return refundedPeriodUnknown, nil, nil
	}
	// Both stamps are Stripe's and a charge is created after its period begins,
	// so the allowance only absorbs rounding.
	if time.Unix(ch.Created, 0).Before(start.Add(-currentPeriodChargeSlack)) {
		return refundedPeriodEarlier, nil, nil
	}
	return refundedPeriodCurrent, h.subscriptionPeriodEnd(r, sub), nil
}

// periodAccessRevoker is implemented by the Postgres repository. It is optional
// so the store fakes that predate it keep working.
type periodAccessRevoker interface {
	RevokePeriodAccess(ctx context.Context, profileID string, through time.Time) error
}

// currentPeriodChargeSlack is how far before the period start a charge may be
// stamped and still count as that period's. The previous period's charge is a
// whole billing cycle earlier, the shortest of which is a week.
const currentPeriodChargeSlack = time.Hour

// chargeSubscriptionID resolves the subscription a charge funded. A charge's
// PaymentIntent has no direct Invoice/Subscription reference in this Stripe
// API version, so this tries two independent paths, cheapest first:
//
//  1. Checkout Session -> Subscription, mirroring chargeGrantRefs's lookup.
//     One API call, and the only path that resolves the very first (signup)
//     charge, since a subscription-mode Checkout Session carries the
//     resulting Subscription directly.
//  2. Invoice Payments -> Invoice -> Subscription. Two API calls, tried only
//     when (1) finds nothing: the only path that resolves a subscription's
//     automatic RENEWAL charges, since those invoice the PaymentIntent
//     directly and were never attached to any Checkout Session.
//
// Relying on (1) alone silently no-ops revocation for every charge after the
// first, since renewal invoices are never attached to a Checkout Session.
func (h *Handler) chargeSubscriptionID(ctx context.Context, ch *stripe.Charge) (string, error) {
	subID, _, err := h.chargeSubscription(ctx, ch)
	return subID, err
}

// chargeSubscription is chargeSubscriptionID with why Stripe billed the charge:
// a new period, or a change in the middle of one.
func (h *Handler) chargeSubscription(ctx context.Context, ch *stripe.Charge) (string, stripe.InvoiceBillingReason, error) {
	if ch.PaymentIntent == nil || ch.PaymentIntent.ID == "" {
		return "", "", nil
	}
	sessionCtx, sessionCancel := boundStripeContext(ctx)
	defer sessionCancel()
	listParams := &stripe.CheckoutSessionListParams{
		PaymentIntent: stripe.String(ch.PaymentIntent.ID),
	}
	listParams.Context = sessionCtx
	iter := h.stripe.checkoutSessions.List(listParams)
	for iter.Next() {
		s := iter.CheckoutSession()
		if s != nil && s.Subscription != nil && s.Subscription.ID != "" {
			slog.Info("billing: resolved charge subscription via checkout session", "charge", ch.ID)
			return s.Subscription.ID, stripe.InvoiceBillingReasonSubscriptionCreate, nil
		}
	}
	if err := iter.Err(); err != nil {
		return "", "", fmt.Errorf("list checkout sessions for charge %s: %w", ch.ID, err)
	}

	// Independent bound from the session.List call above (not shared): time
	// spent iterating that call must not eat into this one's own budget.
	invoiceCtx, invoiceCancel := boundStripeContext(ctx)
	defer invoiceCancel()
	invoiceListParams := &stripe.InvoicePaymentListParams{
		Payment: &stripe.InvoicePaymentListPaymentParams{
			PaymentIntent: stripe.String(ch.PaymentIntent.ID),
		},
	}
	invoiceListParams.Context = invoiceCtx
	invoiceIter := h.stripe.invoicePayments.List(invoiceListParams)
	for invoiceIter.Next() {
		ip := invoiceIter.InvoicePayment()
		if ip == nil || ip.Invoice == nil || ip.Invoice.ID == "" {
			continue
		}
		// Independent bound (not sctx, which guards only the two List calls
		// above): refreshInvoice applies its own fresh boundStripeContext.
		inv, err := h.stripe.refreshInvoice(ctx, ip.Invoice.ID)
		if err != nil {
			return "", "", fmt.Errorf("refresh invoice for charge %s: %w", ch.ID, err)
		}
		if subID := invoiceSubscriptionID(inv); subID != "" {
			slog.Info("billing: resolved charge subscription via invoice payment", "charge", ch.ID)
			return subID, inv.BillingReason, nil
		}
	}
	if err := invoiceIter.Err(); err != nil {
		return "", "", fmt.Errorf("list invoice payments for charge %s: %w", ch.ID, err)
	}
	// Neither path found a subscription — normal for a one-time add-on or
	// credit-pack charge, not worth a warning on its own.
	return "", "", nil
}

func chargeFullyRefunded(ch *stripe.Charge) bool {
	return ch != nil && (ch.Refunded || (ch.Amount > 0 && ch.AmountRefunded >= ch.Amount))
}

// chargeGrantRefs resolves the stripe_ref values grants were recorded under for
// this charge: the Checkout Session ids behind its PaymentIntent.
func (h *Handler) chargeGrantRefs(ctx context.Context, ch *stripe.Charge) ([]string, error) {
	if ch.PaymentIntent == nil || ch.PaymentIntent.ID == "" {
		return nil, nil
	}
	sctx, cancel := boundStripeContext(ctx)
	defer cancel()
	refs := []string{}
	listParams := &stripe.CheckoutSessionListParams{
		PaymentIntent: stripe.String(ch.PaymentIntent.ID),
	}
	listParams.Context = sctx
	iter := h.stripe.checkoutSessions.List(listParams)
	for iter.Next() {
		if s := iter.CheckoutSession(); s != nil && s.ID != "" {
			refs = append(refs, s.ID)
		}
	}
	if err := iter.Err(); err != nil {
		return nil, fmt.Errorf("list checkout sessions for charge %s: %w", ch.ID, err)
	}
	return refs, nil
}
