package billing

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/stripe/stripe-go/v82"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

func (h *Handler) applyCheckoutSession(r *http.Request, sess *stripe.CheckoutSession) error {
	profileID := strings.TrimSpace(sess.ClientReferenceID)
	if profileID == "" && sess.Metadata != nil {
		profileID = strings.TrimSpace(sess.Metadata["profile_id"])
	}
	if profileID == "" && sess.Customer != nil {
		state, err := h.repo.GetByStripeCustomerID(r.Context(), sess.Customer.ID)
		if err != nil {
			return err
		}
		if state != nil {
			profileID = state.ProfileID
		}
	}
	if profileID == "" {
		return fmt.Errorf("checkout session %s missing profile_id", sess.ID)
	}
	if sess.Customer != nil && sess.Customer.ID != "" {
		if err := h.repo.SaveStripeCustomerID(r.Context(), profileID, sess.Customer.ID); err != nil {
			return fmt.Errorf("bind checkout customer for profile %s: %w", profileID, err)
		}
	}
	h.stampCheckoutConsent(r.Context(), profileID, sess)

	kind := ""
	if sess.Metadata != nil {
		kind = sess.Metadata["kind"]
	}
	if kind == entitlementkit.OfferAddonRecurring {
		return h.fulfillAddonCheckoutSession(r, profileID, sess)
	}
	if kind == "offer" || kind == entitlementkit.OfferPackOneTime || kind == entitlementkit.OfferProductOneTime {
		return h.fulfillOfferCheckoutSession(r, profileID, sess)
	}
	if kind == "credit_pack" {
		// Apply credits live on Jobs after cutover — never grant on pad meters.
		return h.applyCreditPackCheckoutSession(r, profileID, sess)
	}
	if sess.Mode == stripe.CheckoutSessionModePayment {
		// Prefer DB offer fulfillment when offer_id/pack_id is present.
		// Propagate fulfill errors — never fall through to the credit-pack path
		// (that hid failures and could double-apply meters).
		if sess.Metadata != nil && (strings.TrimSpace(sess.Metadata["offer_id"]) != "" || strings.TrimSpace(sess.Metadata["pack_id"]) != "") {
			return h.fulfillOfferCheckoutSession(r, profileID, sess)
		}
		return h.applyCreditPackCheckoutSession(r, profileID, sess)
	}

	if sess.Mode == stripe.CheckoutSessionModeSubscription {
		if sess.Subscription == nil || sess.Subscription.ID == "" {
			// Paid subscription checkout without a sub id is a Stripe anomaly —
			// ACK'ing would permanently drop the grant once the event is claimed.
			return fmt.Errorf("checkout session %s subscription mode missing subscription id", sess.ID)
		}
		// Bound started here, not earlier in the function — the DB write and
		// branch checks above must not eat into this call's own budget.
		sctx, cancel := boundStripeContext(r.Context())
		defer cancel()
		sub, err := h.stripe.client.V1Subscriptions.Retrieve(sctx, sess.Subscription.ID, &stripe.SubscriptionRetrieveParams{})
		if err != nil {
			return err
		}
		return h.applySubscriptionForProfile(r, profileID, sub, time.Time{})
	}

	if sess.Subscription == nil || sess.Subscription.ID == "" {
		return nil
	}
	sctx, cancel := boundStripeContext(r.Context())
	defer cancel()
	sub, err := h.stripe.client.V1Subscriptions.Retrieve(sctx, sess.Subscription.ID, &stripe.SubscriptionRetrieveParams{})
	if err != nil {
		return err
	}
	return h.applySubscriptionForProfile(r, profileID, sub, time.Time{})
}

type stripeFetchError struct {
	msg string
	err error
}

func (e *stripeFetchError) Error() string { return e.msg }
func (e *stripeFetchError) Unwrap() error { return e.err }

type subscriptionEventSerializer interface {
	// WithSubscriptionEvent(ctx, profileID, subscriptionID, eventAt, apply).
	WithSubscriptionEvent(context.Context, string, string, time.Time, func(Store) error) (bool, error)
}

