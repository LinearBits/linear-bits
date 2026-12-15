package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	billing "github.com/LinearBits/linear-bits/internal/platform/billingkit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

func (h *Handler) commitBillingCatalogMutation(
	ctx context.Context,
	actor *identitykit.Profile,
	req *http.Request,
	mutate func(pgx.Tx) (auditEntry, error),
) error {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	entry, err := mutate(tx)
	if err != nil {
		return err
	}
	if err := insertAudit(ctx, tx, actor, req, entry); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	// Every catalog write can move what a learner is served (paywalls, grant
	// rules, plan features), and the content catalog response is memoized
	// with paywalls already applied. The registry goes first so a rebuild
	// started between the two cannot cache the old rules for its whole TTL.
	if h.engine != nil && h.engine.Registry != nil {
		h.engine.Registry.Invalidate()
	}
	if h.catalogCache != nil {
		h.catalogCache.InvalidateCatalogCache()
	}
	return nil
}

func optionalJSONRow(row pgx.Row) (json.RawMessage, error) {
	var raw []byte
	if err := row.Scan(&raw); err != nil {
		if database.IsNoRows(err) {
			return nil, nil
		}
		return nil, err
	}
	return json.RawMessage(raw), nil
}

func loadProPriceCandidates(ctx context.Context, tx pgx.Tx, priceBook string, includeInactive bool) ([]billing.RegionalPriceCandidate, error) {
	rows, err := tx.Query(ctx, `
select interval, price_cents, stripe_price_id
from billing.plan_prices
where plan_id='pro' and price_book=$1 and interval in ('week','month','year') and ($2 or active)
order by sort_order`, priceBook, includeInactive)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	candidates := make([]billing.RegionalPriceCandidate, 0, 3)
	for rows.Next() {
		var candidate billing.RegionalPriceCandidate
		if err := rows.Scan(&candidate.Interval, &candidate.PriceCents, &candidate.StripePriceID); err != nil {
			return nil, err
		}
		candidates = append(candidates, candidate)
	}
	return candidates, rows.Err()
}

// SetEntitlementEngine wires the billing catalog admin CRUD.
func (h *Handler) SetEntitlementEngine(e *entitlement.Engine) {
	h.engine = e
	if h.credits == nil && e != nil {
		h.credits = e
	}
}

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
	cat, rules, paywalls, err := h.engine.Registry.CatalogAllWithRulesAndPaywalls(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "catalog failed")
		return
	}
	prices, err := h.loadAdminPlanPrices(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "plan prices failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"services": cat.Services, "entitlements": cat.Entitlements,
		"plans": cat.Plans, "offers": cat.Offers,
		// Separate from cat.Plans deliberately: entitlement.PlanPrice strips
		// stripe_price_id (the public catalog is served from shared caches), and
		// the id is the one field a cutover actually turns on.
		"plan_prices": prices,
		"grant_rules": rules, "paywalls": paywalls,
	})
}

// isUndefinedTable reports SQLSTATE 42P01 — relation does not exist.
func isUndefinedTable(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "42P01"
}

// isInvalidInputValue reports a value Postgres refused to parse or range-check
// (22P02 invalid text, 22007/22008 bad datetime, 22003 out of range). Those come
// from a caller-supplied id or filter, so they are a 400, not a server fault.
func isInvalidInputValue(err error) bool {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) {
		return false
	}
	switch pgErr.Code {
	case "22P02", "22007", "22008", "22003":
		return true
	}
	return false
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

