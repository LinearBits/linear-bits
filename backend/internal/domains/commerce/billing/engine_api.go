package billing

import (
	"context"
	"log/slog"
	"maps"
	"net/http"
	"slices"
	"sort"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/planaccess"
)

// SetEngine wires the entitlement engine into billing HTTP handlers.
func (h *Handler) SetEngine(e entitlementEngine) {
	h.engine = e
}

func (h *Handler) SetHostedResumeDraftUsage(usage func(context.Context, *identitykit.Profile) *entitlementkit.Allowance) {
	h.hostedResumeDraftUsage = usage
}

func (h *Handler) registerEngineRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/billing/catalog", h.handleEngineCatalog)
	mux.HandleFunc("GET /api/billing/catalog/v2", h.handleEngineCatalog) // alias
	mux.HandleFunc("GET /api/billing/me", h.handleBillingMe)
	mux.HandleFunc("GET /api/billing/usage", h.handleBillingUsage)
	mux.HandleFunc("GET /api/billing/purchases", h.handleBillingPurchases)
	mux.HandleFunc("POST /api/billing/addons", h.handleAddAddon)
	mux.HandleFunc("DELETE /api/billing/addons/{offer_id}", h.handleRemoveAddon)
}

func (h *Handler) handleEngineCatalog(w http.ResponseWriter, r *http.Request) {
	if h.engine == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "entitlement engine unavailable")
		return
	}
	cat, err := h.engine.Catalog(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "catalog failed")
		return
	}
	// Pilot access is disclosed to eligible editors and account owners only.
	cat.Entitlements = slices.DeleteFunc(cat.Entitlements, func(e entitlementkit.EntitlementDef) bool {
		return e.Key == entitlementkit.MeterHostedResumeDrafts
	})
	for _, plan := range cat.Plans {
		delete(plan.Allowances, entitlementkit.MeterHostedResumeDrafts)
	}
	pricing := h.pricingContext(r)
	priceBookReady := pricing.PriceBook != PriceBookAccess || h.accessPriceBookReady(r.Context(), cat.Plans)
	if !priceBookReady {
		available := make([]entitlementkit.Plan, 0, len(cat.Plans))
		for _, plan := range cat.Plans {
			if plan.ID != PlanPro {
				available = append(available, plan)
			}
		}
		cat.Plans = available
	}
	checkoutEnabled := h.checkoutConfiguredAndEnabled(r.Context()) && h.catalogHasSellablePlanForBook(cat.Plans, pricing.PriceBook)
	cat.Plans = h.appendPriceRowsForBook(cat.Plans, pricing.PriceBook)
	offers := make([]entitlementkit.Offer, 0, len(cat.Offers))
	for _, offer := range cat.Offers {
		// Same predicate as offer checkout: a hidden offer is not for sale.
		if !offer.Visible || !offer.Active {
			continue
		}
		moved, err := offerMovedToJobs(r.Context(), h.engine, offer.ID)
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "catalog failed")
			return
		}
		if !moved {
			offers = append(offers, sanitizeOfferForPublic(offer))
		}
	}
	cat.Offers = offers
	cat.Enabled = checkoutEnabled
	cat.CheckoutEnabled = checkoutEnabled
	cat.WebhookEnabled = h.WebhookEnabled()
	cat.PricingContext = &pricing
	setBillingRegionalCatalogCache(w)
	httputil.WriteJSON(w, http.StatusOK, cat)
}

func sanitizeOfferForPublic(o entitlementkit.Offer) entitlementkit.Offer {
	o.StripeConfigured = strings.TrimSpace(o.StripePriceID) != ""
	o.StripePriceID = ""
	return o
}

// extraCycles are the non-month cycles emitted after the month rows, in the
// order they should appear.
var extraCycles = []string{IntervalWeek, IntervalYear}

// appendPriceRows expands each plan into one catalog row per purchasable cycle.
//
// A cycle is emitted only when it resolves a Stripe price through
// stripePriceIDFor — the same resolver checkout uses — so the catalog can never
// advertise a cycle that checkout would charge differently, or at all.
//
// ORDERING IS LOAD-BEARING. Month rows stay first, all of them, before any other
// cycle: frontend first-match helpers find a plan by id and must land on the
// month row. Adding a cycle ahead of month here silently changes which price the
// UI treats as the plan's base.
//
// Stripe price ids are stripped from every row on the way out. This response is
// served `public, max-age=300`, so anything left here lands in shared caches;
// clients get PlanPrice.StripeConfigured, which is all they need to decide
// whether to render a cycle.
func (h *Handler) appendPriceRows(plans []entitlementkit.Plan) []entitlementkit.Plan {
	return h.appendPriceRowsForBook(plans, PriceBookStandard)
}

