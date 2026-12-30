package admin

import (
	"context"
	"fmt"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"

	billing "github.com/LinearBits/linear-bits/internal/platform/billingkit"
)

func toPromoCodeRow(r H1PromoCodeRow, createdByEmail *string, now time.Time) promoCodeRow {
	out := promoCodeRow{
		ID: r.ID, Code: r.Code, Description: r.Description, TrialDays: r.TrialDays,
		PlanIDs: r.PlanIDs, Intervals: r.Intervals, NewCustomersOnly: r.NewCustomersOnly,
		MaxRedemptions: r.MaxRedemptions, PerCustomerLimit: r.PerCustomerLimit,
		Active: r.Active, Campaign: r.Campaign, CreatedByEmail: createdByEmail,
	}
	if out.PlanIDs == nil {
		out.PlanIDs = []string{}
	}
	if out.Intervals == nil {
		out.Intervals = []string{}
	}
	out.StartsAt, out.ExpiresAt, out.ArchivedAt = rfc3339Ptr(r.StartsAt), rfc3339Ptr(r.ExpiresAt), rfc3339Ptr(r.ArchivedAt)
	out.CreatedAt = r.CreatedAt.UTC().Format(time.RFC3339)
	out.UpdatedAt = r.UpdatedAt.UTC().Format(time.RFC3339)
	out.Status = promoCodeStatus(r.ArchivedAt != nil, out.Active, r.StartsAt, r.ExpiresAt, out.MaxRedemptions, r.Held, now)
	out.Stats = newPromoStats(r.Started, r.Trialing, r.Converted, r.Canceled, r.Expired)
	out.SharePath = billing.PromoSharePath(out.Code)
	return out
}

func (h *Handler) loadPromoCode(ctx context.Context, q compRowQueryer, id string) (promoCodeRow, error) {
	r, found, err := h.h1.Billing.GetAdminPromoCode(ctx, q, id)
	if err != nil {
		return promoCodeRow{}, err
	}
	if !found {
		return promoCodeRow{}, errPromoNotFound
	}
	var email *string
	if r.CreatedByID != nil && *r.CreatedByID != "" {
		if summaries, sErr := h.h1.Profiles.ProfileSummariesByIDs(ctx, h.db.Pool(), []string{*r.CreatedByID}); sErr == nil {
			if s, ok := summaries[*r.CreatedByID]; ok && s.Email != "" {
				e := s.Email
				email = &e
			}
		}
	}
	return toPromoCodeRow(r, email, time.Now().UTC()), nil
}

func (h *Handler) requirePromoPlans(ctx context.Context, tx pgx.Tx, planIDs []string) error {
	known, err := h.h1.Billing.KnownPlanIDs(ctx, tx, planIDs)
	if err != nil {
		return err
	}
	for _, id := range planIDs {
		if !slices.Contains(known, id) {
			return fmt.Errorf("%w: %s", errPromoUnknownPlans, id)
		}
	}
	return nil
}