// loadAdminPlanPrices reads every cycle row, inactive included: an operator
// staging a repricing has to see the rows that are not live yet, which are
// exactly the ones the public catalog hides.
//
// A missing table is not fatal, for the same reason it is not fatal in
// entitlement.loadPlanPrices: this code must be deployable ahead of migration
// 168, and one absent table must not take the whole billing console down.
func (h *Handler) loadAdminPlanPrices(ctx context.Context) ([]adminPlanPrice, error) {
	out := []adminPlanPrice{}
	if h.db == nil {
		return out, nil
	}
	rows, err := h.db.Pool().Query(ctx, `
select plan_id, price_book, interval, price_cents, coalesce(currency, 'usd'),
       coalesce(stripe_price_id, ''), trial_days, sort_order, visible, active
from billing.plan_prices order by plan_id, sort_order, price_cents`)
	if err != nil {
		if isUndefinedTable(err) {
			return out, nil
		}
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var p adminPlanPrice
		if err := rows.Scan(&p.PlanID, &p.PriceBook, &p.Interval, &p.PriceCents, &p.Currency,
			&p.StripePriceID, &p.TrialDays, &p.SortOrder, &p.Visible, &p.Active); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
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

func lockProPlanPriceMutation(ctx context.Context, tx pgx.Tx, planID string) error {
	if planID != billing.PlanPro {
		return nil
	}
	_, err := tx.Exec(ctx, `select pg_advisory_xact_lock($1)`, proPlanPriceMutationLockKey)
	return err
}

type accessBookMutation uint8

const (
	accessBookPreserve accessBookMutation = iota
	accessBookDeactivate
	accessBookDelete
)

func guardActiveAccessBook(ctx context.Context, tx pgx.Tx, priceBook string, mutation accessBookMutation) error {
	if priceBook != billing.PriceBookAccess || mutation == accessBookPreserve {
		return nil
	}
	var active bool
	if err := tx.QueryRow(ctx, `select exists (
select 1 from billing.plan_prices
where plan_id = 'pro' and price_book = 'access' and active
)`).Scan(&active); err != nil {
		return err
	}
	if active {
		return errActiveAccessBookMutation
	}
	return nil
}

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

func (h *Handler) handleAdminUpsertPlanPrice(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBillingCatalog)
	if !ok {
		return
	}
	if h.engine == nil || h.db == nil {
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
	err := h.commitBillingCatalogMutation(r.Context(), actor, r, func(tx pgx.Tx) (auditEntry, error) {
		if err := lockProPlanPriceMutation(r.Context(), tx, planID); err != nil {
			return auditEntry{}, err
		}
		mutation := accessBookPreserve
		if priceBook == billing.PriceBookAccess && !body.Active {
			mutation = accessBookDeactivate
		}
		if err := guardActiveAccessBook(r.Context(), tx, priceBook, mutation); err != nil {
			return auditEntry{}, err
		}
		if stripeID != "" {
			var collision bool
			if err := tx.QueryRow(r.Context(), `select exists (
select 1 from billing.offers where nullif(btrim(stripe_price_id),'')=$1
union all
select 1 from billing.plan_prices
where nullif(btrim(stripe_price_id),'')=$1
  and (plan_id, price_book, interval) <> ($2, $3, $4)
union all
select 1 from billing.plan_price_aliases
where stripe_price_id=$1
  and (plan_id, price_book, interval) <> ($2, $3, $4)
)`, stripeID, planID, priceBook, interval).Scan(&collision); err != nil {
				return auditEntry{}, err
			}
			if collision {
				return auditEntry{}, errStripePriceCatalogCollision
			}
		}
		before, err := optionalJSONRow(tx.QueryRow(r.Context(),
			`select to_jsonb(pp) from billing.plan_prices pp where plan_id = $1 and price_book = $2 and interval = $3 for update`,
			planID, priceBook, interval))
		if err != nil {
			return auditEntry{}, err
		}
		_, err = tx.Exec(r.Context(), `
insert into billing.plan_prices
  (plan_id, price_book, interval, price_cents, currency, stripe_price_id, trial_days, sort_order, visible, active, updated_at)
values ($1,$2,$3,$4,coalesce(nullif($5,''),'usd'),nullif($6,''),$7,$8,$9,$10, now())
on conflict (plan_id, interval, price_book) do update set
  price_cents=excluded.price_cents, currency=excluded.currency,
  stripe_price_id=excluded.stripe_price_id, trial_days=excluded.trial_days,
  sort_order=excluded.sort_order, visible=excluded.visible, active=excluded.active,
  updated_at=now()`,
			planID, priceBook, interval, body.PriceCents, body.Currency, stripeID,
			body.TrialDays, body.SortOrder, body.Visible, body.Active && priceBook == "standard")
		if err != nil {
			return auditEntry{}, err
		}
		if priceBook == "access" {
			if !body.Active {
				_, err = tx.Exec(r.Context(), `
update billing.plan_prices set active = false, updated_at = now()
where plan_id = $1 and price_book = 'access' and active`, planID)
			} else {
				var rows, configured, distinctIDs int
				err = tx.QueryRow(r.Context(), `
select count(*)::int,
       count(*) filter (where currency = 'usd' and visible and trial_days = 0
         and stripe_price_id is not null and (
           (interval = 'week' and price_cents = 200) or
           (interval = 'month' and price_cents = 600) or
           (interval = 'year' and price_cents = 3000)))::int,
       count(distinct nullif(btrim(stripe_price_id), ''))::int
from billing.plan_prices
where plan_id = $1 and price_book = 'access' and interval in ('week','month','year')`, planID).Scan(&rows, &configured, &distinctIDs)
				if err == nil && (rows != 3 || configured != 3 || distinctIDs != 3) {
					return auditEntry{}, errAccessPriceBookIncomplete
				}
				if err == nil {
					candidates, queryErr := loadProPriceCandidates(r.Context(), tx, "access", true)
					if queryErr != nil {
						return auditEntry{}, queryErr
					}
					standardCandidates, queryErr := loadProPriceCandidates(r.Context(), tx, "standard", false)
					if queryErr != nil {
						return auditEntry{}, queryErr
					}
					if h.regionalPriceValidator == nil {
						return auditEntry{}, errAccessStripeNotReady
					}
					if validationErr := h.regionalPriceValidator.ValidateRegionalAccessPriceBook(r.Context(), candidates, standardCandidates); validationErr != nil {
						return auditEntry{}, fmt.Errorf("%w: %v", errAccessStripeNotReady, validationErr)
					}
				}
				if err == nil {
					_, err = tx.Exec(r.Context(), `
update billing.plan_prices set active = true, updated_at = now()
where plan_id = $1 and price_book = 'access' and interval in ('week','month','year')`, planID)
				}
			}
			if err != nil {
				return auditEntry{}, err
			}
		}
		if planID == "pro" && priceBook == "standard" && body.Active {
			if h.regionalPriceValidator == nil {
				return auditEntry{}, errStandardStripeNotReady
			}
			candidates, candidateErr := loadProPriceCandidates(r.Context(), tx, "standard", false)
			if candidateErr != nil {
				return auditEntry{}, candidateErr
			}
			activeAccess, accessErr := loadProPriceCandidates(r.Context(), tx, "access", false)
			if accessErr != nil {
				return auditEntry{}, accessErr
			}
			if validationErr := h.regionalPriceValidator.ValidateStandardPriceBook(r.Context(), candidates, activeAccess); validationErr != nil {
				return auditEntry{}, fmt.Errorf("%w: %v", errStandardStripeNotReady, validationErr)
			}
		}
		after, err := optionalJSONRow(tx.QueryRow(r.Context(),
			`select to_jsonb(pp) from billing.plan_prices pp where plan_id = $1 and price_book = $2 and interval = $3`,
			planID, priceBook, interval))
		return auditEntry{
			Action: "billing.plan_price_upsert", Resource: "billing_plan_price",
			RecordID: planID + ":" + priceBook + ":" + interval,
			Summary:  "Upserted " + priceBook + " " + interval + " price for plan " + planID,
			Before:   before, After: after,
		}, err
	})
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
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "upsert failed")
		return
	}
	h.engine.Registry.Invalidate()
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"ok": true, "id": planID, "price_book": priceBook, "interval": interval})
}