func (h *Handler) appendPriceRowsForBook(plans []entitlementkit.Plan, priceBook string) []entitlementkit.Plan {
	base := make([]entitlementkit.Plan, 0, len(plans))
	for _, p := range plans {
		planPriceBook := priceBook
		if p.ID != PlanPro {
			planPriceBook = PriceBookStandard
		}
		// Paid plans are public only through an exact normalized cycle row.
		if p.ID != PlanFree {
			if !p.Visible || !p.Active {
				continue
			}
			price, ok := p.PriceForBook(IntervalMonth, planPriceBook)
			if !ok || !price.Visible || price.PriceCents <= 0 || h.stripePriceIDForBook(p, IntervalMonth, planPriceBook) == "" {
				continue
			}
			p.Interval = IntervalMonth
			p.PriceCents = price.PriceCents
			p.Currency = price.Currency
			p.TrialDays = price.TrialDays
		}
		base = append(base, sanitizePlanForPublicBook(p, planPriceBook))
	}

	var extra []entitlementkit.Plan
	for _, cycle := range extraCycles {
		for _, p := range plans {
			planPriceBook := priceBook
			if p.ID != PlanPro {
				planPriceBook = PriceBookStandard
			}
			if !p.Visible || !p.Active {
				continue
			}
			price, ok := p.PriceForBook(cycle, planPriceBook)
			if !ok {
				continue
			}
			if !price.Visible || price.PriceCents <= 0 || h.stripePriceIDForBook(p, cycle, planPriceBook) == "" {
				continue
			}
			row := p
			row.Interval = cycle
			row.PriceCents = price.PriceCents
			row.Currency = price.Currency
			row.TrialDays = price.TrialDays
			extra = append(extra, sanitizePlanForPublicBook(row, planPriceBook))
		}
	}
	return append(base, extra...)
}

// sanitizePlanForPublicBook removes server-only fields from a catalog row.
func sanitizePlanForPublicBook(p entitlementkit.Plan, priceBook string) entitlementkit.Plan {
	if len(p.Prices) > 0 {
		prices := make([]entitlementkit.PlanPrice, 0, len(p.Prices))
		for _, price := range p.Prices {
			rawBook := strings.TrimSpace(price.PriceBook)
			if rawBook == "" {
				rawBook = PriceBookStandard
			}
			book, ok := normalizePriceBook(rawBook)
			if !ok || book != priceBook {
				continue
			}
			price.StripePriceID = ""
			prices = append(prices, price)
		}
		p.Prices = prices
	}
	return p
}

func (h *Handler) displayedBillingLimits(ctx context.Context, p *identitykit.Profile, res *entitlementkit.Resolved) (map[string]int, *entitlementkit.Allowance) {
	limits := res.Limits
	if _, present := limits[entitlementkit.MeterHostedResumeDrafts]; !present {
		return limits, nil
	}
	limits = maps.Clone(limits)
	if res.EffectivePlan == PlanPro && h.hostedResumeDraftUsage != nil {
		if allowance := h.hostedResumeDraftUsage(ctx, p); allowance != nil {
			limits[entitlementkit.MeterHostedResumeDrafts] = allowance.Limit
			return limits, allowance
		}
	}
	delete(limits, entitlementkit.MeterHostedResumeDrafts)
	return limits, nil
}

