package admin

import (
	"errors"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/shared/httproute"
)

func (h *Handler) registerBillingCatalogRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/billing/catalog", h.handleAdminBillingCatalog)
	mux.HandleFunc("PUT /api/admin/billing/plans/{id}", h.handleAdminUpsertPlan)
	mux.HandleFunc("PUT /api/admin/billing/plans/{id}/prices/{interval}", h.handleAdminUpsertPlanPrice)
	mux.HandleFunc("DELETE /api/admin/billing/plans/{id}/prices/{interval}", h.handleAdminDeletePlanPrice)
	mux.HandleFunc("PUT /api/admin/billing/plans/{id}/prices/{price_book}/{interval}", h.handleAdminUpsertPlanPrice)
	mux.HandleFunc("DELETE /api/admin/billing/plans/{id}/prices/{price_book}/{interval}", h.handleAdminDeletePlanPrice)
	mux.HandleFunc("PUT /api/admin/billing/offers/{id}", h.handleAdminUpsertOffer)
	mux.HandleFunc("PUT /api/admin/billing/entitlements/{key}", h.handleAdminUpsertEntitlement)
	mux.HandleFunc("POST /api/admin/billing/grant-rules", h.handleAdminCreateGrantRule)
	mux.HandleFunc("DELETE /api/admin/billing/grant-rules/{id}", h.handleAdminDeleteGrantRule)
	mux.HandleFunc("PUT /api/admin/billing/paywalls", h.handleAdminUpsertPaywall)
	mux.HandleFunc("DELETE /api/admin/billing/paywalls/{id}", h.handleAdminDeletePaywall)
	mux.HandleFunc("POST /api/admin/billing/grants", h.handleAdminCreateGrant)
	mux.HandleFunc("GET /api/admin/billing/grants", h.handleAdminListGrants)
	mux.HandleFunc("POST /api/admin/billing/grants/{id}/revoke", h.handleAdminRevokeGrant)
	mux.HandleFunc("POST /api/admin/billing/services", h.handleAdminUpsertService)
}

// adminPlanPrice is a billing.plan_prices row as the console edits it — the
// public shape plus the Stripe price id.
type adminPlanPrice struct {
	PlanID        string `json:"plan_id"`
	PriceBook     string `json:"price_book"`
	Interval      string `json:"interval"`
	PriceCents    int    `json:"price_cents"`
	Currency      string `json:"currency"`
	StripePriceID string `json:"stripe_price_id"`
	TrialDays     int    `json:"trial_days"`
	SortOrder     int    `json:"sort_order"`
	Visible       bool   `json:"visible"`
	Active        bool   `json:"active"`
}

// billingIntervals are the cycles billing.plan_prices accepts. Kept in step with
// the table's check constraint and billing.normalizeInterval; a value outside it
// is rejected here rather than surfacing as a constraint violation 500.
var billingIntervals = map[string]bool{"week": true, "month": true, "year": true}

var errAccessPriceBookIncomplete = errors.New("access activation requires distinct configured USD prices at $2/week, $6/month, and $30/year")
var errAccessStripeNotReady = errors.New("Regional Access Stripe prices and portal configurations are not ready")
var errStandardStripeNotReady = errors.New("Standard Pro Stripe prices and portal configuration are not ready")
var errStripePriceCatalogCollision = errors.New("Stripe Price ID is already assigned to another billing catalog item")
var errActiveAccessBookMutation = errors.New("active Regional Access prices must remain available; disable new sales with REGIONAL_ACCESS_PRICING_ENABLED=false")

const proPlanPriceMutationLockKey int64 = 0x4c4250524f505249

type accessBookMutation uint8

const (
	accessBookPreserve accessBookMutation = iota
	accessBookDeactivate
	accessBookDelete
)

func adminPriceBook(r *http.Request, planID string) (string, bool) {
	priceBook := strings.ToLower(strings.TrimSpace(r.PathValue("price_book")))
	if priceBook == "" {
		priceBook = "standard"
	}
	if priceBook != "standard" && priceBook != "access" {
		return "", false
	}
	if priceBook == "access" && planID != "pro" {
		return "", false
	}
	return priceBook, true
}

func validStripePriceID(id string) bool {
	id = strings.TrimSpace(id)
	if !strings.HasPrefix(id, "price_") || len(id) <= len("price_") || len(id) > 255 {
		return false
	}
	for _, ch := range id[len("price_"):] {
		if (ch < 'a' || ch > 'z') && (ch < 'A' || ch > 'Z') && (ch < '0' || ch > '9') && ch != '_' {
			return false
		}
	}
	return true
}
