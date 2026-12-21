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
	"github.com/jackc/pgx/v5"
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
	if h.engine == nil || h.db == nil {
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
	err := h.commitBillingCatalogMutation(r.Context(), actor, r, func(tx pgx.Tx) (auditEntry, error) {
		if stripeID := strings.TrimSpace(body.StripePriceID); stripeID != "" {
			var collision bool
			if err := tx.QueryRow(r.Context(), `select exists (
select 1 from billing.plan_prices where nullif(btrim(stripe_price_id),'')=$1
union all
select 1 from billing.plan_price_aliases where stripe_price_id=$1
union all
select 1 from billing.offers where nullif(btrim(stripe_price_id),'')=$1 and id <> $2
)`, stripeID, id).Scan(&collision); err != nil {
				return auditEntry{}, err
			}
			if collision {
				return auditEntry{}, errStripePriceCatalogCollision
			}
		}
		before, err := optionalJSONRow(tx.QueryRow(r.Context(), `select to_jsonb(o) from billing.offers o where id = $1 for update`, id))
		if err != nil {
			return auditEntry{}, err
		}
		_, err = tx.Exec(r.Context(), `
insert into billing.offers
  (id, kind, title, description, price_cents, currency, stripe_price_id, ref_type, ref_id,
   max_quantity, sort_order, visible, active, updated_at)
values ($1,$2,$3,$4,$5,coalesce(nullif($6,''),'usd'),nullif($7,''),nullif($8,''),nullif($9,''),
        $10,$11,$12,$13, now())
on conflict (id) do update set
  kind=excluded.kind, title=excluded.title, description=excluded.description,
  price_cents=excluded.price_cents, currency=excluded.currency, stripe_price_id=excluded.stripe_price_id,
  ref_type=excluded.ref_type, ref_id=excluded.ref_id, max_quantity=excluded.max_quantity,
  sort_order=excluded.sort_order, visible=excluded.visible, active=excluded.active, updated_at=now()`,
			body.ID, body.Kind, body.Title, body.Description, body.PriceCents, body.Currency,
			body.StripePriceID, body.RefType, body.RefID, body.MaxQuantity, body.SortOrder,
			body.Visible, body.Active)
		if err != nil {
			return auditEntry{}, err
		}
		after, err := optionalJSONRow(tx.QueryRow(r.Context(), `select to_jsonb(o) from billing.offers o where id = $1`, id))
		return auditEntry{
			Action: "billing.offer_upsert", Resource: "billing_offer", RecordID: id,
			Summary: "Upserted offer " + id, Before: before, After: after,
		}, err
	})
	if err != nil {
		if errors.Is(err, errStripePriceCatalogCollision) {
			httputil.WriteErr(w, http.StatusBadRequest, err.Error())
			return
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "upsert failed")
		return
	}
	h.engine.InvalidateCatalog()
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"ok": true, "id": id})
}

func (h *Handler) handleAdminUpsertEntitlement(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBillingCatalog)
	if !ok {
		return
	}
	if h.engine == nil || h.db == nil {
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
	if body.RolloverCapPeriods != nil && *body.RolloverCapPeriods < 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "rollover_cap_periods must not be negative")
		return
	}
	err := h.commitBillingCatalogMutation(r.Context(), actor, r, func(tx pgx.Tx) (auditEntry, error) {
		before, err := optionalJSONRow(tx.QueryRow(r.Context(), `select to_jsonb(e) from billing.entitlements e where key = $1 for update`, key))
		if err != nil {
			return auditEntry{}, err
		}
		// rollover_cap_periods is written here because the admin catalog GET
		// already serves it: a field an API returns but silently discards on
		// write is worse than one it never had.
		_, err = tx.Exec(r.Context(), `
insert into billing.entitlements
  (key, service_id, kind, unit, reset_period, rollover, rollover_cap_periods,
   display_name, description, active, updated_at)
values ($1,$2,$3,coalesce($4,''),coalesce(nullif($5,''),'never'),$6,coalesce($7,0),$8,coalesce($9,''),$10, now())
on conflict (key) do update set
  service_id=excluded.service_id, kind=excluded.kind, unit=excluded.unit,
  reset_period=excluded.reset_period, rollover=excluded.rollover,
  rollover_cap_periods=coalesce($7, entitlements.rollover_cap_periods),
  display_name=excluded.display_name,
  description=excluded.description, active=excluded.active, updated_at=now()`,
			body.Key, body.ServiceID, body.Kind, body.Unit, body.ResetPeriod, body.Rollover,
			body.RolloverCapPeriods, body.DisplayName, body.Description, body.Active)
		if err != nil {
			return auditEntry{}, err
		}
		after, err := optionalJSONRow(tx.QueryRow(r.Context(), `select to_jsonb(e) from billing.entitlements e where key = $1`, key))
		return auditEntry{
			Action: "billing.entitlement_upsert", Resource: "billing_entitlement", RecordID: key,
			Summary: "Upserted entitlement " + key, Before: before, After: after,
		}, err
	})
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "upsert failed")
		return
	}
	h.engine.InvalidateCatalog()
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"ok": true, "key": key})
}