func (h *Handler) handleBillingMe(w http.ResponseWriter, r *http.Request) {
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
	opts, state, err := h.authoritativeBillingOptions(r.Context(), p)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "billing state unavailable")
		return
	}
	res, err := h.engine.Resolve(r.Context(), opts)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "resolve failed")
		return
	}
	balances := map[string]int{}
	// A meter whose balance could not be read must say so. Omitting the key let
	// the client's `?? 0` read a failed ledger query as "quota exhausted", so a
	// transient database error locked people out of features they had paid for.
	// Resolve already succeeded, so flags and limits are still authoritative —
	// failing the whole response over a usage counter would be the larger
	// outage, and spend is enforced server-side regardless of what this says.
	unavailable := []string{}
	wanted := map[string]int{}
	now := time.Now().UTC()
	limits, hostedDrafts := h.displayedBillingLimits(r.Context(), p, res)
	periodKeys := make([]string, 0, len(periodAllowanceMeters))
	for key, lim := range limits {
		if key == entitlementkit.MeterHostedResumeDrafts {
			balances[key] = hostedDrafts.Remaining
			continue
		}
		if lim == entitlementkit.Unlimited {
			balances[key] = lim
			continue
		}
		// No ledger stands behind a count of owned rows: a balance read here
		// answered "5 of 5 used" with no links at all.
		if standingCountMeters[key] {
			unavailable = append(unavailable, key)
			continue
		}
		if periodAllowanceMeters[key] {
			periodKeys = append(periodKeys, key)
			continue
		}
		wanted[key] = meterInitialGrant(key, lim)
	}
	account, batched := h.readAccount(r.Context(), p, state, opts, res, periodKeys, wanted, now)
	if batched {
		wanted = nil
		maps.Copy(balances, account.balances)
	} else if len(periodKeys) > 0 {
		allowances, allowErr := h.engine.AllowancesFor(r.Context(), opts, res, periodKeys, now)
		for _, key := range periodKeys {
			a, known := allowances[key]
			balance := a.Remaining
			if a.Unlimited {
				balance = entitlementkit.Unlimited
			}
			meterErr := allowErr
			if meterErr != nil && !httputil.IsRequestCanceled(r, meterErr) {
				balance, known, meterErr = h.periodMeterBalance(r.Context(), opts, key, now)
			}
			switch {
			case meterErr != nil:
				if !httputil.IsRequestCanceled(r, meterErr) {
					slog.Error("billing: meter allowance unavailable", "profile", p.ID, "meter", key, "error", meterErr)
				}
				unavailable = append(unavailable, key)
			case known:
				balances[key] = balance
			default:
				wanted[key] = meterInitialGrant(key, limits[key])
			}
		}
	}
	if len(wanted) > 0 {
		read, balErr := h.engine.Balances(r.Context(), p.ID, wanted)
		if balErr != nil && !httputil.IsRequestCanceled(r, balErr) {
			slog.Error("billing: meter balances unavailable", "profile", p.ID, "error", balErr)
		}
		for key := range wanted {
			bal, ok := read[key]
			if balErr != nil || !ok {
				unavailable = append(unavailable, key)
				continue
			}
			balances[key] = bal
		}
	}
	sort.Strings(unavailable)
	addons := account.addons
	if !batched {
		if addons, err = h.engine.ListActiveAddons(r.Context(), p.ID); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "billing add-ons unavailable")
			return
		}
	}
	if addons == nil {
		addons = []entitlementkit.SubscriptionItem{}
	}
	portalAvailable := billingStateCanOpenPortal(state) && h.portalConfiguredForState(r.Context(), state)
	trialEligible := false
	if account.priorPlan != nil {
		trialEligible = !*account.priorPlan
	} else {
		trialEligible = h.profileTrialEligible(r.Context(), p, state, res.EffectivePlan)
	}
	cancelAtPeriodEnd, cancelAt := subscriptionEnding(state)
	refundedPeriodEnd := refundedPlanPeriodEnd(state)
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"profile_id":          p.ID,
		"plan_id":             NormalizePlanID(opts.PlanID),
		"effective_plan_id":   res.EffectivePlan,
		"subscription_status": opts.SubscriptionStatus,
		"current_period_end":  opts.CurrentPeriodEnd,
		"flags":               res.Flags,
		"limits":              limits,
		"balances":            balances,
		// Meters present in limits whose balance could not be read, or that
		// count owned rows rather than a balance. Absent from `balances`, and
		// explicitly not zero.
		"unavailable_balances": unavailable,
		"content":              res.Content,
		"addons":               addons,
		"is_admin":             p.HasStaffEntitlements(),
		// True only after a webhook atomically persists the subscription id and
		// price book. Customer-only pre-webhook rows must not enter the wrong portal.
		"portal_available": portalAvailable,
		"trial_eligible":   trialEligible,
		// The plan subscription is set to end: Stripe's flag, and the date
		// access ends (Stripe's cancel_at, else the period end). Null when the
		// plan renews, so the page never offers "Cancel plan" to someone who
		// already cancelled.
		"cancel_at_period_end": cancelAtPeriodEnd,
		"cancel_at":            cancelAt,
		// Set while the period this plan is in had its charge fully refunded:
		// the end of that refunded period, which is when Stripe renews (and
		// charges) unless the plan is cancelled. Null otherwise. The status reads
		// past_due in that state, and without this the page called a refund a
		// failed payment.
		"refunded_period_end": refundedPeriodEnd,
		// Set while a company seat gives this member Pro, whatever they also
		// pay for themselves. portal_available and the cancel fields above stay
		// about their own subscription.
		"company_access_until": liveCompanyAccess(state, now),
	})
}

func liveCompanyAccess(state *BillingState, now time.Time) *time.Time {
	if state == nil || !planaccess.SeatLive(state.CompanyAccessUntil, now) {
		return nil
	}
	return state.CompanyAccessUntil
}

// refundedPlanPeriodEnd is the end of the refunded period the plan subscription
// is in, or nil. RevokePeriodAccess stamps access_revoked_through and the
// refund writes a period end at or before it; the marker outlives that period
// (it is cleared only when another subscription is recorded), so a renewal past
// it no longer counts as refunded.
func refundedPlanPeriodEnd(state *BillingState) *time.Time {
	if state == nil || state.AccessRevokedThrough == nil || state.CurrentPeriodEnd == nil ||
		strings.TrimSpace(state.StripeSubscriptionID) == "" ||
		!planSubscriptionBilling(state.SubscriptionStatus) {
		return nil
	}
	if state.CurrentPeriodEnd.After(*state.AccessRevokedThrough) {
		return nil
	}
	through := state.AccessRevokedThrough.UTC()
	return &through
}

// subscriptionEnding reports whether the recorded plan subscription is set to
// end and when. Only a subscription Stripe is still billing can be ending; a
// gift, a cleared plan or an ended one reports false and nil.
func subscriptionEnding(state *BillingState) (bool, *time.Time) {
	if state == nil || strings.TrimSpace(state.StripeSubscriptionID) == "" ||
		!planSubscriptionBilling(state.SubscriptionStatus) {
		return false, nil
	}
	if state.CancelAt != nil {
		return state.CancelAtPeriodEnd, state.CancelAt
	}
	if state.CancelAtPeriodEnd {
		return true, state.CurrentPeriodEnd
	}
	return false, nil
}
