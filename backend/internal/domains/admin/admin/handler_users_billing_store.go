package admin

import (
	"context"
	"encoding/json"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"

	billing "github.com/LinearBits/linear-bits/internal/platform/billingkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func (h *Handler) recordBillingOverrideTransition(ctx context.Context, tx pgx.Tx, profileID string, before, after json.RawMessage) error {
	return recordBillingOverrideTransitionWith(ctx, h.h1.Billing, tx, profileID, before, after)
}

func recordBillingOverrideTransitionWith(ctx context.Context, billingPort H1BillingPort, tx pgx.Tx, profileID string, before, after json.RawMessage) error {
	type state struct {
		PlanID               string  `json:"plan_id"`
		Status               string  `json:"subscription_status"`
		StripeSubscriptionID *string `json:"stripe_subscription_id"`
	}
	var prev, next state
	if err := json.Unmarshal(before, &prev); err != nil {
		return err
	}
	if err := json.Unmarshal(after, &next); err != nil {
		return err
	}
	if prev.PlanID == next.PlanID && prev.Status == next.Status {
		return nil
	}
	subID := ""
	if next.StripeSubscriptionID != nil {
		subID = *next.StripeSubscriptionID
	}
	return billingPort.InsertSubscriptionEventTx(ctx, tx, profileID, next.Status, prev.Status, next.PlanID, prev.PlanID, subID)
}

func (h *Handler) commitUserBillingMutation(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	profileID string,
	summary string,
	mutate func(pgx.Tx) error,
) (*billing.BillingState, error) {
	committed, err := h.commitUserBillingMutationOnly(ctx, actor, r, profileID, summary, mutate)
	if err != nil || !committed {
		return nil, err
	}
	return h.billing.GetByProfileID(ctx, profileID)
}

func (h *Handler) commitUserBillingMutationOnly(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	profileID string,
	summary string,
	mutate func(pgx.Tx) error,
) (bool, error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	before, found, err := h.h1.Profiles.BillingProfileAuditSnapshot(ctx, tx, profileID, true)
	if err != nil {
		return false, err
	}
	if !found {
		return false, nil
	}
	if err := mutate(tx); err != nil {
		return false, err
	}
	after, _, err := h.h1.Profiles.BillingProfileAuditSnapshot(ctx, tx, profileID, false)
	if err != nil {
		return false, err
	}
	if err := h.recordBillingOverrideTransition(ctx, tx, profileID, before, after); err != nil {
		return false, err
	}
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: auditBilling, Resource: "profiles", RecordID: profileID,
		Summary: summary, Before: before, After: after,
	}); err != nil {
		return false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	h.invalidateAccessCaches(profileID)
	return true, nil
}

func (h *Handler) patchUserBilling(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	id, planID, status string,
	clearPeriodEnd bool,
	periodEnd *time.Time,
) (*billing.BillingState, error) {
	return h.commitUserBillingMutation(
		ctx, actor, r, id,
		"Set billing of "+id+" to "+planID+" ("+status+")",
		func(tx pgx.Tx) error {
			if !stripeBillingStatuses[status] {
				if err := h.refuseWhileStripeIsBilling(ctx, tx, id); err != nil {
					return err
				}
			}
			return h.h1.Profiles.UpdateProfileBillingOverrideTx(ctx, tx, id, planID, status, clearPeriodEnd, periodEnd)
		},
	)
}

func (h *Handler) clearUserBilling(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	id string,
) (*billing.BillingState, error) {
	return h.commitUserBillingMutation(
		ctx, actor, r, id, "Cleared comp billing for "+id,
		func(tx pgx.Tx) error {
			if err := h.refuseWhileStripeIsBilling(ctx, tx, id); err != nil {
				return err
			}
			return h.h1.Profiles.ClearProfileBillingTx(ctx, tx, id)
		},
	)
}
