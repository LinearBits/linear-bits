package billing

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/stripe/stripe-go/v82"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// addonIdempotencyKey keys one direct subscription-item create attempt. A
// client retry key cannot safely span remove/re-add: Stripe would replay the
// cached create response for the now-deleted item. The serialized live
// subscription check handles retries, while each actual create gets a new key.
func addonIdempotencyKey(profileID, offerID, subscriptionID string, quantity int, at time.Time) string {
	return fmt.Sprintf("addon:%s:%s:%s:%d:%d", profileID, offerID, subscriptionID, quantity, at.UnixNano())
}

// subscriptionItemForPrice finds the live item billing a given price.
func subscriptionItemForPrice(sub *stripe.Subscription, priceID string) *stripe.SubscriptionItem {
	if sub == nil || sub.Items == nil {
		return nil
	}
	for _, item := range sub.Items.Data {
		if item == nil || item.Price == nil {
			continue
		}
		if item.Price.ID == priceID {
			return item
		}
	}
	return nil
}

var fallbackAddonLocks profileLockSet

// lockAddonProfile serializes add-on mutations for one profile: first within
// this process (so concurrent local callers queue without pinning connections),
// then across replicas through the store's advisory-lock lease when it has one.
// The returned serializer is where the local write must go: the lease's own
// connection when there is one, so the operation never holds the lease
// connection and a second serializing connection at once; nil when the store
// does not serialize subscription events.
func (h *Handler) lockAddonProfile(ctx context.Context, profileID string) (func(), subscriptionEventSerializer, error) {
	if h == nil {
		return func() {}, nil, nil
	}
	serializer, _ := h.repo.(subscriptionEventSerializer)
	if strings.TrimSpace(profileID) == "" {
		return func() {}, serializer, nil
	}
	locks := h.addonLocks
	if locks == nil {
		locks = &fallbackAddonLocks
	}
	unlockLocal := locks.lock(profileID)
	leaser, ok := h.repo.(addonProfileLeaser)
	if !ok {
		return unlockLocal, serializer, nil
	}
	lease, err := leaser.AcquireAddonProfileLease(ctx, profileID)
	if err != nil {
		unlockLocal()
		return nil, nil, err
	}
	if lease == nil {
		return unlockLocal, serializer, nil
	}
	return func() {
		lease.Release()
		unlockLocal()
	}, lease, nil
}

// addAddonToExistingSubscription attaches a recurring offer to the user's active Stripe sub.
// External Stripe API HTTP calls run under a per-profile lock (in-process plus a
// cross-replica advisory lease) outside any Postgres transaction;
// WithSubscriptionEvent is opened only for the local database write so slow
// Stripe I/O never holds DB row locks.
func (h *Handler) addAddonToExistingSubscription(r *http.Request, p *identitykit.Profile, offerID string, quantity int) (*entitlementkit.SubscriptionItem, error) {
	if h.engine == nil || p == nil {
		return nil, ErrBillingNotConfigured
	}
	unlock, serializer, err := h.lockAddonProfile(r.Context(), p.ID)
	if err != nil {
		return nil, err
	}
	defer unlock()

	out, err := h.attachAddonInStripe(r, p, offerID, quantity)
	if err != nil {
		return nil, err
	}
	if err := h.persistAddonSubscriptionItemWith(r.Context(), serializer, p.ID, *out); err != nil {
		return nil, err
	}
	return out, nil
}

func (h *Handler) persistAddonSubscriptionItem(ctx context.Context, profileID string, out entitlementkit.SubscriptionItem) error {
	serializer, _ := h.repo.(subscriptionEventSerializer)
	return h.persistAddonSubscriptionItemWith(ctx, serializer, profileID, out)
}

func (h *Handler) persistAddonSubscriptionItemWith(ctx context.Context, serializer subscriptionEventSerializer, profileID string, out entitlementkit.SubscriptionItem) error {
	if serializer != nil {
		applied, err := serializer.WithSubscriptionEvent(ctx, profileID, "", time.Time{}, func(Store) error {
			return h.engine.UpsertSubscriptionItem(ctx, out)
		})
		if err != nil {
			return err
		}
		if !applied {
			return fmt.Errorf("addon attach serialization skipped for profile %s", profileID)
		}
		return nil
	}
	return h.engine.UpsertSubscriptionItem(ctx, out)
}