func (h *Handler) handleAdminCreateGrantRule(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBillingCatalog)
	if !ok {
		return
	}
	if h.engine == nil || h.db == nil {
		writeBillingCatalogUnavailable(w)
		return
	}
	var body entitlementkit.GrantRule
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	var amount any
	if body.Amount != nil {
		amount = *body.Amount
	}
	var id int64
	err := h.commitBillingCatalogMutation(r.Context(), actor, r, func(tx pgx.Tx) (auditEntry, error) {
		err := tx.QueryRow(r.Context(), `
insert into billing.grant_rules
  (source_kind, source_id, entitlement_key, amount, content_ref_type, content_ref_id)
values ($1,$2,nullif($3,''),$4,coalesce($5,''),coalesce($6,''))
on conflict (source_kind, source_id, entitlement_key, content_ref_type, content_ref_id)
do update set amount = excluded.amount
returning id`,
			body.SourceKind, body.SourceID, body.EntitlementKey, amount,
			body.ContentRefType, body.ContentRefID).Scan(&id)
		if err != nil {
			return auditEntry{}, err
		}
		if err := requireGrantRuleKeepsFreeFloor(r, tx, body.SourceKind, body.EntitlementKey, body.ContentRefType+body.ContentRefID); err != nil {
			return auditEntry{}, err
		}
		after, err := optionalJSONRow(tx.QueryRow(r.Context(), `select to_jsonb(g) from billing.grant_rules g where id = $1`, id))
		return auditEntry{
			Action: "billing.grant_rule_create", Resource: "billing_grant_rule", RecordID: strconv.FormatInt(id, 10),
			Summary: "Upserted grant rule", After: after,
		}, err
	})
	if writeFreeFloorError(w, err) {
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "insert failed")
		return
	}
	h.engine.InvalidateCatalog()
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"ok": true, "id": id})
}

