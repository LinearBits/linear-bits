package admin

import (
	"context"
	"math"
	"sort"
	"strings"
	"time"
)

func (h *Handler) hydrateProfileIDs(ctx context.Context, ids []string) (map[string]H1ProfileSummary, error) {
	uniq := map[string]struct{}{}
	for _, id := range ids {
		if id != "" {
			uniq[id] = struct{}{}
		}
	}
	if len(uniq) == 0 {
		return map[string]H1ProfileSummary{}, nil
	}
	dedup := make([]string, 0, len(uniq))
	for id := range uniq {
		dedup = append(dedup, id)
	}
	return h.h1.Profiles.ProfileSummariesByIDs(ctx, h.db.Pool(), dedup)
}

func (h *Handler) expandLedgerProfileSearch(ctx context.Context, f *ledgerFilter, col, rawQuery string) error {
	q := strings.TrimSpace(rawQuery)
	if q == "" || len(f.where) == 0 {
		return nil
	}
	if h.h1.Profiles == nil {
		return errH1PortsUnavailable
	}
	ids, err := h.h1.Profiles.SearchProfileIDs(ctx, likeContains(q))
	if err != nil {
		return err
	}
	if len(ids) == 0 {
		return nil
	}
	ph := f.arg(ids)
	last := len(f.where) - 1
	f.where[last] = "(" + f.where[last] + " or " + col + "::text = any(" + ph + "::text[]))"
	return nil
}

func (h *Handler) queryRefundLedger(
	ctx context.Context,
	f ledgerFilter,
	searchQuery string,
	start, end int,
) ([]refundLedgerRow, []refundCurrencyTotal, int, error) {
	if h.h1.Billing == nil || h.h1.Profiles == nil {
		return nil, nil, 0, errH1PortsUnavailable
	}
	if err := h.expandLedgerProfileSearch(ctx, &f, "r.profile_id", searchQuery); err != nil {
		return nil, nil, 0, err
	}
	rows, totalsRaw, total, err := h.h1.Billing.ListRefundLedger(ctx, f.sql(), f.args, ledgerTimestamp, start, end-start)
	if err != nil {
		return nil, nil, 0, err
	}
	pids := make([]string, 0, len(rows))
	for _, r := range rows {
		pids = append(pids, r.ProfileID)
	}
	profiles, err := h.hydrateProfileIDs(ctx, pids)
	if err != nil {
		return nil, nil, 0, err
	}
	out := make([]refundLedgerRow, len(rows))
	for i, r := range rows {
		s := profiles[r.ProfileID]
		out[i] = refundLedgerRow{
			ID: r.ID, ProfileID: r.ProfileID, Email: s.Email, DisplayName: s.DisplayName,
			AmountCents: int64(r.AmountCents), Currency: r.Currency, Reason: r.Reason, Note: r.Note,
			Status: r.Status, ActorEmail: r.ActorEmail, StripeRefundID: r.StripeRefundID,
			StripeChargeID: r.StripeChargeID, CreatedAt: r.CreatedAt,
		}
	}
	totals := make([]refundCurrencyTotal, len(totalsRaw))
	for i, t := range totalsRaw {
		totals[i] = refundCurrencyTotal{Currency: t.Currency, Count: t.Count, AmountCents: t.AmountCents}
	}
	return out, totals, total, nil
}

func (h *Handler) querySubscriptionEventFeed(
	ctx context.Context,
	f ledgerFilter,
	searchQuery string,
	start, end int,
) ([]subscriptionEventRow, int, error) {
	if h.h1.Billing == nil || h.h1.Profiles == nil {
		return nil, 0, errH1PortsUnavailable
	}
	if err := h.expandLedgerProfileSearch(ctx, &f, "e.profile_id", searchQuery); err != nil {
		return nil, 0, err
	}
	rows, total, err := h.h1.Billing.ListSubscriptionEvents(ctx, f.sql(), f.args, ledgerTimestamp, start, end-start)
	if err != nil {
		return nil, 0, err
	}
	pids := make([]string, 0, len(rows))
	for _, r := range rows {
		pids = append(pids, r.ProfileID)
	}
	profiles, err := h.hydrateProfileIDs(ctx, pids)
	if err != nil {
		return nil, 0, err
	}
	out := make([]subscriptionEventRow, len(rows))
	for i, r := range rows {
		s := profiles[r.ProfileID]
		out[i] = subscriptionEventRow{
			ID: r.ID, ProfileID: r.ProfileID, Email: s.Email, DisplayName: s.DisplayName,
			Status: r.Status, PreviousStatus: r.PreviousStatus, PlanID: r.PlanID,
			PreviousPlan: r.PreviousPlan, StripeSubscriptionID: r.StripeSubscriptionID,
			CancelReason: r.CancelReason, CancelNote: r.CancelNote, SaveOffer: r.SaveOffer,
			CreatedAt: r.CreatedAt,
		}
	}
	return out, total, nil
}

