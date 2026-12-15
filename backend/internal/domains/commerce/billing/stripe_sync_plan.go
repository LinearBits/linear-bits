package billing

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/stripe/stripe-go/v82"
)

func (h *Handler) resolveSubscriptionPlanAndPriceBook(r *http.Request, sub *stripe.Subscription) (string, string, bool) {
	planID, priceBook, _, matched := h.resolveSubscriptionPlanPriceBookAndInterval(r, sub)
	return planID, priceBook, matched
}

// resolveSubscriptionPlanPriceBookAndInterval also reports the billing cycle.
//
// The interval comes off the Stripe price's own recurring configuration rather
// than the catalog, because that is what Stripe is actually charging on: a
// portal upgrade from monthly to annual changes the subscription item and
// nothing else. Reporting used to have no idea which cycle anyone was on and
// valued every subscriber at the standard monthly price.
//
// Returns "" for the interval when Stripe does not say — a one-off or a price
// with no recurring block. "" is stored as null and counted separately, never
// silently treated as monthly.
func (h *Handler) resolveSubscriptionPlanPriceBookAndInterval(
	r *http.Request, sub *stripe.Subscription,
) (planID string, priceBook string, interval string, matched bool) {
	priceBook = PriceBookStandard
	// The cycle is read off the subscription independently of how the plan is
	// resolved. Stripe's recurring configuration is authoritative whether or not
	// the price id is one the catalog recognises — a subscription on a retired
	// or hand-made price still bills annually, and reporting it as monthly would
	// overstate it by 2.6x.
	interval = subscriptionInterval(sub)
	if sub.Items != nil {
		for _, item := range sub.Items.Data {
			if item == nil || item.Price == nil {
				continue
			}
			if resolved := h.planIDFromPrice(r, item.Price.ID); resolved != PlanFree {
				if mappedBook, ok := h.priceBookFromPrice(r, item.Price.ID); ok {
					priceBook = mappedBook
				}
				return resolved, priceBook, interval, true
			}
		}
	}
	if sub.Metadata != nil {
		if resolved := NormalizePlanID(sub.Metadata["plan_id"]); resolved != PlanFree {
			if metadataBook, ok := normalizePriceBook(sub.Metadata["price_book"]); ok {
				priceBook = metadataBook
			}
			return resolved, priceBook, interval, true
		}
	}
	return PlanFree, priceBook, interval, false
}

// subscriptionInterval returns the billing cycle Stripe is charging on, or ""
// when the subscription carries no price the catalog sells a cycle for.
func subscriptionInterval(sub *stripe.Subscription) string {
	if sub == nil || sub.Items == nil {
		return ""
	}
	for _, item := range sub.Items.Data {
		if item == nil {
			continue
		}
		if interval := normalizeBillingInterval(item.Price); interval != "" {
			return interval
		}
	}
	return ""
}

// normalizeBillingInterval reads the cycle off a Stripe price, accepting only
// the three the catalog sells. An interval_count above 1 (a "every 3 months"
// price) is deliberately rejected: it is not one of the cycles plan_prices
// carries, so pricing it as the base interval would overstate the revenue by
// that multiple.
func normalizeBillingInterval(price *stripe.Price) string {
	if price == nil || price.Recurring == nil || price.Recurring.IntervalCount != 1 {
		return ""
	}
	switch strings.TrimSpace(strings.ToLower(string(price.Recurring.Interval))) {
	case "week":
		return "week"
	case "month":
		return "month"
	case "year":
		return "year"
	default:
		return ""
	}
}

func (h *Handler) clearSubscriptionForEvent(
	r *http.Request,
	sub *stripe.Subscription,
	eventAt time.Time,
) error {
	profileID, err := h.subscriptionProfileID(r, sub)
	if err != nil {
		return err
	}
	if profileID == "" {
		return h.clearSubscription(r, sub)
	}
	serializer, ok := h.repo.(subscriptionEventSerializer)
	if !ok || eventAt.IsZero() {
		if err := h.clearSubscription(r, sub); err != nil {
			return err
		}
		h.invalidateProfileAccess(profileID)
		return nil
	}
	// Pre-fetch the authoritative Stripe subscription BEFORE opening the
	// serialized Postgres transaction so network I/O never holds profiles row
	// locks or pool connections.
	fresh := sub
	if h.secret != "" && strings.TrimSpace(sub.ID) != "" {
		sctx, cancel := boundStripeContext(r.Context())
		getParams := &stripe.SubscriptionParams{}
		getParams.Context = sctx
		fetched, fetchErr := h.stripe.subscriptions.Get(sub.ID, getParams)
		cancel()
		if fetchErr == nil && fetched != nil {
			fresh = fetched
		} else if fetchErr != nil && !subscriptionHasClearHints(sub) {
			return &stripeFetchError{msg: "stripe subscription fetch failed", err: fetchErr}
		}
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
		return locked.clearSubscription(r, fresh)
	})
	if err != nil {
		return err
	}
	if !applied {
		slog.Info("billing: ignoring stale deleted-subscription webhook",
			"profile", profileID, "subscription", sub.ID, "event_at", eventAt)
	} else {
		h.invalidateProfileAccess(profileID)
	}
	return nil
}

