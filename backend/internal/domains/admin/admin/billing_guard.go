package admin

import (
	"context"
	"errors"
	"strings"

	"github.com/jackc/pgx/v5"
)

// Guards for the admin billing writes that used to edit Stripe-owned state with
// plain SQL.
//
// Three columns on public.profiles are owned by the Stripe webhook —
// stripe_subscription_id, subscription_status and current_period_end — and the
// admin console could write all three directly. Two of those writes were
// actively dangerous:
//
//   - "Clear comp" nulled stripe_subscription_id. On a live subscriber that
//     stops nothing at Stripe, closes the billing portal (which needs the id),
//     and defeats the double-subscription guard in billing.startCheckout, which
//     reads this row rather than Stripe. The customer sees Free, subscribes
//     again, and is billed twice.
//   - PATCH could set subscription_status to 'canceled' or 'none' with the
//     subscription still live, which defeats the same guard while leaving the
//     id in place.
//
// The rule below is the narrow one: an operator may edit these columns freely
// while Stripe is not billing, and may not silently contradict Stripe while it
// is. Cancelling for real stays available through the billing tools.

// errLiveStripeSubscription is returned when an admin write would contradict a
// subscription Stripe is still billing.
var errLiveStripeSubscription = errors.New("live stripe subscription")

// stripeBillingStatuses are the statuses in which Stripe may still charge the
// card. Kept identical to the set billing.startCheckout refuses to sell against
// — the whole point of the guard is that the two agree.
var stripeBillingStatuses = map[string]bool{
	"active":   true,
	"trialing": true,
	"past_due": true,
	"unpaid":   true,
	// An incomplete subscription can still take its first payment and a paused
	// one can resume billing.
	"incomplete": true,
	"paused":     true,
}

// liveStripeSubscription reports the subscription id when Stripe may still be
// billing this profile, and "" when it is not. Read under the caller's
// transaction so it sees the same row the mutation is about to write.
func liveStripeSubscription(ctx context.Context, profiles H1ProfilePort, tx pgx.Tx, profileID string) (string, error) {
	subID, status, err := profiles.GetProfileStripeBilling(ctx, tx, profileID)
	if err != nil {
		return "", err
	}
	subID = strings.TrimSpace(subID)
	if subID == "" {
		return "", nil
	}
	if !stripeBillingStatuses[strings.TrimSpace(strings.ToLower(status))] {
		return "", nil
	}
	return subID, nil
}

// refuseWhileStripeIsBilling fails the mutation when Stripe is still charging.
func (h *Handler) refuseWhileStripeIsBilling(ctx context.Context, tx pgx.Tx, profileID string) error {
	return refuseWhileStripeIsBillingWith(ctx, h.h1.Profiles, tx, profileID)
}

func refuseWhileStripeIsBillingWith(ctx context.Context, profiles H1ProfilePort, tx pgx.Tx, profileID string) error {
	subID, err := liveStripeSubscription(ctx, profiles, tx, profileID)
	if err != nil {
		return err
	}
	if subID != "" {
		return errLiveStripeSubscription
	}
	return nil
}

// periodEndIsIgnoredFor reports whether entitlement.EffectivePlanIDAt reads
// current_period_end for this status.
//
// active and trialing renewals are owned by the Stripe webhook, so the resolver
// deliberately ignores the column for them — a date set here would be a grant
// the console says expires and the resolver never expires.
// billing_guard_test.go derives this same answer from the resolver, so the two
// cannot drift.
func periodEndIsIgnoredFor(status string) bool {
	switch strings.TrimSpace(strings.ToLower(status)) {
	case "active", "trialing":
		return true
	default:
		return false
	}
}