func (h *Handler) recentEventTypes(ctx context.Context) ([]string, error) {
	if h.h1.Billing == nil {
		return nil, errH1PortsUnavailable
	}
	return h.h1.Billing.RecentSubscriptionEventTypes(ctx)
}

func (h *Handler) queryPastDueQueue(ctx context.Context, start, end int) ([]pastDueRow, int, error) {
	if h.h1.Profiles == nil || h.h1.Billing == nil {
		return nil, 0, errH1PortsUnavailable
	}
	profiles, err := h.h1.Profiles.ListPastDueProfiles(ctx)
	if err != nil {
		return nil, 0, err
	}
	total := len(profiles)
	if total == 0 {
		return []pastDueRow{}, 0, nil
	}
	ids := make([]string, len(profiles))
	for i, p := range profiles {
		ids[i] = p.ID
	}
	anchors, err := h.h1.Billing.LatestPastDueAnchorByProfiles(ctx, ids)
	if err != nil {
		return nil, 0, err
	}
	now := time.Now().UTC()
	type anchored struct {
		p      H1ProfileSummary
		anchor *time.Time
	}
	items := make([]anchored, len(profiles))
	for i, p := range profiles {
		var a *time.Time
		switch {
		case p.PastDueSince != nil:
			t := *p.PastDueSince
			a = &t
		case !anchors[p.ID].IsZero():
			t := anchors[p.ID]
			a = &t
		case p.CurrentPeriodEnd != nil:
			t := *p.CurrentPeriodEnd
			a = &t
		}
		items[i] = anchored{p: p, anchor: a}
	}
	sort.Slice(items, func(i, j int) bool {
		ai, aj := items[i].anchor, items[j].anchor
		switch {
		case ai == nil && aj != nil:
			return false
		case ai != nil && aj == nil:
			return true
		case ai != nil && aj != nil && !ai.Equal(*aj):
			return ai.Before(*aj)
		default:
			return items[i].p.ID < items[j].p.ID
		}
	})
	if start >= total {
		return []pastDueRow{}, total, nil
	}
	if end > total {
		end = total
	}
	page := items[start:end]
	out := make([]pastDueRow, len(page))
	for i, it := range page {
		var periodEndStr, anchorStr *string
		daysOverdue, graceRemaining := 0, 0
		if it.p.CurrentPeriodEnd != nil {
			s := it.p.CurrentPeriodEnd.UTC().Format(time.RFC3339)
			periodEndStr = &s
		}
		if it.anchor != nil {
			s := it.anchor.UTC().Format(time.RFC3339)
			anchorStr = &s
			ov := int(math.Floor(now.Sub(*it.anchor).Seconds() / 86400))
			if ov > 0 {
				daysOverdue = ov
			}
			graceEnd := it.anchor.AddDate(0, 0, 14)
			if it.p.CurrentPeriodEnd != nil {
				graceEnd = *it.p.CurrentPeriodEnd
			}
			gr := int(math.Ceil(graceEnd.Sub(now).Seconds() / 86400))
			if gr > 0 {
				graceRemaining = gr
			}
		}
		out[i] = pastDueRow{
			ProfileID: it.p.ID, Email: it.p.Email, DisplayName: it.p.DisplayName,
			PlanID: it.p.PlanID, BillingInterval: it.p.BillingInterval,
			CurrentPeriodEnd: periodEndStr, PastDueSince: anchorStr,
			DaysOverdue: daysOverdue, GraceDaysRemaining: graceRemaining,
			HasStripeCustomer: strings.TrimSpace(it.p.StripeCustomerID) != "",
		}
	}
	return out, total, nil
}

func (h *Handler) queryPayingSeriesData(ctx context.Context, days int) (time.Time, int, map[string]int, error) {
	if h.h1.Profiles == nil || h.h1.Billing == nil {
		return time.Time{}, 0, nil, errH1PortsUnavailable
	}
	profiles, err := h.h1.Profiles.ListProfilesForMetrics(ctx)
	if err != nil {
		return time.Time{}, 0, nil, err
	}
	nonTestNonAnon := make([]string, 0, len(profiles))
	current := 0
	for _, p := range profiles {
		if p.IsAnonymous || p.IsTest {
			continue
		}
		nonTestNonAnon = append(nonTestNonAnon, p.ID)
		if p.SubStatus == "active" {
			current++
		}
	}
	today, deltas, err := h.h1.Billing.PayingDailyDeltas(ctx, nonTestNonAnon, days)
	if err != nil {
		return time.Time{}, 0, nil, err
	}
	return today, current, deltas, nil
}
