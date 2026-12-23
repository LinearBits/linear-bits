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

	evRows, err := h.h1.Billing.ListUserSubscriptionEvents(ctx, profileID, ledgerTimestamp, 40)
	if err != nil {
		return out, &userBillingHistoryStepError{msg: "billing history query failed", err: err}
	}
	for _, r := range evRows {
		out.SubscriptionEvents = append(out.SubscriptionEvents, subscriptionEventRow{
			ID: r.ID, ProfileID: r.ProfileID, Status: r.Status, PreviousStatus: r.PreviousStatus,
			PlanID: r.PlanID, PreviousPlan: r.PreviousPlan, StripeSubscriptionID: r.StripeSubscriptionID,
			CancelReason: r.CancelReason, CancelNote: r.CancelNote, SaveOffer: r.SaveOffer, CreatedAt: r.CreatedAt,
		})
	}

	grantRows, err := h.h1.Entitlements.ListUserGrants(ctx, profileID, ledgerTimestamp, 30)
	if err != nil {
		return out, &userBillingHistoryStepError{msg: "grant history query failed", err: err}
	}
	for _, r := range grantRows {
		out.Grants = append(out.Grants, userHistoryGrantRow{
			ID: r.ID, SourceKind: r.SourceKind, Reason: r.Reason, EntitlementKey: r.EntitlementKey,
			ContentRefType: r.ContentRefType, ContentRefID: r.ContentRefID, GrantAmount: r.GrantAmount,
			StartsAt: r.StartsAt, ExpiresAt: r.ExpiresAt, RevokedAt: r.RevokedAt, State: r.State,
		})
	}

	if promoRows, err := h.h1.Billing.ListUserPromoRedemptions(ctx, profileID, ledgerTimestamp, 20); err == nil {
		for _, r := range promoRows {
			out.PromoRedemptions = append(out.PromoRedemptions, userHistoryPromoRow{
				Code: r.Code, PlanID: r.PlanID, Interval: r.Interval, TrialDays: r.TrialDays,
				Status: r.Status, StartedAt: r.StartedAt, ConvertedAt: r.ConvertedAt, CanceledAt: r.CanceledAt,
			})
		}
	}

	if ledgerRows, err := h.h1.Entitlements.ListUserMeterLedger(ctx, profileID, ledgerTimestamp, 40); err == nil {
		for _, r := range ledgerRows {
			out.MeterLedger = append(out.MeterLedger, userHistoryLedgerRow{
				ID: r.ID, MeterKey: r.MeterKey, Delta: r.Delta, Reason: r.Reason,
				RefID: r.RefID, PeriodRef: r.PeriodRef, CreatedAt: r.CreatedAt,
			})
		}
	}

	return out, nil
}
