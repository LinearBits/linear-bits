package app

import (
	"context"
	"encoding/json"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	billingkit "github.com/LinearBits/linear-bits/internal/platform/billingkit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

type adminBillingAdapter struct{ db *database.DB }

func (a adminBillingAdapter) ListAdminPlanPrices(ctx context.Context) ([]admin.H1PlanPrice, error) {
	rows, err := billing.ListAdminPlanPrices(ctx, a.db.Pool())
	if err != nil {
		return nil, err
	}
	out := make([]admin.H1PlanPrice, len(rows))
	for i, p := range rows {
		out[i] = admin.H1PlanPrice{
			PlanID: p.PlanID, PriceBook: p.PriceBook, Interval: p.Interval,
			PriceCents: p.PriceCents, Currency: p.Currency, StripePriceID: p.StripePriceID,
			TrialDays: p.TrialDays, SortOrder: p.SortOrder, Visible: p.Visible, Active: p.Active,
		}
	}
	return out, nil
}

func (a adminBillingAdapter) LoadProPriceCandidates(ctx context.Context, tx pgx.Tx, priceBook string, includeInactive bool) ([]billingkit.RegionalPriceCandidate, error) {
	return billing.LoadProPriceCandidates(ctx, tx, priceBook, includeInactive)
}

func (a adminBillingAdapter) HasActiveAccessBook(ctx context.Context, tx pgx.Tx) (bool, error) {
	return billing.HasActiveAccessBook(ctx, tx)
}

func (a adminBillingAdapter) HasStripePriceCollisionForPlanPrice(ctx context.Context, tx pgx.Tx, stripeID, planID, priceBook, interval string) (bool, error) {
	return billing.HasStripePriceCollisionForPlanPrice(ctx, tx, stripeID, planID, priceBook, interval)
}

func (a adminBillingAdapter) HasStripePriceCollisionForOffer(ctx context.Context, tx pgx.Tx, stripeID, offerID string) (bool, error) {
	return billing.HasStripePriceCollisionForOffer(ctx, tx, stripeID, offerID)
}

func (a adminBillingAdapter) PlanPriceJSONTx(ctx context.Context, tx pgx.Tx, planID, priceBook, interval string, lock bool) (json.RawMessage, error) {
	return billing.PlanPriceJSONTx(ctx, tx, planID, priceBook, interval, lock)
}

func (a adminBillingAdapter) UpsertPlanPriceRowTx(ctx context.Context, tx pgx.Tx, p admin.H1PlanPrice) error {
	return billing.UpsertPlanPriceRowTx(ctx, tx, billing.AdminPlanPriceRow{
		PlanID: p.PlanID, PriceBook: p.PriceBook, Interval: p.Interval,
		PriceCents: p.PriceCents, Currency: p.Currency, StripePriceID: p.StripePriceID,
		TrialDays: p.TrialDays, SortOrder: p.SortOrder, Visible: p.Visible, Active: p.Active,
	})
}

func (a adminBillingAdapter) UpdateAccessBookActiveTx(ctx context.Context, tx pgx.Tx, planID string, active bool) error {
	return billing.SetAccessBookActiveTx(ctx, tx, planID, active)
}

func (a adminBillingAdapter) AccessBookCompleteness(ctx context.Context, tx pgx.Tx, planID string) (int, int, int, error) {
	return billing.AccessBookCompleteness(ctx, tx, planID)
}

func (a adminBillingAdapter) DeletePlanPriceRowTx(ctx context.Context, tx pgx.Tx, planID, priceBook, interval string) error {
	return billing.DeletePlanPriceRowTx(ctx, tx, planID, priceBook, interval)
}

func (a adminBillingAdapter) UpsertPlanTx(ctx context.Context, tx pgx.Tx, id string, body admin.H1PlanPatch) (json.RawMessage, json.RawMessage, error) {
	return billing.UpsertPlanTx(ctx, tx, id, billing.AdminPlanPatch{
		Name: body.Name, Currency: body.Currency, Interval: body.Interval, Description: body.Description,
		Highlight: body.Highlight, SortOrder: body.SortOrder, Visible: body.Visible, Active: body.Active,
	})
}

func (a adminBillingAdapter) UpsertOfferTx(ctx context.Context, tx pgx.Tx, id string, body entitlementkit.Offer) (json.RawMessage, json.RawMessage, error) {
	return billing.UpsertOfferTx(ctx, tx, id, body)
}

func (a adminBillingAdapter) UpsertEntitlementTx(ctx context.Context, tx pgx.Tx, key string, def entitlementkit.EntitlementDef, rolloverCapPeriods *int) (json.RawMessage, json.RawMessage, error) {
	return billing.UpsertEntitlementTx(ctx, tx, key, def, rolloverCapPeriods)
}

func (a adminBillingAdapter) UpsertServiceTx(ctx context.Context, tx pgx.Tx, body entitlementkit.Service) (json.RawMessage, json.RawMessage, error) {
	return billing.UpsertServiceTx(ctx, tx, body)
}

func (a adminBillingAdapter) UpdateTokenPriceTx(ctx context.Context, tx pgx.Tx, action string, body admin.H1TokenPricePatch) (json.RawMessage, json.RawMessage, bool, error) {
	return billing.UpdateTokenPriceTx(ctx, tx, action, billing.AdminTokenPricePatch{
		Cost: body.Cost, Active: body.Active, DisplayName: body.DisplayName, Description: body.Description,
	})
}

func (a adminBillingAdapter) ListTokenPriceActionKeys(ctx context.Context) ([]string, error) {
	return billing.ListTokenPriceActionKeys(ctx, a.db.Pool())
}

func (a adminBillingAdapter) KnownPlanIDs(ctx context.Context, tx pgx.Tx, planIDs []string) ([]string, error) {
	return billing.KnownPlanIDs(ctx, tx, planIDs)
}

func (a adminBillingAdapter) EntitlementKindsByKeys(ctx context.Context, keys []string) (map[string]string, error) {
	return billing.EntitlementKindsByKeys(ctx, a.db.Pool(), keys)
}

func (a adminBillingAdapter) UpsertGrantRuleTx(ctx context.Context, tx pgx.Tx, body entitlementkit.GrantRule, amount any) (int64, error) {
	return billing.UpsertGrantRuleTx(ctx, tx, body, amount)
}

func (a adminBillingAdapter) GrantRuleJSONTx(ctx context.Context, tx pgx.Tx, id int64, lock bool) (json.RawMessage, error) {
	return billing.GrantRuleJSONTx(ctx, tx, id, lock)
}

func (a adminBillingAdapter) DeleteGrantRuleTx(ctx context.Context, tx pgx.Tx, id int64) (string, string, string, error) {
	return billing.DeleteGrantRuleTx(ctx, tx, id)
}

func (a adminBillingAdapter) EntitlementKindForUpdate(ctx context.Context, tx pgx.Tx, key string) (string, bool, error) {
	return billing.EntitlementKindForUpdate(ctx, tx, key)
}

func (a adminBillingAdapter) EntitlementKind(ctx context.Context, tx pgx.Tx, key string) (string, bool, error) {
	return billing.EntitlementKind(ctx, tx, key)
}

func (a adminBillingAdapter) UpdateEntitlementActiveTx(ctx context.Context, tx pgx.Tx, key string, active bool) error {
	return billing.SetEntitlementActiveTx(ctx, tx, key, active)
}

func (a adminBillingAdapter) UpdateEntitlementUsageMetaTx(ctx context.Context, tx pgx.Tx, key string, period *string, active *bool) error {
	return billing.UpdateEntitlementUsageMetaTx(ctx, tx, key, period, active)
}

func (a adminBillingAdapter) PlanFeatureSnapshotTx(ctx context.Context, tx pgx.Tx, key string) (json.RawMessage, error) {
	return billing.PlanFeatureSnapshotTx(ctx, tx, key)
}

func (a adminBillingAdapter) UsageLimitSnapshotTx(ctx context.Context, tx pgx.Tx, key string) (json.RawMessage, error) {
	return billing.UsageLimitSnapshotTx(ctx, tx, key)
}

func (a adminBillingAdapter) WritePlanOrOfferGrantCellTx(ctx context.Context, tx pgx.Tx, sourceKind, sourceID, key string, deleteCell bool, amount any) (bool, error) {
	return billing.WritePlanOrOfferGrantCellTx(ctx, tx, sourceKind, sourceID, key, deleteCell, amount)
}

func (a adminBillingAdapter) SyncPlanCatalogFeatureTx(ctx context.Context, tx pgx.Tx, planID, key string, included bool) error {
	return billing.SyncPlanCatalogFeatureTx(ctx, tx, planID, key, included)
}

func (a adminBillingAdapter) PaidPlansMissingFreeFeature(ctx context.Context, tx pgx.Tx, key string) ([]string, error) {
	return billing.PaidPlansMissingFreeFeature(ctx, tx, key)
}

func (a adminBillingAdapter) PaidPlansBelowFreeAllowance(ctx context.Context, tx pgx.Tx, key string, unlimitedRank int) ([]string, error) {
	return billing.PaidPlansBelowFreeAllowance(ctx, tx, key, unlimitedRank)
}

func (a adminBillingAdapter) FreePlanRuleAmount(ctx context.Context, entitlementKey string) (int, error) {
	return billing.FreePlanRuleAmount(ctx, a.db.Pool(), entitlementKey)
}

func (a adminBillingAdapter) UpsertPaywallTx(ctx context.Context, tx pgx.Tx, body entitlementkit.Paywall) (int64, json.RawMessage, json.RawMessage, error) {
	return billing.UpsertPaywallTx(ctx, tx, body)
}

func (a adminBillingAdapter) DeletePaywallTx(ctx context.Context, tx pgx.Tx, id int64) (json.RawMessage, error) {
	return billing.DeletePaywallTx(ctx, tx, id)
}

func (a adminBillingAdapter) ListContentPaywalls(ctx context.Context) ([]admin.H1ContentPaywallRow, error) {
	rows, err := billing.ListContentPaywalls(ctx, a.db.Pool())
	if err != nil {
		return nil, err
	}
	out := make([]admin.H1ContentPaywallRow, len(rows))
	for i, r := range rows {
		out[i] = admin.H1ContentPaywallRow{RefType: r.RefType, RefID: r.RefID, Entitlement: r.Entitlement, Offer: r.Offer, Preview: r.Preview}
	}
	return out, nil
}

func (a adminBillingAdapter) LockContentPaywallsTx(ctx context.Context, tx pgx.Tx, courseIDs, problemIDs []string) ([]admin.H1ContentPaywallRow, error) {
	rows, err := billing.LockContentPaywallsTx(ctx, tx, courseIDs, problemIDs)
	if err != nil {
		return nil, err
	}
	out := make([]admin.H1ContentPaywallRow, len(rows))
	for i, r := range rows {
		out[i] = admin.H1ContentPaywallRow{RefType: r.RefType, RefID: r.RefID, Entitlement: r.Entitlement, Offer: r.Offer, Preview: r.Preview}
	}
	return out, nil
}

func (a adminBillingAdapter) InsertPlanPaywallNoConflictTx(ctx context.Context, tx pgx.Tx, refType, refID, entitlement string) (bool, admin.H1ContentPaywallRow, error) {
	ok, r, err := billing.InsertPlanPaywallNoConflictTx(ctx, tx, refType, refID, entitlement)
	return ok, admin.H1ContentPaywallRow{RefType: r.RefType, RefID: r.RefID, Entitlement: r.Entitlement, Offer: r.Offer, Preview: r.Preview}, err
}

func (a adminBillingAdapter) DeletePlanPaywallIfExactTx(ctx context.Context, tx pgx.Tx, refType, refID, entitlement string) (bool, error) {
	return billing.DeletePlanPaywallIfExactTx(ctx, tx, refType, refID, entitlement)
}

func toH1PromoCodeRow(r billing.AdminPromoCodeRow) admin.H1PromoCodeRow {
	return admin.H1PromoCodeRow{
		ID: r.ID, Code: r.Code, Description: r.Description, TrialDays: r.TrialDays,
		PlanIDs: r.PlanIDs, Intervals: r.Intervals, NewCustomersOnly: r.NewCustomersOnly,
		MaxRedemptions: r.MaxRedemptions, PerCustomerLimit: r.PerCustomerLimit,
		StartsAt: r.StartsAt, ExpiresAt: r.ExpiresAt, Active: r.Active, Campaign: r.Campaign,
		CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt, ArchivedAt: r.ArchivedAt, CreatedByID: r.CreatedByID,
		Started: r.Started, Trialing: r.Trialing, Converted: r.Converted, Canceled: r.Canceled, Expired: r.Expired, Held: r.Held,
	}
}

func (a adminBillingAdapter) GetAdminPromoCode(ctx context.Context, q interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}, id string) (admin.H1PromoCodeRow, bool, error) {
	r, ok, err := billing.GetAdminPromoCode(ctx, q.(billing.AdminQueryer), id)
	return toH1PromoCodeRow(r), ok, err
}

