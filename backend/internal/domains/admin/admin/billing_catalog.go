package admin

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// writeBillingCatalogUnavailable answers a catalog write that cannot run. A bare
// return used to fall out of the handler, and net/http then sent a 200 with an
// empty body, so a write that never happened read to any caller as one that did.
func writeBillingCatalogUnavailable(w http.ResponseWriter) {
	httputil.WriteErr(w, http.StatusServiceUnavailable, "billing catalog unavailable")
}

func (h *Handler) handleAdminBillingCatalog(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanViewBillingCatalog); !ok {
		return
	}
	if h.engine == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "entitlement engine unavailable")
		return
	}
	// CatalogAllWithRulesAndPaywalls, not Catalog: an operator who deactivates a
	// row must still see it to turn it back on, and grant rules + paywalls come
	// from the same uncached read.
	cat, rules, paywalls, err := h.engine.CatalogAllWithRulesAndPaywalls(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "catalog failed")
		return
	}
	prices, err := h.loadAdminPlanPrices(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "plan prices failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, billingCatalogResponse{
		Services:     cat.Services,
		Entitlements: cat.Entitlements,
		Plans:        cat.Plans,
		Offers:       cat.Offers,
		// Separate from cat.Plans deliberately: entitlement.PlanPrice strips
		// stripe_price_id (the public catalog is served from shared caches), and
		// the id is the one field a cutover actually turns on.
		PlanPrices: prices,
		GrantRules: rules,
		Paywalls:   paywalls,
	})
}

func (h *Handler) handleAdminUpsertPlanPrice(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBillingCatalog)
	if !ok {
		return
	}
	if h.engine == nil {
		writeBillingCatalogUnavailable(w)
		return
	}
	planID := strings.TrimSpace(r.PathValue("id"))
	priceBook, validPriceBook := adminPriceBook(r, planID)
	if !validPriceBook {
		httputil.WriteErr(w, http.StatusBadRequest, "price_book must be standard, or access for the Pro plan")
		return
	}
	interval := strings.ToLower(strings.TrimSpace(r.PathValue("interval")))
	if !billingIntervals[interval] {
		httputil.WriteErr(w, http.StatusBadRequest, "interval must be week, month, or year")
		return
	}
	var body adminPlanPrice
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if body.PriceCents < 0 || body.TrialDays < 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "price_cents and trial_days must not be negative")
		return
	}
	if priceBook == "access" {
		expectedSort := map[string]int{"week": 100, "month": 101, "year": 102}[interval]
		if body.SortOrder != expectedSort {
			httputil.WriteErr(w, http.StatusBadRequest, "Access sort_order is fixed at 100/101/102 for rolling compatibility")
			return
		}
	} else if planID == "pro" && body.SortOrder >= 100 {
		httputil.WriteErr(w, http.StatusBadRequest, "Standard Pro sort_order must remain below 100 for rolling compatibility")
		return
	}
	stripeID := strings.TrimSpace(body.StripePriceID)
	// A row with no Stripe price cannot be checked out. Refuse to activate it
	// until the cycle has its own price id.
	if body.Active && !validStripePriceID(stripeID) {
		httputil.WriteErr(w, http.StatusBadRequest, "an active cycle requires a valid Stripe price id")
		return
	}
	err := h.upsertPlanPriceTx(r.Context(), actor, r, planID, priceBook, interval, stripeID, body)
	if err != nil {
		if errors.Is(err, errActiveAccessBookMutation) {
			httputil.WriteErr(w, http.StatusConflict, err.Error())
			return
		}
		if errors.Is(err, errAccessPriceBookIncomplete) || errors.Is(err, errAccessStripeNotReady) ||
			errors.Is(err, errStandardStripeNotReady) || errors.Is(err, errStripePriceCatalogCollision) {
			httputil.WriteErr(w, http.StatusBadRequest, err.Error())
			return
		}
		if isBillingCatalogConstraintErr(err) {
			httputil.WriteErr(w, http.StatusBadRequest, "unknown plan or invalid billing cycle parameters")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "upsert failed")
		return
	}
	h.engine.InvalidateCatalog()
	httputil.WriteJSON(w, http.StatusOK, planPriceMutationResponse{OK: true, ID: planID, PriceBook: priceBook, Interval: interval})
}

// handleAdminDeletePlanPrice stops selling a cycle. Deleting the row is the
// documented way to say "not sold" — absence is what every resolver checks, and
// leaving an inactive row behind would keep it in the console list forever.
func (h *Handler) handleAdminDeletePlanPrice(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBillingCatalog)
	if !ok {
		return
	}
	if h.engine == nil {
		writeBillingCatalogUnavailable(w)
		return
	}
	planID := strings.TrimSpace(r.PathValue("id"))
	priceBook, validPriceBook := adminPriceBook(r, planID)
	if !validPriceBook {
		httputil.WriteErr(w, http.StatusBadRequest, "price_book must be standard, or access for the Pro plan")
		return
	}
	interval := strings.ToLower(strings.TrimSpace(r.PathValue("interval")))
	if !billingIntervals[interval] {
		httputil.WriteErr(w, http.StatusBadRequest, "interval must be week, month, or year")
		return
	}
	err := h.deletePlanPriceTx(r.Context(), actor, r, planID, priceBook, interval)
	if err != nil {
		if errors.Is(err, errActiveAccessBookMutation) {
			httputil.WriteErr(w, http.StatusConflict, err.Error())
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "delete failed")
		return
	}
	h.engine.InvalidateCatalog()
	httputil.WriteJSON(w, http.StatusOK, planPriceMutationResponse{OK: true, ID: planID, PriceBook: priceBook, Interval: interval})
}

func (h *Handler) handleAdminUpsertPlan(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBillingCatalog)
	if !ok {
		return
	}
	if h.engine == nil {
		writeBillingCatalogUnavailable(w)
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	// Pointers so an omitted field means "leave it alone": a client that sends
	// only {"name": "Pro"} must not hide and deactivate the plan.
	var body struct {
		Name        *string `json:"name"`
		Currency    *string `json:"currency"`
		Interval    *string `json:"interval"`
		Description *string `json:"description"`
		Highlight   *bool   `json:"highlight"`
		SortOrder   *int    `json:"sort_order"`
		Visible     *bool   `json:"visible"`
		Active      *bool   `json:"active"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	err := h.upsertPlanTx(r.Context(), actor, r, id, adminPlanPatch{
		Name: body.Name, Currency: body.Currency, Interval: body.Interval,
		Description: body.Description, Highlight: body.Highlight,
		SortOrder: body.SortOrder, Visible: body.Visible, Active: body.Active,
	})
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "upsert failed")
		return
	}
	h.engine.InvalidateCatalog()
	httputil.WriteJSON(w, http.StatusOK, okIDResponse{OK: true, ID: id})
}