func (h *Handler) attachAddonInStripe(r *http.Request, p *identitykit.Profile, offerID string, quantity int) (*entitlementkit.SubscriptionItem, error) {
	offerID = strings.TrimSpace(offerID)
	offer, ok := h.engine.Offer(r.Context(), offerID)
	// Same sellability bar as createOfferCheckoutSession: a hidden offer is not
	// for sale, whichever of the two purchase paths the request takes.
	if !ok || !offer.Active || !offer.Visible || offer.Kind != entitlementkit.OfferAddonRecurring {
		return nil, ErrInvalidCreditPack
	}
	moved, err := offerMovedToJobs(r.Context(), h.engine, offerID)
	if err != nil {
		return nil, err
	}
	if moved {
		return nil, ErrCreditsMovedToJobs
	}
	priceID := strings.TrimSpace(offer.StripePriceID)
	if priceID == "" {
		return nil, ErrInvalidCreditPack
	}
	existingItem, err := h.engine.GetSubscriptionItem(r.Context(), p.ID, offer.ID)
	if err != nil {
		return nil, err
	}
	if existingItem != nil && addonSubscriptionOpen(existingItem.Status) && !strings.EqualFold(existingItem.Status, "active") {
		return nil, ErrAlreadySubscribed
	}
	state, err := h.repo.GetByProfileID(r.Context(), p.ID)
	if err != nil {
		return nil, err
	}
	subscriptionID := ""
	if existingItem != nil && addonSubscriptionOpen(existingItem.Status) {
		subscriptionID = strings.TrimSpace(existingItem.StripeSubscriptionID)
	}
	if subscriptionID == "" && state != nil {
		subscriptionID = strings.TrimSpace(state.StripeSubscriptionID)
	}
	if subscriptionID == "" {
		if existingItem != nil && addonSubscriptionOpen(existingItem.Status) {
			return nil, ErrAlreadySubscribed
		}
		return nil, ErrNoActiveSubscription
	}
	quantity = boundOfferQuantity(quantity, offer.MaxQuantity)
	if quantity <= 0 {
		return nil, ErrInvalidCreditPack
	}
	// Each Stripe call gets its own bounded context so a slow Get does not eat
	// into the following Update/New call's budget.
	getCtx, getCancel := boundStripeContext(r.Context())
	defer getCancel()
	// Re-check the live subscription first: a stale local row (or a duplicate
	// submit) must update the item that is already billing rather than attach a
	// second one.
	sub, err := h.stripe.client.V1Subscriptions.Retrieve(getCtx, subscriptionID, &stripe.SubscriptionRetrieveParams{})
	if err != nil {
		return nil, err
	}
	// A trial covers every item on its subscription, so an add-on attached to a
	// trialing plan would run free until the trial ends. Answering "no
	// subscription" sends the purchase to its own Checkout, billed now.
	if sub == nil || sub.Status != stripe.SubscriptionStatusActive {
		return nil, ErrNoActiveSubscription
	}
	existingAtPrice := subscriptionItemForPrice(sub, priceID)
	if existingItem != nil && addonSubscriptionOpen(existingItem.Status) && existingAtPrice == nil {
		return nil, ErrAlreadySubscribed
	}
	if existingAtPrice != nil && sub.CancelAtPeriodEnd && (state == nil || subscriptionID != strings.TrimSpace(state.StripeSubscriptionID)) {
		// Removing a Checkout add-on schedules its own subscription to end with
		// the paid period; adding it back keeps it running.
		resumeCtx, resumeCancel := boundStripeContext(r.Context())
		defer resumeCancel()
		resumeParams := &stripe.SubscriptionUpdateParams{CancelAtPeriodEnd: stripe.Bool(false)}
		if _, err := h.stripe.client.V1Subscriptions.Update(resumeCtx, subscriptionID, resumeParams); err != nil {
			return nil, err
		}
	}
	writeCtx, writeCancel := boundStripeContext(r.Context())
	defer writeCancel()
	metadata := map[string]string{
		"offer_id":   offer.ID,
		"profile_id": p.ID,
	}

	var item *stripe.SubscriptionItem
	if existingAtPrice != nil {
		updateParams := &stripe.SubscriptionItemUpdateParams{
			Quantity: stripe.Int64(int64(quantity)),
			Metadata: metadata,
		}
		item, err = h.stripe.client.V1SubscriptionItems.Update(writeCtx, existingAtPrice.ID, updateParams)
	} else {
		createParams := &stripe.SubscriptionItemCreateParams{
			Subscription: stripe.String(subscriptionID),
			Price:        stripe.String(priceID),
			Quantity:     stripe.Int64(int64(quantity)),
			Metadata:     metadata,
		}
		createParams.SetIdempotencyKey(addonIdempotencyKey(
			p.ID,
			offer.ID,
			subscriptionID,
			quantity,
			time.Now(),
		))
		item, err = h.stripe.client.V1SubscriptionItems.Create(writeCtx, createParams)
	}
	if err != nil {
		return nil, err
	}
	if item == nil || strings.TrimSpace(item.ID) == "" {
		return nil, fmt.Errorf("Stripe returned no add-on item for %s", offer.ID)
	}
	endUnix := item.CurrentPeriodEnd
	if endUnix <= 0 && existingAtPrice != nil {
		endUnix = existingAtPrice.CurrentPeriodEnd
	}
	if endUnix <= 0 {
		return nil, fmt.Errorf("Stripe add-on item %s has no current period end", item.ID)
	}
	end := time.Unix(endUnix, 0).UTC()
	periodEnd := &end
	out := entitlementkit.SubscriptionItem{
		ProfileID: p.ID, OfferID: offer.ID, Quantity: quantity,
		StripeSubscriptionItemID: item.ID, StripeSubscriptionID: subscriptionID,
		Status: "active", CurrentPeriodEnd: periodEnd,
	}
	// Billing-cycle meters are granted by the plan subscription's own sync:
	// keyed by an add-on's period end, they would claim a fresh cycle and
	// refill the plan allowance mid-cycle.
	return &out, nil
}

