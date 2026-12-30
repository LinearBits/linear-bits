package admin

import (
	"context"
	"errors"
	"net/http"
	"strings"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

var errUsageLimitNotFound = errors.New("unknown meter entitlement")

func (h *Handler) upsertUsageLimit(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	key string,
	body usageLimitUpdate,
) error {
	return h.commitBillingCatalogMutation(ctx, actor, r, func(tx pgx.Tx) (auditEntry, error) {
		kind, found, err := h.h1.Billing.EntitlementKindForUpdate(ctx, tx, key)
		if err != nil {
			return auditEntry{}, err
		}
		if !found || kind != "meter" {
			return auditEntry{}, errUsageLimitNotFound
		}
		before, err := h.h1.Billing.UsageLimitSnapshotTx(ctx, tx, key)
		if err != nil {
			return auditEntry{}, err
		}
		if body.Period != nil || body.Active != nil {
			if err := h.h1.Billing.UpdateEntitlementUsageMetaTx(ctx, tx, key, body.Period, body.Active); err != nil {
				return auditEntry{}, err
			}
		}
		for _, source := range []struct {
			kind  string
			cells map[string]usageLimitCell
		}{{"plan", body.Plans}, {"offer", body.Offers}} {
			for id, cell := range source.cells {
				id = strings.TrimSpace(id)
				var amount any
				if cell.Mode == "limit" {
					amount = cell.Limit
				}
				exists, err := h.h1.Billing.WritePlanOrOfferGrantCellTx(ctx, tx, source.kind, id, key, cell.Mode == "none", amount)
				if err != nil {
					return auditEntry{}, err
				}
				if !exists {
					return auditEntry{}, &usageLimitInputError{msg: "unknown " + source.kind + " " + id}
				}
			}
		}
		if err := h.requirePaidPlansKeepFreeAllowance(r, tx, key); err != nil {
			return auditEntry{}, err
		}
		after, err := h.h1.Billing.UsageLimitSnapshotTx(ctx, tx, key)
		if err != nil {
			return auditEntry{}, err
		}
		summary := "Updated usage limit " + key + ": " + strings.TrimSpace(body.Reason)
		return auditEntry{
			Action: "billing.usage_limit_update", Resource: "billing_usage_limit", RecordID: key,
			Summary: summary, Before: before, After: after,
		}, nil
	})
}

func (h *Handler) requirePaidPlansKeepFreeAllowance(r *http.Request, tx pgx.Tx, key string) error {
	lower, err := h.h1.Billing.PaidPlansBelowFreeAllowance(r.Context(), tx, key, maxUsageLimit+1)
	if err != nil {
		return err
	}
	if len(lower) > 0 {
		return &usageLimitInputError{
			msg: "Paid plans cannot have a lower allowance than Free for " + key + " (" + strings.Join(lower, ", ") + ")",
		}
	}
	return nil
}