// handleAdminDeletePlanPrice stops selling a cycle. Deleting the row is the
// documented way to say "not sold" — absence is what every resolver checks, and
// leaving an inactive row behind would keep it in the console list forever.
func (h *Handler) handleAdminDeletePlanPrice(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBillingCatalog)
	if !ok {
		return
	}
	if h.engine == nil || h.db == nil {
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
	err := h.commitBillingCatalogMutation(r.Context(), actor, r, func(tx pgx.Tx) (auditEntry, error) {
		if err := lockProPlanPriceMutation(r.Context(), tx, planID); err != nil {
			return auditEntry{}, err
		}
		if err := guardActiveAccessBook(r.Context(), tx, priceBook, accessBookDelete); err != nil {
			return auditEntry{}, err
		}
		before, err := optionalJSONRow(tx.QueryRow(r.Context(),
			`select to_jsonb(pp) from billing.plan_prices pp where plan_id = $1 and price_book = $2 and interval = $3 for update`,
			planID, priceBook, interval))
		if err != nil {
			return auditEntry{}, err
		}
		if priceBook == "access" {
			if _, err := tx.Exec(r.Context(), `update billing.plan_prices set active = false, updated_at = now() where plan_id = $1 and price_book = 'access' and active`, planID); err != nil {
				return auditEntry{}, err
			}
		}
		if _, err := tx.Exec(r.Context(),
			`delete from billing.plan_prices where plan_id = $1 and price_book = $2 and interval = $3`, planID, priceBook, interval); err != nil {
			return auditEntry{}, err
		}
		return auditEntry{
			Action: "billing.plan_price_delete", Resource: "billing_plan_price",
			RecordID: planID + ":" + priceBook + ":" + interval,
			Summary:  "Stopped selling " + priceBook + " " + interval + " on plan " + planID,
			Before:   before,
		}, nil
	})
	if err != nil {
		if errors.Is(err, errActiveAccessBookMutation) {
			httputil.WriteErr(w, http.StatusConflict, err.Error())
			return
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "delete failed")
		return
	}
	h.engine.Registry.Invalidate()
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"ok": true, "id": planID, "price_book": priceBook, "interval": interval})
}