func (h *Handler) applySubscription(r *http.Request, sub *stripe.Subscription, eventAt time.Time) error {
	if sub == nil || strings.TrimSpace(sub.ID) == "" {
		return fmt.Errorf("subscription webhook missing id")
	}
	profileID, err := h.subscriptionProfileID(r, sub)
	if err != nil {
		return err
	}
	if profileID == "" {
		// Webhook payloads may still be sparse; resolve via customer first.
		var hydrated *stripe.Subscription
		hydrated, err = h.stripe.fetchSubscriptionForBilling(r.Context(), sub.ID)
		if err != nil {
			return err
		}
		sub = hydrated
		profileID, err = h.subscriptionProfileID(r, sub)
		if err != nil {
			return err
		}
	}
	if profileID == "" {
		return fmt.Errorf("subscription %s missing profile_id", sub.ID)
	}
	return h.applySubscriptionForProfile(r, profileID, sub, eventAt)
}

func (h *Handler) subscriptionProfileID(r *http.Request, sub *stripe.Subscription) (string, error) {
	profileID := ""
	if sub.Metadata != nil {
		profileID = strings.TrimSpace(sub.Metadata["profile_id"])
	}
	if profileID == "" && sub.Customer != nil {
		state, err := h.repo.GetByStripeCustomerID(r.Context(), sub.Customer.ID)
		if err != nil {
			return "", err
		}
		if state != nil {
			profileID = state.ProfileID
		}
	}
	return profileID, nil
}

// applySubscriptionForProfile stores a subscription snapshot on profileID. A
// profile that no longer exists (Stripe metadata naming an erased account) is
// logged and acknowledged: a Stripe retry cannot create the row, so failing
// would only replay the event until Stripe gave up.
func (h *Handler) applySubscriptionForProfile(r *http.Request, profileID string, sub *stripe.Subscription, eventAt time.Time) error {
	err := h.applySubscriptionToProfile(r, profileID, sub, eventAt)
	if errors.Is(err, ErrBillingProfileNotFound) {
		slog.WarnContext(r.Context(), "billing: subscription names a missing profile; acknowledging",
			"profile", profileID, "subscription", sub.ID, "error", err)
		return nil
	}
	return err
}

func (h *Handler) applySubscriptionToProfile(r *http.Request, profileID string, sub *stripe.Subscription, eventAt time.Time) error {
	priorPlanSub := h.livePlanSubscriptionID(r.Context(), profileID)
	if err := h.applySubscriptionSnapshotForEvent(r, profileID, sub, eventAt); err != nil {
		return err
	}
	h.checkDuplicatePlanSubscription(r.Context(), profileID, priorPlanSub)
	return nil
}

// livePlanSubscriptionID is the profile's recorded plan subscription while it
// is still billing, "" otherwise or when it cannot be read.
func (h *Handler) livePlanSubscriptionID(ctx context.Context, profileID string) string {
	state, err := h.repo.GetByProfileID(ctx, profileID)
	if err != nil {
		slog.WarnContext(ctx, "billing: duplicate plan check skipped; prior subscription unreadable", "profile", profileID, "error", err)
		return ""
	}
	if state == nil || !planSubscriptionBilling(state.SubscriptionStatus) {
		return ""
	}
	return strings.TrimSpace(state.StripeSubscriptionID)
}

func planSubscriptionBilling(status string) bool {
	switch strings.ToLower(strings.TrimSpace(status)) {
	case "active", "trialing", "past_due", "unpaid":
		return true
	default:
		return false
	}
}

// checkDuplicatePlanSubscription pages when a snapshot moved the profile from
// one billing plan subscription to a different one that is also billing. The
// checkout guard refuses a new Checkout only while a plan subscription is on
// file, so two Checkouts opened before either completed (two tabs, two
// devices) both start subscriptions. Every later event then flips the profile
// between them, cancelling the recorded one drops a paying customer to Free,
// and the second charge was invisible to everyone but the customer.
func (h *Handler) checkDuplicatePlanSubscription(ctx context.Context, profileID, prior string) {
	if prior == "" {
		return
	}
	state, err := h.repo.GetByProfileID(ctx, profileID)
	if err != nil {
		slog.WarnContext(ctx, "billing: duplicate plan check skipped; current subscription unreadable",
			"profile", profileID, "previous_subscription", prior, "error", err)
		return
	}
	if state == nil || !planSubscriptionBilling(state.SubscriptionStatus) {
		return
	}
	current := strings.TrimSpace(state.StripeSubscriptionID)
	if current == "" || current == prior {
		return
	}
	slog.ErrorContext(ctx, "billing: profile holds two billing plan subscriptions",
		"profile", profileID, "customer", state.StripeCustomerID,
		"subscription", current, "previous_subscription", prior)
	h.alertDuplicatePlanSubscription(ctx, profileID, state.StripeCustomerID, prior, current)
}