// subscriptionPeriodEnd prefers the plan-price item's current_period_end so an
// add-on line item with a different cadence cannot steal the cycle key used for
// meter grants.
func (h *Handler) subscriptionPeriodEnd(r *http.Request, sub *stripe.Subscription) *time.Time {
	if sub == nil || sub.Items == nil {
		return nil
	}
	var fallback *time.Time
	for _, item := range sub.Items.Data {
		if item == nil || item.CurrentPeriodEnd <= 0 {
			continue
		}
		t := time.Unix(item.CurrentPeriodEnd, 0).UTC()
		if item.Price != nil && h.planIDFromPrice(r, item.Price.ID) != PlanFree {
			return &t
		}
		if fallback == nil {
			fallback = &t
		}
	}
	return fallback
}

// subscriptionPeriodStart is when the current period began, read from the
// plan-price item the way subscriptionPeriodEnd reads its end.
func (h *Handler) subscriptionPeriodStart(r *http.Request, sub *stripe.Subscription) *time.Time {
	if sub == nil || sub.Items == nil {
		return nil
	}
	var fallback *time.Time
	for _, item := range sub.Items.Data {
		if item == nil || item.CurrentPeriodStart <= 0 {
			continue
		}
		t := time.Unix(item.CurrentPeriodStart, 0).UTC()
		if item.Price != nil && h.planIDFromPrice(r, item.Price.ID) != PlanFree {
			return &t
		}
		if fallback == nil {
			fallback = &t
		}
	}
	return fallback
}

func (h *Handler) grantBillingCycleMeters(r *http.Request, profileID, planID, status string, periodEnd *time.Time) error {
	if h.engine == nil || periodEnd == nil {
		return nil
	}
	opts := entitlementkit.ResolveOptions{ProfileID: profileID, PlanID: planID, SubscriptionStatus: status, CurrentPeriodEnd: periodEnd}
	res, err := h.engine.Resolve(r.Context(), opts)
	if err != nil {
		return fmt.Errorf("resolve entitlements for profile %s: %w", profileID, err)
	}
	if res == nil {
		return nil
	}
	for key, lim := range res.Limits {
		if lim == entitlementkit.Unlimited || lim <= 0 {
			continue
		}
		def, ok := h.engine.Registry.Entitlement(r.Context(), key)
		if !ok || def.ResetPeriod != "billing_cycle" {
			continue
		}
		if err := grantBillingCycleMeter(r.Context(), h.engine, profileID, key, lim, *periodEnd); err != nil {
			return fmt.Errorf("grant billing cycle meter %q for profile %s: %w", key, profileID, err)
		}
	}
	return nil
}

// billingCycleGrantRef keys a cycle's meter grant by its period end AND limit.
// With the limit in the ref, a mid-cycle upgrade claims a fresh ref and is
// topped up to the new allowance once, repeated syncs at one limit stay
// idempotent, and a downgrade never claws back (grants only top up).
func billingCycleGrantRef(periodEnd time.Time, limit int) string {
	return fmt.Sprintf("cycle:%d:%d", periodEnd.Unix(), limit)
}

func grantBillingCycleMeter(ctx context.Context, engine *entitlement.Engine, profileID, meterKey string, limit int, periodEnd time.Time) error {
	legacyRef := fmt.Sprintf("cycle:%d", periodEnd.Unix())
	claimed, err := engine.PeriodGrantRefs(ctx, profileID, meterKey, legacyRef)
	if err != nil {
		return err
	}
	for _, ref := range claimed {
		// Cycles granted before the limit joined the ref were claimed under
		// "cycle:<end>" at an unknown limit. Honour that claim for the rest of
		// its cycle so the format change itself hands nobody a second
		// allowance; it stops matching once every such cycle has ended.
		if ref == legacyRef {
			return nil
		}
		// Only a raise tops up. A downgrade after spending a larger allowance
		// must not mint the smaller one on top of it.
		if prior, err := strconv.Atoi(strings.TrimPrefix(ref, legacyRef+":")); err == nil && prior >= limit {
			return nil
		}
	}
	_, err = engine.GrantPeriod(ctx, profileID, meterKey, limit, billingCycleGrantRef(periodEnd, limit))
	return err
}

func (h *Handler) reverseBillingCycleMeters(ctx context.Context, profileID string, periodEnd time.Time, reason string) error {
	if h.engine == nil || h.engine.Registry == nil || periodEnd.IsZero() {
		return nil
	}
	cat, err := h.engine.Registry.Catalog(ctx)
	if err != nil || cat == nil {
		return err
	}
	refPrefix := fmt.Sprintf("cycle:%d", periodEnd.Unix())
	for _, def := range cat.Entitlements {
		if def.Kind != "meter" || def.ResetPeriod != "billing_cycle" {
			continue
		}
		claimed, err := h.engine.PeriodGrantRefs(ctx, profileID, def.Key, refPrefix)
		if err != nil {
			return err
		}
		for _, ref := range claimed {
			if err := h.engine.ReverseMeterGrant(ctx, profileID, def.Key, ref, reason); err != nil {
				return fmt.Errorf("reverse billing cycle meter %q ref %s: %w", def.Key, ref, err)
			}
		}
	}
	return nil
}