func (a adminBillingAdapter) ListAdminPromoCodes(ctx context.Context, searchText, likePattern string, limit int) ([]admin.H1PromoCodeRow, error) {
	rows, err := billing.ListAdminPromoCodes(ctx, a.db.Pool(), searchText, likePattern, limit)
	if err != nil {
		return nil, err
	}
	out := make([]admin.H1PromoCodeRow, len(rows))
	for i, r := range rows {
		out[i] = toH1PromoCodeRow(r)
	}
	return out, nil
}

func (a adminBillingAdapter) FindPromoIDByOperationRef(ctx context.Context, ref string) (string, bool, error) {
	return billing.FindPromoIDByOperationRef(ctx, a.db.Pool(), ref)
}

func (a adminBillingAdapter) InsertPromoCodeTx(ctx context.Context, tx pgx.Tx, s admin.H1PromoCodeSpec, actorID string, opRef *string) (string, error) {
	return billing.InsertPromoCodeTx(ctx, tx, billing.AdminPromoCodeSpec{
		Code: s.Code, Description: s.Description, TrialDays: s.TrialDays, PlanIDs: s.PlanIDs,
		Intervals: s.Intervals, NewCustomersOnly: s.NewCustomersOnly, MaxRedemptions: s.MaxRedemptions,
		PerCustomerLimit: s.PerCustomerLimit, StartsAt: s.StartsAt, ExpiresAt: s.ExpiresAt,
		Active: s.Active, Campaign: s.Campaign,
	}, actorID, opRef)
}

