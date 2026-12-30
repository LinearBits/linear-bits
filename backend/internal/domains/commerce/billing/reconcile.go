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

	"github.com/LinearBits/linear-bits/internal/platform/billingkit"
)

// Subscription reconciliation.
//
// Every writer of profiles.plan_id and subscription_status was webhook-driven or
// a manual admin action, and there was nothing that would ever notice a webhook
// that did not arrive. The handler deliberately answers 502/503 and asks Stripe
// to retry — on a Stripe re-fetch failure, and whenever another delivery holds a
// live claim — which is right, but Stripe's retry schedule is finite (about
// three days). A long outage, a stuck claim or a slow deploy that outlasts it
// loses the event permanently.
//
// The expensive direction is the one nobody sees: a customer cancels in the
// portal, customer.subscription.deleted exhausts its retries, and the profile
// stays 'active' forever — full Pro for somebody who stopped paying, with
// nothing in the system that will ever find out. The dashboard has surfaced
// webhookUnprocessed and webhookLagSeconds this whole time; nothing acted on
// them.
//
// This worker closes that loop by re-asking Stripe about any subscription that
// has been quiet for longer than the retry window. It is not a substitute for
// webhooks — it runs rarely and pages a small batch — it is the backstop that
// makes a lost event self-heal instead of lasting forever.

const (
	// A live subscription emits an invoice event at least once a billing period,
	// and the shortest cycle sold is weekly. Anything silent for four days is
	// past Stripe's retry window and worth re-asking about.
	reconcileStaleAfter = 96 * time.Hour
	reconcileInterval   = 6 * time.Hour
	// Bounded per pass: reconciliation is a backstop, not a sync. A large batch
	// would turn a Stripe incident into a thundering herd against their API on
	// the exact deploy where things are already wrong.
	reconcileBatch = 100
	// An answered row is stamped this far behind the moment its read began, not
	// at the end of it. The stamp (profiles.stripe_subscription_event_at) only
	// measures staleness here: WithSubscriptionEvent orders webhooks by the
	// per-subscription marks and falls back to this profile-wide stamp only for
	// an event that names no subscription. The cushion keeps that fallback from
	// dropping an event created while the read was in flight, or on a Stripe
	// clock slightly behind ours.
	reconcileStampLag = 5 * time.Minute
	// A failed re-read backs its row off instead of moving the event stamp
	// (which would drop a delayed real webhook). One full interval first, so a
	// failure is retried no sooner than the next pass, doubling per consecutive
	// failure up to a week.
	reconcileRetryBase = reconcileInterval
	reconcileRetryMax  = 7 * 24 * time.Hour
	// A STRIPE_SECRET_KEY for the wrong account or mode answers 404 for every
	// subscription, which reads exactly like a page of lost cancellations. At
	// most this many not-found rows are cleared per pass; more than this pages
	// an operator and the rest are held for a later pass.
	reconcileMaxClearsPerPass = 10
)

// errStripeSubscriptionMissing is reconcileOne's answer when Stripe has no
// such subscription. The clear waits for the end of the pass so it can be
// capped and confirmed (clearMissingSubscriptions).
var errStripeSubscriptionMissing = errors.New("stripe no longer has this subscription")

// StaleSubscription is a profile whose Stripe state has been quiet long enough
// to be worth re-reading.
type StaleSubscription = billingkit.StaleSubscription

// staleSubscriptionStore is the reconciler's slice of the repository. Optional
// so a Store implementation that cannot list stale rows simply disables the
// worker rather than failing to compile.
type staleSubscriptionStore interface {
	ListStaleSubscriptions(ctx context.Context, quietSince time.Time, limit int) ([]StaleSubscription, error)
	WithSubscriptionReconcileLock(ctx context.Context, fn func(ctx context.Context) error) (bool, error)
	DeferSubscriptionReconcile(ctx context.Context, profileID string, base, maxDelay time.Duration) error
	ClearSubscriptionReconcileRetry(ctx context.Context, profileID string) error
}

var _ staleSubscriptionStore = (*Repository)(nil)

