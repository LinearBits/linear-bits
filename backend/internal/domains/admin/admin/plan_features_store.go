package admin

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strings"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

var errPlanFeatureNotFound = errors.New("unknown feature entitlement")

func (h *Handler) updatePlanFeature(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	key string,
	body planFeatureUpdate,
) error {
	return h.commitBillingCatalogMutation(ctx, actor, r, func(tx pgx.Tx) (auditEntry, error) {
		kind, found, err := h.h1.Billing.EntitlementKindForUpdate(ctx, tx, key)
		if err != nil {
			return auditEntry{}, err
		}
		if !found || kind != "flag" {
			return auditEntry{}, errPlanFeatureNotFound
		}
		before, err := h.h1.Billing.PlanFeatureSnapshotTx(ctx, tx, key)
		if err != nil {
			return auditEntry{}, err
		}
		if body.Active != nil {
			if err := h.h1.Billing.UpdateEntitlementActiveTx(ctx, tx, key, *body.Active); err != nil {
				return auditEntry{}, err
			}
		}
		for _, source := range []struct {
			kind  string
			cells map[string]bool
		}{{entitlementkit.RuleSourcePlan, body.Plans}, {entitlementkit.RuleSourceOffer, body.Offers}} {
			for id, included := range source.cells {
				id = strings.TrimSpace(id)
				exists, err := h.h1.Billing.WritePlanOrOfferGrantCellTx(ctx, tx, source.kind, id, key, !included, nil)
				if err != nil {
					return auditEntry{}, err
				}
				if !exists {
					return auditEntry{}, &planFeatureInputError{msg: "unknown " + source.kind + " " + id}
				}
				if source.kind == entitlementkit.RuleSourcePlan {
					if err := h.h1.Billing.SyncPlanCatalogFeatureTx(ctx, tx, id, key, included); err != nil {
						return auditEntry{}, err
					}
				}
			}
		}
		if err := h.requirePaidPlansKeepFreeFeature(r, tx, key); err != nil {
			return auditEntry{}, err
		}
		after, err := h.h1.Billing.PlanFeatureSnapshotTx(ctx, tx, key)
		if err != nil {
			return auditEntry{}, err
		}
		return auditEntry{
			Action: "billing.plan_feature_update", Resource: "billing_plan_feature", RecordID: key,
			Summary: "Updated Pro feature " + key + ": " + strings.TrimSpace(body.Reason),
			Before:  before, After: after,
		}, nil
	})
}

func (h *Handler) requirePaidPlansKeepFreeFeature(r *http.Request, tx pgx.Tx, key string) error {
	missing, err := h.h1.Billing.PaidPlansMissingFreeFeature(r.Context(), tx, key)
	if err != nil {
		return err
	}
	if len(missing) > 0 {
		return &planFeatureInputError{msg: fmt.Sprintf("Free includes %s, so every paid plan must too (missing: %s)",
			key, strings.Join(missing, ", "))}
	}
	return nil
}