func (a adminBillingAdapter) LockPromoCodeForUpdate(ctx context.Context, tx pgx.Tx, id string) (admin.H1PromoCodeSpec, bool, error) {
	s, ok, err := billing.LockPromoCodeForUpdate(ctx, tx, id)
	return admin.H1PromoCodeSpec{
		Code: s.Code, Description: s.Description, TrialDays: s.TrialDays, PlanIDs: s.PlanIDs,
		Intervals: s.Intervals, NewCustomersOnly: s.NewCustomersOnly, MaxRedemptions: s.MaxRedemptions,
		PerCustomerLimit: s.PerCustomerLimit, StartsAt: s.StartsAt, ExpiresAt: s.ExpiresAt,
		Active: s.Active, Campaign: s.Campaign,
	}, ok, err
}

func (a adminBillingAdapter) UpdatePromoCodeTx(ctx context.Context, tx pgx.Tx, id string, s admin.H1PromoCodeSpec) error {
	return billing.UpdatePromoCodeTx(ctx, tx, id, billing.AdminPromoCodeSpec{
		Code: s.Code, Description: s.Description, TrialDays: s.TrialDays, PlanIDs: s.PlanIDs,
		Intervals: s.Intervals, NewCustomersOnly: s.NewCustomersOnly, MaxRedemptions: s.MaxRedemptions,
		PerCustomerLimit: s.PerCustomerLimit, StartsAt: s.StartsAt, ExpiresAt: s.ExpiresAt,
		Active: s.Active, Campaign: s.Campaign,
	})
}