func (h *Handler) clearSubscription(r *http.Request, sub *stripe.Subscription) error {
	profileID := ""
	if sub.Metadata != nil {
		profileID = strings.TrimSpace(sub.Metadata["profile_id"])
	}
	if profileID == "" && sub.Customer != nil {
		state, err := h.repo.GetByStripeCustomerID(r.Context(), sub.Customer.ID)
		if err != nil {
			return err
		}
		if state != nil {
			profileID = state.ProfileID
		}
	}
	if profileID == "" {
		// Orphaned Stripe customers never resolve; ACK so Stripe stops retrying forever.
		customerID := ""
		if sub.Customer != nil {
			customerID = sub.Customer.ID
		}
		slog.Warn("billing: clear subscription skipped — unresolved profile",
			"subscription", sub.ID, "customer", customerID)
		return nil
	}
	// Deleting an add-on or credits subscription must not clear the plan the
	// profile still pays for. Only the recorded plan subscription can clear it.
	state, err := h.repo.GetByProfileID(r.Context(), profileID)
	if err != nil {
		return err
	}
	if state != nil {
		recorded := strings.TrimSpace(state.StripeSubscriptionID)
		// An empty `recorded` counts as different too (as in
		// applySubscriptionSnapshot and markInvoicePastDue): a gifted/comp Pro
		// has no plan subscription, so cancelling an add-on bought on top of it
		// used to clear the plan to Free and cancel every other add-on.
		if recorded == "" || recorded != sub.ID {
			slog.Info("billing: clear subscription skipped — different subscription",
				"profile", profileID, "subscription", sub.ID, "plan_subscription", recorded)
			// Cancel addons scoped to the deleted non-plan subscription only.
			if h.engine != nil {
				return h.engine.CancelSubscriptionItemsForStripeSubExcept(r.Context(), profileID, sub.ID, nil)
			}
			return nil
		}
	}
	// Only the add-ons that rode on the deleted plan subscription end with it. An
	// add-on bought through its own Checkout is a separate subscription Stripe
	// keeps billing; cancelling every row here took that access away while the
	// customer went on paying for it.
	if h.engine != nil {
		if err := h.engine.CancelSubscriptionItemsForStripeSubExcept(r.Context(), profileID, sub.ID, nil); err != nil {
			return fmt.Errorf("clear addons for profile %s: %w", profileID, err)
		}
	}
	// The one transition that is otherwise unrecoverable: ClearSubscription
	// nulls the plan and status, so after this write there is no evidence the
	// profile was ever a subscriber. Without this row, churn is invisible —
	// someone who cancelled and someone who never signed up both read 'none'.
	h.recordSubscriptionTransition(r, profileID, PlanFree, "canceled", sub.ID)
	if state == nil {
		return h.repo.ClearSubscription(r.Context(), profileID)
	}
	// Cleared only while sub is still the recorded plan subscription, so of two
	// writers ending it (support's cancel, Stripe's deletion webhook) exactly one
	// is told it did, and only that one confirms the cancellation by mail.
	cleared := true
	if clearer, ok := h.repo.(planSubscriptionClearer); ok {
		cleared, err = clearer.ClearPlanSubscription(r.Context(), profileID, sub.ID)
		if err != nil {
			return err
		}
	} else if err := h.repo.ClearSubscription(r.Context(), profileID); err != nil {
		return err
	}
	if cleared {
		notePlanCleared(r.Context(), sub)
	}
	return nil
}

// planClearReport collects the plan subscription a request's own write ended.
// A caller that mails the "subscription ended" confirmation installs one
// (withPlanClearReport) and mails only when its own clear took effect: whether
// the plan was on file when it looked is not enough, because a concurrent
// writer may clear it in between and mail as well.
type planClearReport struct {
	mu      sync.Mutex
	cleared *stripe.Subscription
}

type planClearReportKey struct{}

// withPlanClearReport returns r carrying a fresh report.
func withPlanClearReport(r *http.Request) (*http.Request, *planClearReport) {
	report := &planClearReport{}
	return r.WithContext(context.WithValue(r.Context(), planClearReportKey{}, report)), report
}

// notePlanCleared records sub on the request's report, when it has one.
func notePlanCleared(ctx context.Context, sub *stripe.Subscription) {
	report, ok := ctx.Value(planClearReportKey{}).(*planClearReport)
	if !ok || report == nil || sub == nil {
		return
	}
	report.mu.Lock()
	report.cleared = sub
	report.mu.Unlock()
}

// clearedSubscription is the plan subscription this request cleared, or nil.
func (p *planClearReport) clearedSubscription() *stripe.Subscription {
	if p == nil {
		return nil
	}
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.cleared
}
