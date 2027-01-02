package admin

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

var offerKinds = map[string]bool{"addon_recurring": true, "pack_one_time": true, "product_one_time": true}

// offerUpsertError is the storefront-facing shape check: a negative price or an
// unparseable Stripe id would otherwise be stored and only fail at checkout.
func offerUpsertError(o entitlementkit.Offer) string {
	switch {
	case !offerKinds[o.Kind]:
		return "kind must be addon_recurring, pack_one_time, or product_one_time"
	case o.PriceCents < 0 || (o.Active && o.PriceCents == 0):
		return "price_cents must be positive for an active offer and never negative"
	case o.MaxQuantity < 1:
		return "max_quantity must be at least 1"
	case strings.TrimSpace(o.StripePriceID) != "" && !validStripePriceID(o.StripePriceID):
		return "stripe_price_id must be a Stripe price id (price_...)"
	}
	return ""
}

func (h *Handler) handleAdminUpsertOffer(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBillingCatalog)
	if !ok {
		return
	}
	if h.engine == nil {
		writeBillingCatalogUnavailable(w)
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	var body entitlementkit.Offer
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	body.ID = id
	if body.Active && strings.TrimSpace(body.StripePriceID) == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "an active offer requires a Stripe price id")
		return
	}
	if msg := offerUpsertError(body); msg != "" {
		httputil.WriteErr(w, http.StatusBadRequest, msg)
		return
	}
	err := h.upsertOfferTx(r.Context(), actor, r, id, body)
	if err != nil {
		if errors.Is(err, errStripePriceCatalogCollision) {
			httputil.WriteErr(w, http.StatusBadRequest, err.Error())
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "upsert failed")
		return
	}
	h.engine.InvalidateCatalog()
	httputil.WriteJSON(w, http.StatusOK, okIDResponse{OK: true, ID: id})
}

func (h *Handler) handleAdminUpsertEntitlement(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBillingCatalog)
	if !ok {
		return
	}
	if h.engine == nil {
		writeBillingCatalogUnavailable(w)
		return
	}
	key := strings.TrimSpace(r.PathValue("key"))
	// The cap is read as a pointer so an absent field means "leave it alone".
	// A client that predates the column would otherwise send nothing and have
	// its zero value silently uncap a rollover meter.
	var body struct {
		entitlementkit.EntitlementDef
		RolloverCapPeriods *int `json:"rollover_cap_periods"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	body.Key = key
	if body.Kind != "flag" && body.Kind != "meter" {
		httputil.WriteErr(w, http.StatusBadRequest, "kind must be flag or meter")
		return
	}
	if body.ResetPeriod != "" {
		switch body.ResetPeriod {
		case "billing_cycle", "day", "week", "month", "never":
		default:
			httputil.WriteErr(w, http.StatusBadRequest, "reset_period must be billing_cycle, day, week, month, or never")
			return
		}
	}
	if body.RolloverCapPeriods != nil && *body.RolloverCapPeriods < 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "rollover_cap_periods must not be negative")
		return
	}
	err := h.upsertEntitlementTx(r.Context(), actor, r, key, body.EntitlementDef, body.RolloverCapPeriods)
	if err != nil {
		if isBillingCatalogConstraintErr(err) {
			httputil.WriteErr(w, http.StatusBadRequest, "unknown service or invalid entitlement parameters")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "upsert failed")
		return
	}
	h.engine.InvalidateCatalog()
	httputil.WriteJSON(w, http.StatusOK, okKeyResponse{OK: true, Key: key})
}

func (h *Handler) handleAdminCreateGrantRule(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBillingCatalog)
	if !ok {
		return
	}
	if h.engine == nil {
		writeBillingCatalogUnavailable(w)
		return
	}
	var body entitlementkit.GrantRule
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if body.SourceKind != "plan" && body.SourceKind != "offer" {
		httputil.WriteErr(w, http.StatusBadRequest, "source_kind must be plan or offer")
		return
	}
	var amount any
	if body.Amount != nil {
		amount = *body.Amount
	}
	id, err := h.createGrantRuleTx(r.Context(), actor, r, body, amount)
	if writeFreeFloorError(w, err) {
		return
	}
	if err != nil {
		if isBillingCatalogConstraintErr(err) {
			httputil.WriteErr(w, http.StatusBadRequest, "unknown entitlement_key or invalid grant rule parameters")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "insert failed")
		return
	}
	h.engine.InvalidateCatalog()
	httputil.WriteJSON(w, http.StatusOK, okInt64IDResponse{OK: true, ID: id})
}

func writeFreeFloorError(w http.ResponseWriter, err error) bool {
	var limitErr *usageLimitInputError
	var featureErr *planFeatureInputError
	switch {
	case errors.As(err, &limitErr):
		httputil.WriteErr(w, http.StatusBadRequest, limitErr.msg)
	case errors.As(err, &featureErr):
		httputil.WriteErr(w, http.StatusBadRequest, featureErr.msg)
	default:
		return false
	}
	return true
}

func (h *Handler) handleAdminDeleteGrantRule(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBillingCatalog)
	if !ok {
		return
	}
	if h.engine == nil {
		writeBillingCatalogUnavailable(w)
		return
	}
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	err = h.deleteGrantRuleTx(r.Context(), actor, r, id)
	if writeFreeFloorError(w, err) {
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "delete failed")
		return
	}
	h.engine.InvalidateCatalog()
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) handleAdminUpsertPaywall(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBillingCatalog)
	if !ok {
		return
	}
	if h.engine == nil {
		writeBillingCatalogUnavailable(w)
		return
	}
	var body entitlementkit.Paywall
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	switch body.RefType {
	case "course", "topic", "item", "problem":
	default:
		httputil.WriteErr(w, http.StatusBadRequest, "ref_type must be course, topic, item, or problem")
		return
	}
	id, err := h.upsertPaywallTx(r.Context(), actor, r, body)
	if err != nil {
		if isBillingCatalogConstraintErr(err) {
			httputil.WriteErr(w, http.StatusBadRequest, "unknown entitlement or offer reference")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "upsert failed")
		return
	}
	h.engine.InvalidateCatalog()
	httputil.WriteJSON(w, http.StatusOK, okInt64IDResponse{OK: true, ID: id})
}

func (h *Handler) handleAdminDeletePaywall(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBillingCatalog)
	if !ok {
		return
	}
	if h.engine == nil {
		writeBillingCatalogUnavailable(w)
		return
	}
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	err = h.deletePaywallTx(r.Context(), actor, r, id)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "delete failed")
		return
	}
	h.engine.InvalidateCatalog()
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) handleAdminUpsertService(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBillingCatalog)
	if !ok {
		return
	}
	if h.engine == nil {
		writeBillingCatalogUnavailable(w)
		return
	}
	var body entitlementkit.Service
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if strings.TrimSpace(body.ID) == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "id required")
		return
	}
	err := h.upsertServiceTx(r.Context(), actor, r, body)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "upsert failed")
		return
	}
	h.engine.InvalidateCatalog()
	httputil.WriteJSON(w, http.StatusOK, okIDResponse{OK: true, ID: body.ID})
}