func (a adminBillingAdapter) UpdatePromoCodeArchivedTx(ctx context.Context, tx pgx.Tx, id string, archive bool) (string, bool, error) {
	return billing.SetPromoCodeArchivedTx(ctx, tx, id, archive)
}

func (a adminBillingAdapter) ListPromoRedemptions(ctx context.Context, id string, offset, limit int) ([]admin.H1PromoRedemptionRow, int, bool, error) {
	rows, total, exists, err := billing.ListPromoRedemptions(ctx, a.db.Pool(), id, offset, limit)
	if err != nil {
		return nil, 0, exists, err
	}
	out := make([]admin.H1PromoRedemptionRow, len(rows))
	for i, r := range rows {
		out[i] = admin.H1PromoRedemptionRow{
			ID: r.ID, ProfileID: r.ProfileID, PlanID: r.PlanID, Interval: r.Interval,
			TrialDays: r.TrialDays, Status: r.Status, StartedAt: r.StartedAt,
			TrialStartedAt: r.TrialStartedAt, ConvertedAt: r.ConvertedAt, CanceledAt: r.CanceledAt,
			CheckoutSessionID: r.CheckoutSessionID,
		}
	}
	return out, total, exists, nil
}

func (a adminBillingAdapter) ListUserPromoRedemptions(ctx context.Context, profileID, tsFormat string, limit int) ([]admin.H1UserHistoryPromoRow, error) {
	rows, err := billing.ListUserPromoRedemptions(ctx, a.db.Pool(), profileID, tsFormat, limit)
	if err != nil {
		return nil, err
	}
	out := make([]admin.H1UserHistoryPromoRow, len(rows))
	for i, r := range rows {
		out[i] = admin.H1UserHistoryPromoRow{
			Code: r.Code, PlanID: r.PlanID, Interval: r.Interval, TrialDays: r.TrialDays,
			Status: r.Status, StartedAt: r.StartedAt, ConvertedAt: r.ConvertedAt, CanceledAt: r.CanceledAt,
		}
	}
	return out, nil
}