func (h *Handler) applySubscriptionSnapshotForEvent(r *http.Request, profileID string, sub *stripe.Subscription, eventAt time.Time) error {
	if serializer, ok := h.repo.(subscriptionEventSerializer); ok {
		// Always fetch an authoritative Stripe snapshot BEFORE acquiring
		// Postgres's FOR NO KEY UPDATE profile lock + pool connection so a
		// slow Stripe API response cannot hold DB locks across network I/O.
		fresh, err := h.stripe.fetchSubscriptionForBilling(r.Context(), sub.ID)
		if err != nil {
			return err
		}
		applied, err := serializer.WithSubscriptionEvent(r.Context(), profileID, sub.ID, eventAt, func(txStore Store) error {
			locked := *h
			locked.repo = txStore
			resolvedProfileID, err := locked.subscriptionProfileID(r, fresh)
			if err != nil {
				return err
			}
			if resolvedProfileID == "" || resolvedProfileID != profileID {
				return fmt.Errorf("subscription %s ownership changed during refresh", fresh.ID)
			}
			return locked.applySubscriptionSnapshot(r, profileID, fresh)
		})
		if err != nil {
			return err
		}
		if !applied {
			slog.InfoContext(r.Context(), "billing: ignoring stale subscription webhook",
				"profile", profileID, "subscription", sub.ID, "event_at", eventAt)
		} else {
			h.invalidateProfileAccess(profileID)
		}
		return nil
	}

	// Lightweight stores used by focused unit tests retain the legacy callback
	// surface; production Repository always takes the transaction path above.
	if !eventAt.IsZero() {
		ok, err := h.repo.ShouldApplySubscriptionEvent(r.Context(), profileID, eventAt)
		if err != nil {
			return err
		}
		if !ok {
			slog.InfoContext(r.Context(), "billing: ignoring stale subscription webhook",
				"profile", profileID, "subscription", sub.ID, "event_at", eventAt)
			return nil
		}
	}
	if err := h.applySubscriptionSnapshot(r, profileID, sub); err != nil {
		return err
	}
	if err := h.repo.MarkSubscriptionEventApplied(r.Context(), profileID, eventAt); err != nil {
		return err
	}
	h.invalidateProfileAccess(profileID)
	return nil
}