// RunSubscriptionReconciler re-reads subscriptions Stripe has gone quiet about.
// Returns when ctx is cancelled. Safe to call when billing is not configured —
// it stands down instead.
func (h *Handler) RunSubscriptionReconciler(ctx context.Context) {
	if h == nil || h.secret == "" {
		slog.InfoContext(ctx, "billing: subscription reconciler disabled (stripe not configured)")
		return
	}
	store, ok := h.repo.(staleSubscriptionStore)
	if !ok {
		slog.InfoContext(ctx, "billing: subscription reconciler disabled (store cannot list stale subscriptions)")
		return
	}
	ticker := time.NewTicker(reconcileInterval)
	defer ticker.Stop()
	for {
		h.reconcileOnce(ctx, store)
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

func (h *Handler) reconcileOnce(ctx context.Context, store staleSubscriptionStore) {
	// One replica at a time. Two instances re-fetching the same subscriptions
	// would double the Stripe calls to reach the same answer, and the answer is
	// applied through the same serialized path either way.
	ran, err := store.WithSubscriptionReconcileLock(ctx, func(ctx context.Context) error {
		if h.company != nil {
			h.company.reconcileStale(ctx)
		}
		stale, err := store.ListStaleSubscriptions(ctx, time.Now().Add(-reconcileStaleAfter), reconcileBatch)
		if err != nil {
			return err
		}
		if len(stale) == 0 {
			return nil
		}
		slog.InfoContext(ctx, "billing: reconciling quiet subscriptions", "count", len(stale))
		var repaired, failed int
		var missing []StaleSubscription
		for _, row := range stale {
			if ctx.Err() != nil {
				return ctx.Err()
			}
			err := h.reconcileOne(ctx, row)
			if errors.Is(err, errStripeSubscriptionMissing) {
				missing = append(missing, row)
				continue
			}
			if err != nil {
				failed++
				// A single unreadable subscription must not stop the pass: the
				// most likely cause is a subscription deleted at Stripe outside
				// our knowledge, which is exactly the case worth continuing for.
				slog.WarnContext(ctx, "billing: reconcile failed",
					"profile", row.ProfileID, "subscription", row.SubscriptionID, "error", err)
				deferStaleSubscription(ctx, store, row)
				continue
			}
			if err := store.ClearSubscriptionReconcileRetry(ctx, row.ProfileID); err != nil {
				slog.WarnContext(ctx, "billing: reconcile backoff not cleared", "profile", row.ProfileID, "error", err)
			}
			repaired++
		}
		cleared, held := h.clearMissingSubscriptions(ctx, store, missing, len(stale))
		slog.InfoContext(ctx, "billing: reconcile pass complete",
			"reconciled", repaired, "failed", failed, "cleared", cleared, "held", held)
		return nil
	})
	if err != nil {
		slog.ErrorContext(ctx, "billing: subscription reconcile pass failed", "error", err)
		return
	}
	if !ran {
		slog.DebugContext(ctx, "billing: subscription reconcile skipped (another replica holds the lock)")
	}
}

// reconcileOne re-reads one subscription from Stripe and applies it through the
// same idempotent path a webhook would.
func (h *Handler) reconcileOne(ctx context.Context, row StaleSubscription) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "/", nil)
	if err != nil {
		return err
	}
	readAt := time.Now()

	sctx, cancel := boundStripeContext(ctx)
	sub, err := h.stripe.client.V1Subscriptions.Retrieve(sctx, row.SubscriptionID, &stripe.SubscriptionRetrieveParams{})
	cancel()
	if err != nil {
		// A subscription Stripe no longer knows about is the strongest possible
		// signal that the deletion webhook was lost — or that the key reads
		// another account. reconcileOnce decides which before clearing.
		if stripeNotFound(err) {
			return errStripeSubscriptionMissing
		}
		return err
	}

	// eventAt is zero on purpose: this is not an event with a Stripe timestamp,
	// it is a read of current truth. The serializer treats a zero time as "do
	// not reorder against", so a real webhook that lands mid-reconcile still
	// wins on its own ordering rules.
	if err := h.applySubscriptionForProfile(req, row.ProfileID, sub, time.Time{}); err != nil {
		return err
	}
	h.invalidateProfileAccess(row.ProfileID)

	// A row that answered has to leave the stale window. The page is the OLDEST
	// quiet rows and nothing else writes the stamp it is ordered by, so without
	// this a still-live subscription stays at the head and is re-read every
	// pass while the rows behind it are never reached. The stamp only moves
	// forward. It does not order subscription webhooks (those use the
	// per-subscription marks in WithSubscriptionEvent), so a late event for this
	// subscription still applies on its own ordering rules. A failed read
	// returned above and is not stamped; reconcileOnce backs it off with its own
	// retry column instead.
	return h.repo.MarkSubscriptionEventApplied(ctx, row.ProfileID, readAt.Add(-reconcileStampLag))
}