func (a adminBillingAdapter) LoadPromoOverviewStats(ctx context.Context, start, now time.Time, days int) (int, int, int, int, int, []admin.H1PromoSeriesPoint, error) {
	st, tr, cv, cn, ex, series, err := billing.LoadPromoOverviewStats(ctx, a.db.Pool(), start, now, days)
	if err != nil {
		return 0, 0, 0, 0, 0, nil, err
	}
	out := make([]admin.H1PromoSeriesPoint, len(series))
	for i, p := range series {
		out[i] = admin.H1PromoSeriesPoint{Date: p.Date, Started: p.Started, Trialing: p.Trialing, Converted: p.Converted, Canceled: p.Canceled}
	}
	return st, tr, cv, cn, ex, out, nil
}

func (a adminBillingAdapter) ListActiveCycleMonthlyCents(ctx context.Context) (map[admin.H1CyclePriceKey]int, error) {
	rows, err := billing.ListActiveCycleMonthlyCents(ctx, a.db.Pool())
	if err != nil {
		return nil, err
	}
	out := make(map[admin.H1CyclePriceKey]int, len(rows))
	for k, v := range rows {
		out[admin.H1CyclePriceKey{PlanID: k.PlanID, Interval: k.Interval, PriceBook: k.PriceBook}] = v
	}
	return out, nil
}

func (a adminBillingAdapter) InsertSubscriptionEventTx(ctx context.Context, tx pgx.Tx, profileID, status, prevStatus, planID, prevPlan, subID string) error {
	return billing.InsertSubscriptionEventTx(ctx, tx, profileID, status, prevStatus, planID, prevPlan, subID)
}

func (a adminBillingAdapter) ListRefundLedger(ctx context.Context, whereSQL string, args []any, tsFormat string, offset, limit int) ([]admin.H1RefundLedgerRow, []admin.H1RefundCurrencyTotal, int, error) {
	rows, totals, total, err := billing.ListRefundLedger(ctx, a.db.Pool(), whereSQL, args, tsFormat, offset, limit)
	if err != nil {
		return nil, nil, 0, err
	}
	outRows := make([]admin.H1RefundLedgerRow, len(rows))
	for i, r := range rows {
		outRows[i] = admin.H1RefundLedgerRow{
			ID: r.ID, ProfileID: r.ProfileID, AmountCents: r.AmountCents, Currency: r.Currency,
			Reason: r.Reason, Note: r.Note, Status: r.Status, ActorEmail: r.ActorEmail,
			StripeRefundID: r.StripeRefundID, StripeChargeID: r.StripeChargeID, CreatedAt: r.CreatedAt,
		}
	}
	outTotals := make([]admin.H1RefundCurrencyTotal, len(totals))
	for i, t := range totals {
		outTotals[i] = admin.H1RefundCurrencyTotal{Currency: t.Currency, Count: t.Count, AmountCents: t.AmountCents}
	}
	return outRows, outTotals, total, nil
}