func (h *Handler) applySubscriptionSnapshot(r *http.Request, profileID string, sub *stripe.Subscription) error {
	if sub.Items == nil || len(sub.Items.Data) == 0 {
		fetched, err := h.stripe.fetchSubscriptionForBilling(r.Context(), sub.ID)
		if err != nil {
			return err
		}
		sub = fetched
	}
	if sub.Status == stripe.SubscriptionStatusCanceled || sub.Status == stripe.SubscriptionStatusIncompleteExpired {
		return h.clearSubscription(r, sub)
	}

	// The actual purchased price is authoritative. A plan change through the
	// Stripe billing portal updates the subscription's price item but NOT the
	// metadata written once at checkout, so resolving from metadata first would
	// persist and grant the wrong plan on portal upgrades/downgrades. Fall back
	// to metadata only when no known price matches.
	planID, priceBook, interval, planMatched := h.resolveSubscriptionPlanPriceBookAndInterval(r, sub)

	// An unmatched subscription is NOT a downgrade. Add-on-only and credit
	// subscriptions carry no plan price and no plan_id metadata, so coercing to
	// PlanFree here would silently strip a paying subscriber of their plan the
	// next time any of their other subscriptions emitted a webhook.
	if !planMatched {
		state, err := h.repo.GetByProfileID(r.Context(), profileID)
		if err != nil {
			return err
		}
		if state != nil {
			recorded := strings.TrimSpace(state.StripeSubscriptionID)
			if recorded != sub.ID {
				// This webhook is about a different subscription than the one
				// backing the profile's plan. Leave the plan row alone entirely
				// and only reconcile the things that are per-subscription.
				// An empty `recorded` counts as different too: writing an add-on or
				// credits subscription onto the empty plan row made every later
				// plan checkout fail with 409 already-subscribed, forever.
				slog.InfoContext(r.Context(), "billing: skipping plan update for non-plan subscription",
					"profile", profileID, "subscription", sub.ID, "plan_subscription", recorded)
				if err := h.syncSubscriptionAddons(r, profileID, sub); err != nil {
					return err
				}
				return nil
			}
			planID = NormalizePlanID(state.PlanID)
			if recordedBook, ok := normalizePriceBook(state.PriceBook); ok {
				priceBook = recordedBook
			}
		}
	}

	status := string(sub.Status)
	periodEnd := h.subscriptionPeriodEnd(r, sub)
	if sub.Customer != nil && sub.Customer.ID != "" {
		if err := h.repo.SaveStripeCustomerID(r.Context(), profileID, sub.Customer.ID); err != nil {
			return fmt.Errorf("bind subscription customer for profile %s: %w", profileID, err)
		}
	}
	// Snapshot before the write so the transition has a "from". Best-effort:
	// see recordSubscriptionTransition.
	h.recordSubscriptionTransition(r, profileID, planID, status, sub.ID)
	if combined, ok := h.repo.(subscriptionSnapshotStore); ok {
		if err := combined.UpdateSubscriptionWithPriceBook(
			r.Context(), profileID, planID, status, sub.ID, periodEnd, priceBook, interval); err != nil {
			return err
		}
	} else if err := h.repo.UpdateSubscription(r.Context(), profileID, planID, status, sub.ID, periodEnd); err != nil {
		return err
	} else if priceBookStore, ok := h.repo.(interface {
		SaveSubscriptionPriceBook(context.Context, string, string) error
	}); ok {
		if err := priceBookStore.SaveSubscriptionPriceBook(r.Context(), profileID, priceBook); err != nil {
			return err
		}
	}
	if canceller, ok := h.repo.(subscriptionCancellationStore); ok {
		if err := canceller.SaveSubscriptionCancellation(
			r.Context(), profileID, sub.ID, sub.CancelAtPeriodEnd, subscriptionCancelAt(sub)); err != nil {
			return err
		}
	}
	if err := h.syncSubscriptionAddons(r, profileID, sub); err != nil {
		return err
	}
	// Only mint a full cycle of allowances when the subscription is actually
	// active or trialing (never for past_due/unpaid renewals whose DB access is
	// capped to the dunning window), and never for a period already refunded.
	if status == "active" || status == "trialing" {
		revoked := false
		if periodEnd != nil {
			live, err := h.repo.GetByProfileID(r.Context(), profileID)
			if err != nil {
				return err
			}
			if live != nil && live.AccessRevokedThrough != nil && !periodEnd.After(*live.AccessRevokedThrough) {
				revoked = true
			}
		}
		if !revoked {
			if err := h.grantBillingCycleMeters(r, profileID, planID, status, periodEnd); err != nil {
				return err
			}
		}
	}
	// job_applies credits moved to linear-pad-jobs — do not grant on pad meters.
	return nil
}

// subscriptionSnapshotStore writes the whole Stripe-owned snapshot in one
// statement: plan, status, subscription id, period end, price book and cycle.
//
// Named rather than asserted inline. As an anonymous interface literal, adding a
// parameter here would have made the production repository quietly stop
// matching, and the snapshot would have fallen through to the older two-write
// path with the new column never written — a silent downgrade with nothing red.
// The compile-time assertion below turns that into a build failure.
type subscriptionSnapshotStore interface {
	UpdateSubscriptionWithPriceBook(
		ctx context.Context,
		profileID, planID, status, subscriptionID string,
		periodEnd *time.Time,
		priceBook, interval string,
	) error
}

var _ subscriptionSnapshotStore = (*Repository)(nil)

// subscriptionCancellationStore keeps whether the plan subscription is set to
// end. A member who cancelled in the portal stays active until the period runs
// out; without this the billing page read them as an ordinary renewing plan and
// offered "Cancel plan" again. Asserted for the same reason as above.
type subscriptionCancellationStore interface {
	SaveSubscriptionCancellation(ctx context.Context, profileID, subscriptionID string, atPeriodEnd bool, cancelAt *time.Time) error
}