// cancelStripeAddon stops Stripe billing the add-on. atPeriodEnd is true when
// its subscription was scheduled to end with the paid period: the local row
// then keeps its access until current_period_end, when Stripe ends it.
func (h *Handler) cancelStripeAddon(r *http.Request, profileID, offerID string) (atPeriodEnd bool, err error) {
	if h.engine == nil {
		return false, nil
	}
	item, err := h.engine.GetSubscriptionItem(r.Context(), profileID, offerID)
	if err != nil {
		return false, err
	}
	if item == nil {
		return false, nil
	}
	itemID := strings.TrimSpace(item.StripeSubscriptionItemID)
	if itemID == "" {
		if itemID, err = h.legacyAddonItemID(r, item); err != nil || itemID == "" {
			return false, err
		}
	}
	return h.stripe.removeStripeAddonItem(r.Context(), itemID)
}

// legacyAddonItemID finds the Stripe item billing a row stored without one,
// on the subscription the row names. Empty means Stripe bills nothing for it.
// A row still open that names no subscription cannot be shown to have stopped
// billing, so it is refused rather than closed locally.
func (h *Handler) legacyAddonItemID(r *http.Request, item *entitlementkit.SubscriptionItem) (string, error) {
	if !addonSubscriptionOpen(item.Status) {
		return "", nil
	}
	subID := strings.TrimSpace(item.StripeSubscriptionID)
	if subID == "" {
		return "", ErrAddonBillingUnresolved
	}
	sub, err := h.stripe.fetchSubscriptionForBilling(r.Context(), subID)
	if stripeNotFound(err) {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	if sub == nil || subscriptionEnded(sub.Status) || sub.Items == nil {
		return "", nil
	}
	for _, live := range sub.Items.Data {
		offerID, err := h.offerIDForAddonItem(r, sub, live)
		if err != nil {
			return "", err
		}
		if offerID == item.OfferID {
			return live.ID, nil
		}
	}
	if sub.Items.HasMore {
		return "", ErrAddonBillingUnresolved
	}
	return "", nil
}

// removeStripeAddonItem stops Stripe billing one add-on subscription item.
// atPeriodEnd reports that it ends with its paid period rather than now.
func (s *stripeAPI) removeStripeAddonItem(ctx context.Context, itemID string) (atPeriodEnd bool, err error) {
	// An add-on bought through Checkout is its own subscription with this as its
	// only item, and Stripe refuses to delete a subscription's last item: the
	// whole subscription has to end instead, or removal fails forever.
	getCtx, getCancel := boundStripeContext(ctx)
	defer getCancel()
	live, err := s.client.V1SubscriptionItems.Retrieve(getCtx, itemID, &stripe.SubscriptionItemRetrieveParams{})
	if stripeNotFound(err) {
		// Already gone at Stripe (removed in the portal or with its subscription):
		// the local row must still be cancellable, or the addon stays stuck active.
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if subID := strings.TrimSpace(live.Subscription); subID != "" {
		sub, err := s.fetchSubscriptionForBilling(ctx, subID)
		if err != nil {
			return false, err
		}
		if subscriptionEnded(sub.Status) {
			return false, nil
		}
		if sub.Items != nil && !sub.Items.HasMore && len(sub.Items.Data) == 1 &&
			sub.Items.Data[0] != nil && sub.Items.Data[0].ID == live.ID {
			// Its period is paid for: end it with that period, as the customer
			// portal does, instead of forfeiting the rest unrefunded.
			if sub.CancelAtPeriodEnd {
				return true, nil
			}
			updCtx, updCancel := boundStripeContext(ctx)
			defer updCancel()
			params := &stripe.SubscriptionUpdateParams{CancelAtPeriodEnd: stripe.Bool(true)}
			if _, err := s.client.V1Subscriptions.Update(updCtx, subID, params); err != nil {
				return false, err
			}
			return true, nil
		}
	}
	delCtx, delCancel := boundStripeContext(ctx)
	defer delCancel()
	_, err = s.client.V1SubscriptionItems.Delete(delCtx, itemID, &stripe.SubscriptionItemDeleteParams{})
	if stripeNotFound(err) {
		return false, nil
	}
	return false, err
}

// fulfillAddonCheckoutSession records a recurring offer without overwriting the plan subscription.
func (h *Handler) fulfillAddonCheckoutSession(r *http.Request, profileID string, sess *stripe.CheckoutSession) error {
	if h.engine == nil || sess == nil {
		return ErrBillingNotConfigured
	}
	offerID := ""
	if sess.Metadata != nil {
		offerID = strings.TrimSpace(sess.Metadata["offer_id"])
	}
	if offerID == "" {
		return ErrInvalidPlan
	}
	if checkoutPaymentReversed(sess) {
		slog.WarnContext(r.Context(), "billing: add-on checkout payment already refunded or disputed; not fulfilled",
			"session", sess.ID, "profile", profileID)
		return nil
	}
	if sess.Subscription == nil || sess.Subscription.ID == "" {
		// Defer fulfillment until Stripe identifies the subscription; the sync
		// below also requires an active item's current period end.
		return fmt.Errorf("addon checkout %s missing subscription id", sess.ID)
	}
	sctx, cancel := boundStripeContext(r.Context())
	defer cancel()
	sub, err := h.stripe.client.V1Subscriptions.Retrieve(sctx, sess.Subscription.ID, &stripe.SubscriptionRetrieveParams{})
	if err != nil {
		return err
	}
	if sub == nil || sub.Items == nil {
		return fmt.Errorf("addon checkout %s subscription items unavailable", sess.ID)
	}
	found := false
	for _, subItem := range sub.Items.Data {
		itemOfferID, err := h.offerIDForAddonItem(r, sub, subItem)
		if err != nil {
			return err
		}
		if itemOfferID != "" && (sub.Status == "" || entitlementkit.AddonStatusGrantsAccess(string(sub.Status))) && subItem.CurrentPeriodEnd <= 0 {
			return fmt.Errorf("Stripe active add-on item %s has no current period end", subItem.ID)
		}
		if itemOfferID == offerID {
			found = true
		}
	}
	if !found {
		return fmt.Errorf("addon checkout %s did not contain offer %s", sess.ID, offerID)
	}
	if err := h.syncSubscriptionAddons(r, profileID, sub); err != nil {
		return err
	}
	if subscriptionEnded(sub.Status) {
		// Cancelled (portal, dispute, account closure) before this event was
		// applied. The sync above closed the local row; there is nothing left to
		// fulfil, and failing would make Stripe redeliver an event no retry can
		// ever satisfy for its whole three-day window.
		slog.InfoContext(r.Context(), "billing: add-on checkout for an ended subscription acknowledged",
			"session", sess.ID, "subscription", sub.ID, "status", sub.Status)
		return nil
	}
	item, err := h.engine.GetSubscriptionItem(r.Context(), profileID, offerID)
	if err != nil {
		return err
	}
	if item == nil || item.StripeSubscriptionID != sess.Subscription.ID || !addonSubscriptionOpen(item.Status) {
		return fmt.Errorf("addon checkout %s did not synchronize offer %s", sess.ID, offerID)
	}
	// No billing-cycle meter grant here: this subscription's period end is not
	// the plan's, and a cycle keyed by it would refill the plan allowance.
	_, err = h.engine.RecordPurchase(r.Context(), entitlementkit.Purchase{
		ProfileID: profileID, OfferID: offerID, StripeSessionID: sess.ID, AmountCents: int(sess.AmountTotal), Status: "completed",
	})
	return err
}

func (h *Handler) syncSubscriptionAddons(r *http.Request, profileID string, sub *stripe.Subscription) error {
	if h.engine == nil || sub == nil || sub.Items == nil {
		return nil
	}
	keep := make([]string, 0, len(sub.Items.Data))
	for _, item := range sub.Items.Data {
		offerID, err := h.offerIDForAddonItem(r, sub, item)
		if err != nil {
			return err
		}
		if offerID == "" {
			continue
		}
		var periodEnd *time.Time
		if item.CurrentPeriodEnd > 0 {
			t := time.Unix(item.CurrentPeriodEnd, 0).UTC()
			periodEnd = &t
		}
		qty := int(item.Quantity)
		if qty <= 0 {
			qty = 1
		}
		status := string(sub.Status)
		if status == "" {
			status = "active"
		}
		// Every status that keeps access does so only through the period end, so
		// one missing would store an item that silently grants nothing.
		if entitlementkit.AddonStatusGrantsAccess(status) && periodEnd == nil {
			return fmt.Errorf("Stripe %s add-on item %s has no current period end", status, item.ID)
		}
		if err := h.engine.UpsertSubscriptionItem(r.Context(), entitlementkit.SubscriptionItem{
			ProfileID: profileID, OfferID: offerID, Quantity: qty,
			StripeSubscriptionItemID: item.ID, StripeSubscriptionID: sub.ID,
			Status: status, CurrentPeriodEnd: periodEnd,
		}); err != nil {
			return fmt.Errorf("sync addon %q for profile %s: %w", offerID, profileID, err)
		}
		keep = append(keep, offerID)
	}
	// Guard against Stripe's default 10-item page truncation: when HasMore is true
	// we cannot prove omitted items were removed, so skip local cancellation sweep.
	if sub.Items.HasMore {
		slog.WarnContext(r.Context(), "billing: subscription has more items than one page; skipping addon cancel sweep",
			"profile", profileID, "subscription", sub.ID)
		return nil
	}
	// Cancel local rows scoped to this Stripe subscription that are no longer
	// present, without touching addons that belong to a different subscription.
	if err := h.engine.CancelSubscriptionItemsForStripeSubExcept(r.Context(), profileID, sub.ID, keep); err != nil {
		return fmt.Errorf("cancel removed addons for profile %s: %w", profileID, err)
	}
	return nil
}

func (h *Handler) offerIDForAddonItem(r *http.Request, sub *stripe.Subscription, item *stripe.SubscriptionItem) (string, error) {
	if item == nil || item.Price == nil || h.planIDFromPrice(r, item.Price.ID) != PlanFree {
		return "", nil
	}
	fromPrice, err := h.offerIDFromPrice(r, item.Price.ID)
	if err != nil {
		return "", err
	}
	if item.Metadata != nil {
		if id := strings.TrimSpace(item.Metadata["offer_id"]); id != "" {
			if fromPrice != "" && fromPrice != id {
				return "", fmt.Errorf("Stripe add-on item %s offer metadata %s conflicts with price offer %s", item.ID, id, fromPrice)
			}
			return id, nil
		}
	}
	if fromPrice != "" {
		return fromPrice, nil
	}
	if sub != nil && sub.Metadata != nil {
		if id := strings.TrimSpace(sub.Metadata["offer_id"]); id != "" {
			return id, nil
		}
	}
	return "", nil
}

func addonSubscriptionOpen(status string) bool {
	switch strings.ToLower(strings.TrimSpace(status)) {
	case "active", "trialing", "past_due", "unpaid", "incomplete", "paused":
		return true
	default:
		return false
	}
}

func boundOfferQuantity(quantity, maxQuantity int) int {
	if quantity <= 0 {
		quantity = 1
	}
	max := maxOfferCheckoutQuantity
	if maxQuantity > 0 && maxQuantity < max {
		max = maxQuantity
	}
	if quantity > max {
		return 0
	}
	return quantity
}

func checkoutSessionQuantity(sess *stripe.CheckoutSession) int {
	if sess == nil {
		return 1
	}
	if sess.Metadata != nil {
		if n, err := strconv.Atoi(strings.TrimSpace(sess.Metadata["quantity"])); err == nil && n > 0 {
			if n > maxOfferCheckoutQuantity {
				return maxOfferCheckoutQuantity
			}
			return n
		}
	}
	if sess.LineItems != nil {
		for _, li := range sess.LineItems.Data {
			if li != nil && li.Quantity > 0 {
				q := int(li.Quantity)
				if q > maxOfferCheckoutQuantity {
					return maxOfferCheckoutQuantity
				}
				return q
			}
		}
	}
	return 1
}