func (a adminBillingAdapter) ListSubscriptionEvents(ctx context.Context, whereSQL string, args []any, tsFormat string, offset, limit int) ([]admin.H1SubscriptionEventRow, int, error) {
	rows, total, err := billing.ListSubscriptionEvents(ctx, a.db.Pool(), whereSQL, args, tsFormat, offset, limit)
	if err != nil {
		return nil, 0, err
	}
	return toH1SubEvents(rows), total, nil
}

func (a adminBillingAdapter) ListUserSubscriptionEvents(ctx context.Context, profileID, tsFormat string, limit int) ([]admin.H1SubscriptionEventRow, error) {
	rows, err := billing.ListUserSubscriptionEvents(ctx, a.db.Pool(), profileID, tsFormat, limit)
	if err != nil {
		return nil, err
	}
	return toH1SubEvents(rows), nil
}

func toH1SubEvents(rows []billing.AdminSubscriptionEventRow) []admin.H1SubscriptionEventRow {
	out := make([]admin.H1SubscriptionEventRow, len(rows))
	for i, r := range rows {
		out[i] = admin.H1SubscriptionEventRow{
			ID: r.ID, ProfileID: r.ProfileID, Status: r.Status, PreviousStatus: r.PreviousStatus,
			PlanID: r.PlanID, PreviousPlan: r.PreviousPlan, StripeSubscriptionID: r.StripeSubscriptionID,
			CancelReason: r.CancelReason, CancelNote: r.CancelNote, SaveOffer: r.SaveOffer, CreatedAt: r.CreatedAt,
		}
	}
	return out
}

func (a adminBillingAdapter) RecentSubscriptionEventTypes(ctx context.Context) ([]string, error) {
	return billing.RecentSubscriptionEventTypes(ctx, a.db.Pool())
}

func (a adminBillingAdapter) LatestPastDueAnchorByProfiles(ctx context.Context, profileIDs []string) (map[string]time.Time, error) {
	return billing.LatestPastDueAnchorByProfiles(ctx, a.db.Pool(), profileIDs)
}

func (a adminBillingAdapter) PayingDailyDeltas(ctx context.Context, nonTestNonAnonIDs []string, days int) (time.Time, map[string]int, error) {
	return billing.PayingDailyDeltas(ctx, a.db.Pool(), nonTestNonAnonIDs, days)
}

func (a adminBillingAdapter) HasStripeWebhookEventsTable(ctx context.Context) (bool, error) {
	return billing.HasStripeWebhookEventsTable(ctx, a.db.Pool())
}

func (a adminBillingAdapter) StripeWebhookDismissColumnsExist(ctx context.Context) (bool, error) {
	return billing.StripeWebhookDismissColumnsExist(ctx, a.db.Pool())
}

func (a adminBillingAdapter) QueryStripeWebhookMetrics(ctx context.Context, backlogMinutes int) (admin.H1WebhookMetrics, error) {
	m, err := billing.QueryStripeWebhookMetrics(ctx, a.db.Pool(), backlogMinutes)
	return admin.H1WebhookMetrics{Unprocessed: m.Unprocessed, Backlog: m.Backlog, LagSeconds: m.LagSeconds}, err
}