// deferStaleSubscription backs a row off after a read that settled nothing.
// Never stamped on failure, so without a backoff this row would hold the head
// of every page; enough of them would starve every newer stale subscription
// behind them.
func deferStaleSubscription(ctx context.Context, store staleSubscriptionStore, row StaleSubscription) {
	if ctx.Err() != nil {
		return
	}
	if err := store.DeferSubscriptionReconcile(
		ctx, row.ProfileID, reconcileRetryBase, reconcileRetryMax,
	); err != nil {
		slog.WarnContext(ctx, "billing: reconcile backoff not recorded", "profile", row.ProfileID, "error", err)
	}
}

// clearMissingSubscriptions clears the subscriptions Stripe answered 404 for
// this pass. Clearing one is the repair for a lost deletion webhook — the case
// that otherwise leaves somebody on Pro forever after they cancelled — but a
// key for the wrong account or mode makes every read 404, and clearing on that
// alone downgraded every paying customer the pass reached. So the clears are
// capped per pass, a page that is mostly not-found alerts instead, and each
// clear is confirmed against the customer first.
func (h *Handler) clearMissingSubscriptions(
	ctx context.Context, store staleSubscriptionStore, missing []StaleSubscription, read int,
) (cleared, held int) {
	if len(missing) > reconcileMaxClearsPerPass {
		slog.ErrorContext(ctx, "billing: reconcile found more missing subscriptions than one pass may clear",
			"missing", len(missing), "read", read, "cap", reconcileMaxClearsPerPass)
		h.alert(ctx, "billing.reconcile.mass_not_found", "critical",
			"Stripe says many subscriptions no longer exist",
			fmt.Sprintf("%d of %d subscriptions re-read this pass came back not found. At most %d are cleared "+
				"per pass and the rest are held. Check that STRIPE_SECRET_KEY belongs to the live account.",
				len(missing), read, reconcileMaxClearsPerPass))
	}
	for i, row := range missing {
		if ctx.Err() != nil {
			return cleared, held + len(missing) - i
		}
		if i >= reconcileMaxClearsPerPass {
			held++
			deferStaleSubscription(ctx, store, row)
			continue
		}
		if err := h.clearMissingSubscription(ctx, row); err != nil {
			held++
			slog.WarnContext(ctx, "billing: missing subscription not cleared",
				"profile", row.ProfileID, "subscription", row.SubscriptionID, "error", err)
			deferStaleSubscription(ctx, store, row)
			continue
		}
		if err := store.ClearSubscriptionReconcileRetry(ctx, row.ProfileID); err != nil {
			slog.WarnContext(ctx, "billing: reconcile backoff not cleared", "profile", row.ProfileID, "error", err)
		}
		cleared++
	}
	return cleared, held
}

// clearMissingSubscription clears one subscription Stripe no longer has, once
// the same key has shown it can still see the profile's customer. Stripe
// answers a deleted customer with deleted=true rather than 404, so a customer
// 404 means the key is reading some other account, not that the subscription
// is gone.
func (h *Handler) clearMissingSubscription(ctx context.Context, row StaleSubscription) error {
	state, err := h.repo.GetByProfileID(ctx, row.ProfileID)
	if err != nil {
		return err
	}
	customerID := ""
	if state != nil {
		customerID = strings.TrimSpace(state.StripeCustomerID)
	}
	if customerID == "" {
		return errors.New("no stripe customer on file to confirm the subscription is gone")
	}
	sctx, cancel := boundStripeContext(ctx)
	_, err = h.stripe.client.V1Customers.Retrieve(sctx, customerID, &stripe.CustomerRetrieveParams{})
	cancel()
	if err != nil {
		if stripeNotFound(err) {
			h.alert(ctx, "billing.reconcile.customer_not_found", "critical",
				"Stripe cannot find a paying customer",
				fmt.Sprintf("Subscription %s and customer %s (profile %s) both answered not found, so the "+
					"reconciler did not clear the plan. Check that STRIPE_SECRET_KEY belongs to the live account.",
					row.SubscriptionID, customerID, row.ProfileID))
			return fmt.Errorf("stripe has no customer %s either: %w", customerID, err)
		}
		return err
	}

	slog.WarnContext(ctx, "billing: reconciling a subscription stripe no longer has",
		"profile", row.ProfileID, "subscription", row.SubscriptionID)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "/", nil)
	if err != nil {
		return err
	}
	// Same path as customer.subscription.deleted: the add-on rows scoped to
	// this subscription are cancelled with it and the transition is recorded.
	// A bare repo.ClearSubscription left an add-on with a null period end
	// granting forever after its plan subscription was gone.
	gone := &stripe.Subscription{
		ID:       row.SubscriptionID,
		Metadata: map[string]string{"profile_id": row.ProfileID},
	}
	if err := h.clearSubscription(req, gone); err != nil {
		return err
	}
	h.invalidateProfileAccess(row.ProfileID)
	return nil
}
