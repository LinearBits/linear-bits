package admin

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5"
)

func (h *Handler) upsertOfferTx(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	id string,
	body entitlementkit.Offer,
) error {
	return h.commitBillingCatalogMutation(ctx, actor, r, func(tx pgx.Tx) (auditEntry, error) {
		if stripeID := strings.TrimSpace(body.StripePriceID); stripeID != "" {
			var collision bool
			if err := tx.QueryRow(ctx, `select exists (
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
		before, err := optionalJSONRow(tx.QueryRow(ctx, `select to_jsonb(o) from billing.offers o where id = $1 for update`, id))
		if err != nil {
			return auditEntry{}, err
		}
		_, err = tx.Exec(ctx, `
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
		after, err := optionalJSONRow(tx.QueryRow(ctx, `select to_jsonb(o) from billing.offers o where id = $1`, id))
		return auditEntry{
			Action: "billing.offer_upsert", Resource: "billing_offer", RecordID: id,
			Summary: "Upserted offer " + id, Before: before, After: after,
		}, err
	})
}

func (h *Handler) upsertEntitlementTx(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	key string,
	def entitlementkit.EntitlementDef,
	rolloverCapPeriods *int,
) error {
	return h.commitBillingCatalogMutation(ctx, actor, r, func(tx pgx.Tx) (auditEntry, error) {
		before, err := optionalJSONRow(tx.QueryRow(ctx, `select to_jsonb(e) from billing.entitlements e where key = $1 for update`, key))
		if err != nil {
			return auditEntry{}, err
		}
		// rollover_cap_periods is written here because the admin catalog GET
		// already serves it: a field an API returns but silently discards on
		// write is worse than one it never had.
		_, err = tx.Exec(ctx, `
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
			def.Key, def.ServiceID, def.Kind, def.Unit, def.ResetPeriod, def.Rollover,
			rolloverCapPeriods, def.DisplayName, def.Description, def.Active)
		if err != nil {
			return auditEntry{}, err
		}
		after, err := optionalJSONRow(tx.QueryRow(ctx, `select to_jsonb(e) from billing.entitlements e where key = $1`, key))
		return auditEntry{
			Action: "billing.entitlement_upsert", Resource: "billing_entitlement", RecordID: key,
			Summary: "Upserted entitlement " + key, Before: before, After: after,
		}, err
	})
}

func (h *Handler) createGrantRuleTx(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	body entitlementkit.GrantRule,
	amount any,
) (int64, error) {
	var id int64
	err := h.commitBillingCatalogMutation(ctx, actor, r, func(tx pgx.Tx) (auditEntry, error) {
		err := tx.QueryRow(ctx, `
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
		after, err := optionalJSONRow(tx.QueryRow(ctx, `select to_jsonb(g) from billing.grant_rules g where id = $1`, id))
		return auditEntry{
			Action: "billing.grant_rule_create", Resource: "billing_grant_rule", RecordID: strconv.FormatInt(id, 10),
			Summary: "Upserted grant rule", After: after,
		}, err
	})
	return id, err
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

func (h *Handler) deleteGrantRuleTx(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	id int64,
) error {
	return h.commitBillingCatalogMutation(ctx, actor, r, func(tx pgx.Tx) (auditEntry, error) {
		before, err := optionalJSONRow(tx.QueryRow(ctx, `select to_jsonb(g) from billing.grant_rules g where id = $1 for update`, id))
		if err != nil {
			return auditEntry{}, err
		}
		var sourceKind, key, contentRef string
		err = tx.QueryRow(ctx, `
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
}

func (h *Handler) upsertPaywallTx(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	body entitlementkit.Paywall,
) (int64, error) {
	var id int64
	err := h.commitBillingCatalogMutation(ctx, actor, r, func(tx pgx.Tx) (auditEntry, error) {
		before, err := optionalJSONRow(tx.QueryRow(ctx, `
select to_jsonb(p) from billing.paywalls p where ref_type = $1 and ref_id = $2 for update`, body.RefType, body.RefID))
		if err != nil {
			return auditEntry{}, err
		}
		err = tx.QueryRow(ctx, `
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
		after, err := optionalJSONRow(tx.QueryRow(ctx, `select to_jsonb(p) from billing.paywalls p where id = $1`, id))
		return auditEntry{
			Action: "billing.paywall_upsert", Resource: "billing_paywall", RecordID: strconv.FormatInt(id, 10),
			Summary: "Upserted paywall " + body.RefType + ":" + body.RefID,
			Before:  before, After: after,
		}, err
	})
	return id, err
}

func (h *Handler) deletePaywallTx(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	id int64,
) error {
	return h.commitBillingCatalogMutation(ctx, actor, r, func(tx pgx.Tx) (auditEntry, error) {
		before, err := optionalJSONRow(tx.QueryRow(ctx, `select to_jsonb(p) from billing.paywalls p where id = $1 for update`, id))
		if err != nil {
			return auditEntry{}, err
		}
		if _, err := tx.Exec(ctx, `delete from billing.paywalls where id = $1`, id); err != nil {
			return auditEntry{}, err
		}
		return auditEntry{
			Action: "billing.paywall_delete", Resource: "billing_paywall", RecordID: strconv.FormatInt(id, 10),
			Summary: "Deleted paywall", Before: before,
		}, nil
	})
}

func (h *Handler) upsertServiceTx(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	body entitlementkit.Service,
) error {
	return h.commitBillingCatalogMutation(ctx, actor, r, func(tx pgx.Tx) (auditEntry, error) {
		before, err := optionalJSONRow(tx.QueryRow(ctx, `select to_jsonb(s) from billing.services s where id = $1 for update`, body.ID))
		if err != nil {
			return auditEntry{}, err
		}
		_, err = tx.Exec(ctx, `
insert into billing.services (id, name, description, sort_order, active, updated_at)
values ($1,$2,coalesce($3,''),$4,$5, now())
on conflict (id) do update set
  name=excluded.name, description=excluded.description, sort_order=excluded.sort_order,
  active=excluded.active, updated_at=now()`,
			body.ID, body.Name, body.Description, body.SortOrder, body.Active)
		if err != nil {
			return auditEntry{}, err
		}
		after, err := optionalJSONRow(tx.QueryRow(ctx, `select to_jsonb(s) from billing.services s where id = $1`, body.ID))
		return auditEntry{
			Action: "billing.service_upsert", Resource: "billing_service", RecordID: body.ID,
			Summary: "Upserted service " + body.ID, Before: before, After: after,
		}, err
	})
}