func (h *Handler) handleAdminUpsertPlan(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBillingCatalog)
	if !ok {
		return
	}
	if h.engine == nil || h.db == nil {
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
	err := h.commitBillingCatalogMutation(r.Context(), actor, r, func(tx pgx.Tx) (auditEntry, error) {
		before, err := optionalJSONRow(tx.QueryRow(r.Context(), `select to_jsonb(p) from billing.plans p where id = $1 for update`, id))
		if err != nil {
			return auditEntry{}, err
		}
		_, err = tx.Exec(r.Context(), `
insert into billing.plans
  (id, name, price_cents, currency, interval, description,
   trial_days, highlight, sort_order, visible, active, updated_at)
values ($1,coalesce($2,''),0,coalesce(nullif($3,''),'usd'),coalesce(nullif($4,''),'month'),coalesce($5,''),
        0, coalesce($6,false), coalesce($7,0), coalesce($8,false), coalesce($9,false), now())
on conflict (id) do update set
  name=coalesce($2, plans.name), currency=coalesce(nullif($3,''), plans.currency),
  interval=coalesce(nullif($4,''), plans.interval), description=coalesce($5, plans.description),
  highlight=coalesce($6, plans.highlight), sort_order=coalesce($7, plans.sort_order),
  visible=coalesce($8, plans.visible), active=coalesce($9, plans.active), updated_at=now()`,
			id, body.Name, body.Currency, body.Interval, body.Description, body.Highlight,
			body.SortOrder, body.Visible, body.Active)
		if err != nil {
			return auditEntry{}, err
		}
		after, err := optionalJSONRow(tx.QueryRow(r.Context(), `select to_jsonb(p) from billing.plans p where id = $1`, id))
		return auditEntry{
			Action: "billing.plan_upsert", Resource: "billing_plan", RecordID: id,
			Summary: "Upserted plan " + id, Before: before, After: after,
		}, err
	})
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "upsert failed")
		return
	}
	h.engine.Registry.Invalidate()
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"ok": true, "id": id})
}