func (a adminBillingAdapter) ListStripeWebhookEvents(ctx context.Context, hasDismiss bool, status, likePattern string, offset, limit int) ([]admin.H1StripeWebhookRow, int, map[string]int64, error) {
	var (
		rows    []billing.AdminStripeWebhookRow
		total   int
		summary map[string]int64
	)
	err := database.WithBypassRLSTx(ctx, a.db, func(tx pgx.Tx) error {
		var qErr error
		rows, total, summary, qErr = billing.ListStripeWebhookEvents(ctx, tx, hasDismiss, status, likePattern, offset, limit)
		return qErr
	})
	if err != nil {
		return nil, 0, nil, err
	}
	out := make([]admin.H1StripeWebhookRow, len(rows))
	for i, r := range rows {
		out[i] = admin.H1StripeWebhookRow{
			EventID: r.EventID, EventType: r.EventType, Status: r.Status, Error: r.Error,
			ProcessedAt: r.ProcessedAt, DismissedAt: r.DismissedAt, DismissedBy: r.DismissedBy,
		}
	}
	return out, total, summary, nil
}

func (a adminBillingAdapter) LockStripeWebhookForUpdate(ctx context.Context, tx pgx.Tx, eventID string) (string, *time.Time, *time.Time, bool, error) {
	return billing.LockStripeWebhookForUpdate(ctx, tx, eventID)
}

func (a adminBillingAdapter) DismissStripeWebhookTx(ctx context.Context, tx pgx.Tx, eventID string, actorID any) (admin.H1StripeWebhookRow, error) {
	r, err := billing.DismissStripeWebhookTx(ctx, tx, eventID, actorID)
	return admin.H1StripeWebhookRow{
		EventID: r.EventID, EventType: r.EventType, Status: r.Status, Error: r.Error,
		ProcessedAt: r.ProcessedAt, DismissedAt: r.DismissedAt, DismissedBy: r.DismissedBy,
	}, err
}

func (a adminBillingAdapter) HasEverPaidSubscriptionEvent(ctx context.Context, tx pgx.Tx, profileID string) (bool, error) {
	return billing.HasEverPaidSubscriptionEvent(ctx, tx, profileID)
}

func (a adminBillingAdapter) ConvertedReferralClaimProfileIDs(ctx context.Context, claimantIDs []string, claimTimes []time.Time) (map[string]bool, error) {
	return billing.ConvertedReferralClaimProfileIDs(ctx, a.db.Pool(), claimantIDs, claimTimes)
}

func (a adminBillingAdapter) QueryFunnelBillingStats(ctx context.Context, signupIDs []string, signupTimes []time.Time, nonTestNonAnonIDs []string, since time.Time) (admin.H1FunnelBillingStats, error) {
	s, err := billing.QueryFunnelBillingStats(ctx, a.db.Pool(), signupIDs, signupTimes, nonTestNonAnonIDs, since)
	return admin.H1FunnelBillingStats{
		CheckoutStarted: s.CheckoutStarted, Purchased: s.Purchased,
		PayingAtStart: s.PayingAtStart, Canceled: s.Canceled, CancelReasons: s.CancelReasons,
	}, err
}

func (a adminBillingAdapter) CountConvertedPaidSince(ctx context.Context, profileIDs []string, since time.Time) (int, error) {
	return billing.CountConvertedPaidSince(ctx, a.db.Pool(), profileIDs, since)
}

func (a adminBillingAdapter) ProEventTimesByProfiles(ctx context.Context, profileIDs []string) (map[string][]time.Time, error) {
	return billing.ProEventTimesByProfiles(ctx, a.db.Pool(), profileIDs)
}

func (a adminBillingAdapter) QueryOpsTrialStats(ctx context.Context, nonTestIDs []string) (admin.H1OpsTrialStats, error) {
	s, err := billing.QueryOpsTrialStats(ctx, a.db.Pool(), nonTestIDs)
	return admin.H1OpsTrialStats{Canceled30d: s.Canceled30d, TrialsSettled: s.TrialsSettled, TrialsConverted: s.TrialsConverted}, err
}

func (a adminBillingAdapter) QueryDailyBillingActivity(ctx context.Context, start, end time.Time, testProfileIDs []string) (admin.H1DailyBillingActivity, error) {
	s, err := billing.QueryDailyBillingActivity(ctx, a.db.Pool(), start, end, testProfileIDs)
	return admin.H1DailyBillingActivity{
		NewTrials: s.NewTrials, TrialConversions: s.TrialConversions, Cancellations: s.Cancellations,
		RefundCount: s.RefundCount, RefundAmountCents: s.RefundAmountCents, NonUSDRefundCount: s.NonUSDRefundCount,
	}, err
}