// requireGrantRuleKeepsFreeFloor applies the Usage Limits / Plan Features
// invariant to the raw grant-rule editor, which writes the same rows: no
// active paid plan may end up granting less than Free.
func requireGrantRuleKeepsFreeFloor(r *http.Request, tx pgx.Tx, sourceKind, key, contentRef string) error {
	if sourceKind != entitlementkit.RuleSourcePlan || key == "" || contentRef != "" {
		return nil
	}
	var kind string
	if err := tx.QueryRow(r.Context(), `select kind from billing.entitlements where key = $1`, key).Scan(&kind); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		return err
	}
	if kind == "meter" {
		return requirePaidPlansKeepFreeAllowance(r, tx, key)
	}
	return requirePaidPlansKeepFreeFeature(r, tx, key)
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
	if h.engine == nil || h.db == nil {
		writeBillingCatalogUnavailable(w)
		return
	}
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	err = h.commitBillingCatalogMutation(r.Context(), actor, r, func(tx pgx.Tx) (auditEntry, error) {
		before, err := optionalJSONRow(tx.QueryRow(r.Context(), `select to_jsonb(g) from billing.grant_rules g where id = $1 for update`, id))
		if err != nil {
			return auditEntry{}, err
		}
		var sourceKind, key, contentRef string
		err = tx.QueryRow(r.Context(), `
delete from billing.grant_rules where id = $1
returning source_kind, coalesce(entitlement_key,''), content_ref_type || content_ref_id`, id).Scan(&sourceKind, &key, &contentRef)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return auditEntry{}, err
		}
		if err := requireGrantRuleKeepsFreeFloor(r, tx, sourceKind, key, contentRef); err != nil {
			return auditEntry{}, err
		}
		return auditEntry{
			Action: "billing.grant_rule_delete", Resource: "billing_grant_rule", RecordID: strconv.FormatInt(id, 10),
			Summary: "Deleted grant rule", Before: before,
		}, nil
	})
	if writeFreeFloorError(w, err) {
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "delete failed")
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
	if h.engine == nil || h.db == nil {
		writeBillingCatalogUnavailable(w)
		return
	}
	var body entitlementkit.Paywall
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	var id int64
	err := h.commitBillingCatalogMutation(r.Context(), actor, r, func(tx pgx.Tx) (auditEntry, error) {
		before, err := optionalJSONRow(tx.QueryRow(r.Context(), `
select to_jsonb(p) from billing.paywalls p where ref_type = $1 and ref_id = $2 for update`, body.RefType, body.RefID))
		if err != nil {
			return auditEntry{}, err
		}
		err = tx.QueryRow(r.Context(), `
insert into billing.paywalls (ref_type, ref_id, required_entitlement, required_offer_id, preview)
values ($1,$2,nullif($3,''),nullif($4,''),$5)
on conflict (ref_type, ref_id) do update set
  required_entitlement=excluded.required_entitlement,
  required_offer_id=excluded.required_offer_id,
  preview=excluded.preview
returning id`,
			body.RefType, body.RefID, body.RequiredEntitlement, body.RequiredOfferID, body.Preview).Scan(&id)
		if err != nil {
			return auditEntry{}, err
		}
		after, err := optionalJSONRow(tx.QueryRow(r.Context(), `select to_jsonb(p) from billing.paywalls p where id = $1`, id))
		return auditEntry{
			Action: "billing.paywall_upsert", Resource: "billing_paywall", RecordID: strconv.FormatInt(id, 10),
			Summary: "Upserted paywall " + body.RefType + ":" + body.RefID,
			Before:  before, After: after,
		}, err
	})
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "upsert failed")
		return
	}
	h.engine.InvalidateCatalog()
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"ok": true, "id": id})
}

func (h *Handler) handleAdminDeletePaywall(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageBillingCatalog)
	if !ok {
		return
	}
	if h.engine == nil || h.db == nil {
		writeBillingCatalogUnavailable(w)
		return
	}
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	err = h.commitBillingCatalogMutation(r.Context(), actor, r, func(tx pgx.Tx) (auditEntry, error) {
		before, err := optionalJSONRow(tx.QueryRow(r.Context(), `select to_jsonb(p) from billing.paywalls p where id = $1 for update`, id))
		if err != nil {
			return auditEntry{}, err
		}
		if _, err := tx.Exec(r.Context(), `delete from billing.paywalls where id = $1`, id); err != nil {
			return auditEntry{}, err
		}
		return auditEntry{
			Action: "billing.paywall_delete", Resource: "billing_paywall", RecordID: strconv.FormatInt(id, 10),
			Summary: "Deleted paywall", Before: before,
		}, nil
	})
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "delete failed")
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
	if h.engine == nil || h.db == nil {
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
	err := h.commitBillingCatalogMutation(r.Context(), actor, r, func(tx pgx.Tx) (auditEntry, error) {
		before, err := optionalJSONRow(tx.QueryRow(r.Context(), `select to_jsonb(s) from billing.services s where id = $1 for update`, body.ID))
		if err != nil {
			return auditEntry{}, err
		}
		_, err = tx.Exec(r.Context(), `
insert into billing.services (id, name, description, sort_order, active, updated_at)
values ($1,$2,coalesce($3,''),$4,$5, now())
on conflict (id) do update set
  name=excluded.name, description=excluded.description, sort_order=excluded.sort_order,
  active=excluded.active, updated_at=now()`,
			body.ID, body.Name, body.Description, body.SortOrder, body.Active)
		if err != nil {
			return auditEntry{}, err
		}
		after, err := optionalJSONRow(tx.QueryRow(r.Context(), `select to_jsonb(s) from billing.services s where id = $1`, body.ID))
		return auditEntry{
			Action: "billing.service_upsert", Resource: "billing_service", RecordID: body.ID,
			Summary: "Upserted service " + body.ID, Before: before, After: after,
		}, err
	})
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "upsert failed")
		return
	}
	h.engine.InvalidateCatalog()
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"ok": true, "id": body.ID})
}
