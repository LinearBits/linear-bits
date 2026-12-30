package admin

import (
	"context"
	"net/http"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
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
			collision, err := h.h1.Billing.HasStripePriceCollisionForOffer(ctx, tx, stripeID, id)
			if err != nil {
				return auditEntry{}, err
			}
			if collision {
				return auditEntry{}, errStripePriceCatalogCollision
			}
		}
		before, after, err := h.h1.Billing.UpsertOfferTx(ctx, tx, id, body)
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
		before, after, err := h.h1.Billing.UpsertEntitlementTx(ctx, tx, key, def, rolloverCapPeriods)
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
		var err error
		id, err = h.h1.Billing.UpsertGrantRuleTx(ctx, tx, body, amount)
		if err != nil {
			return auditEntry{}, err
		}
		if err := h.requireGrantRuleKeepsFreeFloor(r, tx, body.SourceKind, body.EntitlementKey, body.ContentRefType+body.ContentRefID); err != nil {
			return auditEntry{}, err
		}
		after, err := h.h1.Billing.GrantRuleJSONTx(ctx, tx, id, false)
		return auditEntry{
			Action: "billing.grant_rule_create", Resource: "billing_grant_rule", RecordID: strconv.FormatInt(id, 10),
			Summary: "Upserted grant rule", After: after,
		}, err
	})
	return id, err
}

func (h *Handler) requireGrantRuleKeepsFreeFloor(r *http.Request, tx pgx.Tx, sourceKind, key, contentRef string) error {
	if sourceKind != entitlementkit.RuleSourcePlan || key == "" || contentRef != "" {
		return nil
	}
	kind, found, err := h.h1.Billing.EntitlementKind(r.Context(), tx, key)
	if err != nil || !found {
		return err
	}
	if kind == "meter" {
		return h.requirePaidPlansKeepFreeAllowance(r, tx, key)
	}
	return h.requirePaidPlansKeepFreeFeature(r, tx, key)
}

func (h *Handler) deleteGrantRuleTx(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	id int64,
) error {
	return h.commitBillingCatalogMutation(ctx, actor, r, func(tx pgx.Tx) (auditEntry, error) {
		before, err := h.h1.Billing.GrantRuleJSONTx(ctx, tx, id, true)
		if err != nil {
			return auditEntry{}, err
		}
		sourceKind, key, contentRef, err := h.h1.Billing.DeleteGrantRuleTx(ctx, tx, id)
		if err != nil {
			return auditEntry{}, err
		}
		if err := h.requireGrantRuleKeepsFreeFloor(r, tx, sourceKind, key, contentRef); err != nil {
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
		var before, after []byte
		var err error
		id, before, after, err = h.h1.Billing.UpsertPaywallTx(ctx, tx, body)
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
		before, err := h.h1.Billing.DeletePaywallTx(ctx, tx, id)
		if err != nil {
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
		before, after, err := h.h1.Billing.UpsertServiceTx(ctx, tx, body)
		return auditEntry{
			Action: "billing.service_upsert", Resource: "billing_service", RecordID: body.ID,
			Summary: "Upserted service " + body.ID, Before: before, After: after,
		}, err
	})
}