var _ subscriptionCancellationStore = (*Repository)(nil)

// subscriptionCancelAt is Stripe's scheduled end of sub, nil when none is set.
func subscriptionCancelAt(sub *stripe.Subscription) *time.Time {
	if sub == nil || sub.CancelAt <= 0 {
		return nil
	}
	at := time.Unix(sub.CancelAt, 0).UTC()
	return &at
}

func (s *stripeAPI) fetchSubscriptionForBilling(ctx context.Context, id string) (*stripe.Subscription, error) {
	sctx, cancel := boundStripeContext(ctx)
	defer cancel()
	sub, err := s.client.V1Subscriptions.Retrieve(sctx, id, &stripe.SubscriptionRetrieveParams{})
	if err != nil {
		return nil, &stripeFetchError{msg: "stripe subscription fetch failed", err: err}
	}
	return sub, nil
}

// refreshCheckoutSession loads the session at the SDK API version, with the
// charge behind its payment so offer fulfilment can see a refund or dispute
// that landed before this event did (checkoutPaymentReversed).
func (s *stripeAPI) refreshCheckoutSession(ctx context.Context, id string) (*stripe.CheckoutSession, error) {
	id = strings.TrimSpace(id)
	if id == "" {
		return nil, fmt.Errorf("checkout session missing id")
	}
	sctx, cancel := boundStripeContext(ctx)
	defer cancel()
	params := &stripe.CheckoutSessionRetrieveParams{}
	params.AddExpand("payment_intent.latest_charge")
	return s.client.V1CheckoutSessions.Retrieve(sctx, id, params)
}

// refreshInvoice loads the invoice at the SDK API version.
func (s *stripeAPI) refreshInvoice(ctx context.Context, id string) (*stripe.Invoice, error) {
	id = strings.TrimSpace(id)
	if id == "" {
		return nil, fmt.Errorf("invoice missing id")
	}
	sctx, cancel := boundStripeContext(ctx)
	defer cancel()
	return s.client.V1Invoices.Retrieve(sctx, id, &stripe.InvoiceRetrieveParams{})
}

// refreshCharge loads the charge at the SDK API version.
func (s *stripeAPI) refreshCharge(ctx context.Context, id string) (*stripe.Charge, error) {
	id = strings.TrimSpace(id)
	if id == "" {
		return nil, fmt.Errorf("charge missing id")
	}
	sctx, cancel := boundStripeContext(ctx)
	defer cancel()
	return s.client.V1Charges.Retrieve(sctx, id, &stripe.ChargeRetrieveParams{})
}

// recordSubscriptionTransition appends one row of status history (migration
// 159) when the status or plan actually changed.
//
// Strictly best-effort, and called BEFORE the authoritative write so it can
// read the prior state. History is only ever used for funnel metrics, so a
// failure here must never fail a webhook — a 5xx would make Stripe retry the
// whole event and re-run its entitlement effects, which is an enormously worse
// outcome than a missing row in a metrics table.
//
// Unchanged transitions are skipped: Stripe re-sends customer.subscription.updated
// for changes this service does not model (default payment method, metadata),
// and recording those would bury the real transitions in noise.
func (h *Handler) recordSubscriptionTransition(r *http.Request, profileID, planID, status, subID string) {
	if h.support == nil || profileID == "" {
		return
	}
	prev, err := h.repo.GetByProfileID(r.Context(), profileID)
	if err != nil {
		slog.WarnContext(r.Context(), "billing: subscription history read failed", "profile", profileID, "error", err)
		return
	}
	var prevStatus, prevPlan string
	if prev != nil {
		prevStatus, prevPlan = prev.SubscriptionStatus, prev.PlanID
	}
	if prevStatus == status && prevPlan == planID {
		return
	}
	if err := h.support.RecordSubscriptionEvent(r.Context(), SubscriptionEvent{
		ProfileID: profileID, Status: status, PreviousStatus: prevStatus,
		PlanID: planID, PreviousPlan: prevPlan, StripeSubscriptionID: subID,
	}); err != nil {
		slog.WarnContext(r.Context(), "billing: subscription history write failed", "profile", profileID, "error", err)
	}
}
