package admin

import (
	"context"
	"encoding/json"
	"net/http"
	"time"

	billing "github.com/LinearBits/linear-bits/internal/platform/billingkit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5"
)

func billingProfileAuditSnapshot(
	ctx context.Context,
	tx pgx.Tx,
	profileID string,
	lock bool,
) (json.RawMessage, error) {
	lockClause := ""
	if lock {
		lockClause = " for update"
	}
	var raw []byte
	err := tx.QueryRow(ctx, `
select jsonb_build_object(
  'profile_id', id::text,
  'plan_id', plan_id,
  'subscription_status', subscription_status,
  'stripe_customer_id', stripe_customer_id,
  'stripe_subscription_id', stripe_subscription_id,
  'current_period_end', current_period_end
)
from public.profiles
where id = $1::uuid`+lockClause, profileID).Scan(&raw)
	return json.RawMessage(raw), err
}

// recordBillingOverrideTransition logs a status or plan change made from the
// console (override, clear, comp, referral week) in billing_subscription_events,
// as the Stripe sync does for its own. The paying series anchors on the live
// profiles and walks this log back, so an unlogged override read as "paying
// for the whole window", and comps never reached the funnel.
func recordBillingOverrideTransition(ctx context.Context, tx pgx.Tx, profileID string, before, after json.RawMessage) error {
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
	_, err := tx.Exec(ctx, `
insert into billing.subscription_events
  (profile_id, status, previous_status, plan_id, previous_plan, stripe_subscription_id)
values ($1::uuid, $2, $3, $4, $5, $6)`,
		profileID, next.Status, prev.Status, next.PlanID, prev.PlanID, subID)
	return err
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
	before, err := billingProfileAuditSnapshot(ctx, tx, profileID, true)
	if err != nil {
		if database.IsNoRows(err) {
			return false, nil
		}
		return false, err
	}
	if err := mutate(tx); err != nil {
		return false, err
	}
	after, err := billingProfileAuditSnapshot(ctx, tx, profileID, false)
	if err != nil {
		return false, err
	}
	if err := recordBillingOverrideTransition(ctx, tx, profileID, before, after); err != nil {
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
			// Moving a live subscriber to a status Stripe is not billing in
			// (canceled, none, comp...) leaves the subscription running while
			// the double-subscription guard in billing.startCheckout — which
			// reads this row, not Stripe — stops recognising it. The customer
			// can then buy a second one.
			if !stripeBillingStatuses[status] {
				if err := refuseWhileStripeIsBilling(ctx, tx, id); err != nil {
					return err
				}
			}
			_, err := tx.Exec(ctx, `
update public.profiles
set plan_id = $2,
    subscription_status = $3,
    current_period_end = case
      when $4::boolean then null
      when $5::timestamptz is not null then $5::timestamptz
      else current_period_end
    end,
    updated_at = now()
where id = $1::uuid`, id, planID, status, clearPeriodEnd, periodEnd)
			return err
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
			// This button clears a comp. Run against a live subscriber it also
			// nulls stripe_subscription_id, which cancels nothing at Stripe,
			// closes the customer's billing portal, and lets them buy a second
			// subscription on top of the one still charging them.
			if err := refuseWhileStripeIsBilling(ctx, tx, id); err != nil {
				return err
			}
			_, err := tx.Exec(ctx, `
update public.profiles
set plan_id = 'free',
    subscription_status = 'none',
    stripe_subscription_id = null,
    current_period_end = null,
    updated_at = now()
where id = $1::uuid`, id)
			return err
		},
	)
}
