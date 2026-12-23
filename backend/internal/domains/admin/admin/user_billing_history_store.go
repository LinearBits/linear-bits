package admin

import "context"

type userBillingHistoryStepError struct {
	msg string
	err error
}

func (e *userBillingHistoryStepError) Error() string { return e.msg + ": " + e.err.Error() }
func (e *userBillingHistoryStepError) Unwrap() error { return e.err }

func (h *Handler) loadUserBillingHistory(ctx context.Context, profileID string) (userBillingHistoryResponse, error) {
	out := userBillingHistoryResponse{
		ProfileID:          profileID,
		SubscriptionEvents: []subscriptionEventRow{},
		Grants:             []userHistoryGrantRow{},
		PromoRedemptions:   []userHistoryPromoRow{},
		MeterLedger:        []userHistoryLedgerRow{},
	}

	evRows, err := h.db.Pool().Query(ctx, `
select e.id, coalesce(e.profile_id::text, ''), '', '',
       e.status, e.previous_status, e.plan_id, e.previous_plan, e.stripe_subscription_id,
       e.cancel_reason, e.cancel_note, e.save_offer,
       to_char(e.created_at at time zone 'UTC', `+ledgerTimestamp+`)
from billing.subscription_events e
where e.profile_id = $1::uuid
order by e.created_at desc, e.id desc
limit 40`, profileID)
	if err != nil {
		return out, &userBillingHistoryStepError{msg: "billing history query failed", err: err}
	}
	for evRows.Next() {
		var row subscriptionEventRow
		if err := evRows.Scan(&row.ID, &row.ProfileID, &row.Email, &row.DisplayName, &row.Status,
			&row.PreviousStatus, &row.PlanID, &row.PreviousPlan, &row.StripeSubscriptionID,
			&row.CancelReason, &row.CancelNote, &row.SaveOffer, &row.CreatedAt); err != nil {
			evRows.Close()
			return out, &userBillingHistoryStepError{msg: "billing history scan failed", err: err}
		}
		out.SubscriptionEvents = append(out.SubscriptionEvents, row)
	}
	evRows.Close()
	if err := evRows.Err(); err != nil {
		return out, &userBillingHistoryStepError{msg: "billing history query failed", err: err}
	}

	grantRows, err := h.db.Pool().Query(ctx, `
select g.id::text, g.source_kind, coalesce(g.source_id, ''), coalesce(g.entitlement_key, ''),
       coalesce(g.content_ref_type, ''), coalesce(g.content_ref_id, ''), g.amount,
       to_char(g.starts_at at time zone 'UTC', `+ledgerTimestamp+`),
       to_char(g.expires_at at time zone 'UTC', `+ledgerTimestamp+`),
       to_char(g.revoked_at at time zone 'UTC', `+ledgerTimestamp+`),
       case when g.revoked_at is not null then 'revoked'
            when g.expires_at is not null and g.expires_at <= now() then 'expired'
            when g.starts_at > now() then 'scheduled' else 'active' end
from billing.grants g
where g.profile_id = $1::uuid
order by g.created_at desc, g.id desc
limit 30`, profileID)
	if err != nil {
		return out, &userBillingHistoryStepError{msg: "grant history query failed", err: err}
	}
	for grantRows.Next() {
		var row userHistoryGrantRow
		if err := grantRows.Scan(&row.ID, &row.SourceKind, &row.Reason, &row.EntitlementKey,
			&row.ContentRefType, &row.ContentRefID, &row.GrantAmount,
			&row.StartsAt, &row.ExpiresAt, &row.RevokedAt, &row.State); err != nil {
			grantRows.Close()
			return out, &userBillingHistoryStepError{msg: "grant history scan failed", err: err}
		}
		out.Grants = append(out.Grants, row)
	}
	grantRows.Close()
	if err := grantRows.Err(); err != nil {
		return out, &userBillingHistoryStepError{msg: "grant history scan failed", err: err}
	}

	promoRows, err := h.db.Pool().Query(ctx, `
select coalesce(c.code, ''), coalesce(r.plan_id, ''), coalesce(r.interval, ''),
       coalesce(r.trial_days, 0),
       case when r.status = 'started' and r.started_at <= now() - interval '24 hours'
            then 'expired' else coalesce(r.status, '') end,
       to_char(r.started_at at time zone 'UTC', `+ledgerTimestamp+`),
       to_char(r.converted_at at time zone 'UTC', `+ledgerTimestamp+`),
       to_char(r.canceled_at at time zone 'UTC', `+ledgerTimestamp+`)
from billing.promo_redemptions r
left join billing.promo_codes c on c.id = r.promo_code_id
where r.profile_id = $1::uuid
order by r.started_at desc, r.id desc
limit 20`, profileID)
	if err == nil {
		for promoRows.Next() {
			var row userHistoryPromoRow
			if err := promoRows.Scan(&row.Code, &row.PlanID, &row.Interval, &row.TrialDays,
				&row.Status, &row.StartedAt, &row.ConvertedAt, &row.CanceledAt); err != nil {
				promoRows.Close()
				return out, &userBillingHistoryStepError{msg: "promo history scan failed", err: err}
			}
			out.PromoRedemptions = append(out.PromoRedemptions, row)
		}
		promoRows.Close()
		if err := promoRows.Err(); err != nil {
			return out, &userBillingHistoryStepError{msg: "promo history scan failed", err: err}
		}
	}

	ledgerRows, err := h.db.Pool().Query(ctx, `
select l.id, l.meter_key, l.delta, l.reason, l.ref_id, l.period_ref,
       to_char(l.created_at at time zone 'UTC', `+ledgerTimestamp+`)
from billing.meter_ledger l
where l.profile_id = $1::uuid
order by l.created_at desc, l.id desc
limit 40`, profileID)
	if err == nil {
		for ledgerRows.Next() {
			var row userHistoryLedgerRow
			if err := ledgerRows.Scan(&row.ID, &row.MeterKey, &row.Delta, &row.Reason, &row.RefID, &row.PeriodRef, &row.CreatedAt); err != nil {
				ledgerRows.Close()
				return out, &userBillingHistoryStepError{msg: "meter history scan failed", err: err}
			}
			out.MeterLedger = append(out.MeterLedger, row)
		}
		ledgerRows.Close()
		if err := ledgerRows.Err(); err != nil {
			return out, &userBillingHistoryStepError{msg: "meter history scan failed", err: err}
		}
	}

	return out, nil
}
