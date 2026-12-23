package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

var (
	errPromoScanFailed   = errors.New("promo scan failed")
	errPromoLookupFailed = errors.New("promo lookup failed")
	errPromoAuditFailed  = errors.New("promo audit failed")
	errPromoUpdateFailed = errors.New("promo update failed")
	errPromoInputInvalid = errors.New("promo input invalid")
)

func toH1PromoCodeSpec(s promoCodeSpec) H1PromoCodeSpec {
	return H1PromoCodeSpec{
		Code: s.Code, Description: s.Description, TrialDays: s.TrialDays, PlanIDs: s.PlanIDs,
		Intervals: s.Intervals, NewCustomersOnly: s.NewCustomersOnly, MaxRedemptions: s.MaxRedemptions,
		PerCustomerLimit: s.PerCustomerLimit, StartsAt: s.StartsAt, ExpiresAt: s.ExpiresAt,
		Active: s.Active, Campaign: s.Campaign,
	}
}

func (h *Handler) listPromoCodes(ctx context.Context, q, status string) ([]promoCodeRow, error) {
	rows, err := h.h1.Billing.ListAdminPromoCodes(ctx, q, likeContains(q), promoListCap)
	if err != nil {
		return nil, err
	}
	idSet := map[string]struct{}{}
	for _, r := range rows {
		if r.CreatedByID != nil && *r.CreatedByID != "" {
			idSet[*r.CreatedByID] = struct{}{}
		}
	}
	var profiles map[string]H1ProfileSummary
	if len(idSet) > 0 {
		ids := make([]string, 0, len(idSet))
		for id := range idSet {
			ids = append(ids, id)
		}
		profiles, err = h.h1.Profiles.ProfileSummariesByIDs(ctx, h.db.Pool(), ids)
		if err != nil {
			return nil, err
		}
	}
	now := time.Now().UTC()
	items := make([]promoCodeRow, 0, len(rows))
	for _, r := range rows {
		var email *string
		if r.CreatedByID != nil && *r.CreatedByID != "" {
			if s, ok := profiles[*r.CreatedByID]; ok && s.Email != "" {
				e := s.Email
				email = &e
			}
		}
		row := toPromoCodeRow(r, email, now)
		if status != "" && status != "all" && row.Status != status {
			continue
		}
		items = append(items, row)
	}
	return items, nil
}

func (h *Handler) findPromoIDByOperationRef(ctx context.Context, ref string) (string, bool, error) {
	return h.h1.Billing.FindPromoIDByOperationRef(ctx, ref)
}

func (h *Handler) insertPromoCode(ctx context.Context, actor *identitykit.Profile, meta audit.RequestMeta, spec promoCodeSpec, ref string) (string, error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return "", err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := h.requirePromoPlans(ctx, tx, spec.PlanIDs); err != nil {
		return "", err
	}
	var opRef *string
	if r, ok := nullableRef(ref).(string); ok && r != "" {
		opRef = &r
	}
	id, err := h.h1.Billing.InsertPromoCodeTx(ctx, tx, toH1PromoCodeSpec(spec), actor.ID, opRef)
	if err != nil {
		if database.IsUniqueViolation(err) {
			return "", errPromoCodeExists
		}
		return "", err
	}
	if err := insertAuditWithMeta(ctx, tx, actor, meta, auditEntry{
		Action: auditPromoCreate, Resource: promoAuditResource, RecordID: id,
		Summary: fmt.Sprintf("Created promo code %s (%s)", spec.Code, promoTrialLabel(spec.TrialDays)),
		After:   promoSpecJSON(spec),
	}); err != nil {
		return "", err
	}
	return id, tx.Commit(ctx)
}

func (h *Handler) patchPromoCodeTx(
	ctx context.Context,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
	id string,
	raw map[string]json.RawMessage,
) error {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return errors.Join(errPromoUpdateFailed, err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	b, found, err := h.h1.Billing.LockPromoCodeForUpdate(ctx, tx, id)
	if err != nil {
		return errors.Join(errPromoLookupFailed, err)
	}
	if !found {
		return errPromoNotFound
	}
	before := promoCodeSpec{
		Code: b.Code, Description: b.Description, TrialDays: b.TrialDays, PlanIDs: b.PlanIDs,
		Intervals: b.Intervals, NewCustomersOnly: b.NewCustomersOnly, MaxRedemptions: b.MaxRedemptions,
		PerCustomerLimit: b.PerCustomerLimit, StartsAt: b.StartsAt, ExpiresAt: b.ExpiresAt,
		Active: b.Active, Campaign: b.Campaign,
	}
	after := before
	after.PlanIDs = slices.Clone(before.PlanIDs)
	after.Intervals = slices.Clone(before.Intervals)
	if err := applyPromoCodeInput(&after, raw, false); err != nil {
		return errors.Join(errPromoInputInvalid, err)
	}
	if err := normalizePromoCodeSpec(&after); err != nil {
		return errors.Join(errPromoInputInvalid, err)
	}
	if err := h.requirePromoPlans(ctx, tx, after.PlanIDs); err != nil {
		if errors.Is(err, errPromoUnknownPlans) {
			return errors.Join(errPromoInputInvalid, err)
		}
		return errors.Join(errPromoLookupFailed, err)
	}
	if err := h.h1.Billing.UpdatePromoCodeTx(ctx, tx, id, toH1PromoCodeSpec(after)); err != nil {
		return errors.Join(errPromoUpdateFailed, err)
	}
	if err := insertAuditWithMeta(ctx, tx, actor, meta, auditEntry{
		Action: auditPromoUpdate, Resource: promoAuditResource, RecordID: id,
		Summary: fmt.Sprintf("Updated promo code %s", before.Code),
		Before:  promoSpecJSON(before), After: promoSpecJSON(after),
	}); err != nil {
		return errors.Join(errPromoAuditFailed, err)
	}
	if err := tx.Commit(ctx); err != nil {
		return errors.Join(errPromoUpdateFailed, err)
	}
	return nil
}

func (h *Handler) setPromoCodeArchivedTx(
	ctx context.Context,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
	id string,
	archive bool,
) error {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return errors.Join(errPromoUpdateFailed, err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	code, changed, err := h.h1.Billing.UpdatePromoCodeArchivedTx(ctx, tx, id, archive)
	if err != nil {
		return errors.Join(errPromoUpdateFailed, err)
	}
	if !changed {
		return nil
	}
	action, verb := auditPromoArchive, "Archived"
	if !archive {
		action, verb = auditPromoRestore, "Restored"
	}
	if err := insertAuditWithMeta(ctx, tx, actor, meta, auditEntry{
		Action: action, Resource: promoAuditResource, RecordID: id,
		Summary: fmt.Sprintf("%s promo code %s", verb, code),
	}); err != nil {
		return errors.Join(errPromoAuditFailed, err)
	}
	if err := tx.Commit(ctx); err != nil {
		return errors.Join(errPromoUpdateFailed, err)
	}
	return nil
}

func (h *Handler) listPromoRedemptions(ctx context.Context, id string, start, end int) ([]promoRedemptionRow, int, error) {
	rows, total, exists, err := h.h1.Billing.ListPromoRedemptions(ctx, id, start, end-start)
	if err != nil {
		return nil, 0, err
	}
	if !exists {
		return nil, 0, errPromoNotFound
	}
	idSet := map[string]struct{}{}
	for _, r := range rows {
		if r.ProfileID != "" {
			idSet[r.ProfileID] = struct{}{}
		}
	}
	var profiles map[string]H1ProfileSummary
	if len(idSet) > 0 {
		ids := make([]string, 0, len(idSet))
		for pid := range idSet {
			ids = append(ids, pid)
		}
		profiles, err = h.h1.Profiles.ProfileSummariesByIDs(ctx, h.db.Pool(), ids)
		if err != nil {
			return nil, 0, err
		}
	}
	items := make([]promoRedemptionRow, len(rows))
	for i, r := range rows {
		var email *string
		if s, ok := profiles[r.ProfileID]; ok && s.Email != "" {
			e := s.Email
			email = &e
		}
		pid := r.ProfileID
		items[i] = promoRedemptionRow{
			ID: r.ID, ProfileID: &pid, Email: email, PlanID: r.PlanID,
			Interval: r.Interval, TrialDays: r.TrialDays, Status: r.Status,
			StartedAt: r.StartedAt.UTC().Format(time.RFC3339),
			TrialStartedAt: rfc3339Ptr(r.TrialStartedAt),
			ConvertedAt:    rfc3339Ptr(r.ConvertedAt),
			CanceledAt:     rfc3339Ptr(r.CanceledAt),
			CheckoutSessionID: r.CheckoutSessionID,
		}
	}
	return items, total, nil
}

func (h *Handler) loadPromoOverview(ctx context.Context, start, now time.Time, days int) (promoStats, []promoSeriesPoint, error) {
	started, trialing, converted, canceled, expired, rawSeries, err := h.h1.Billing.LoadPromoOverviewStats(ctx, start, now, days)
	if err != nil {
		return promoStats{}, nil, err
	}
	series := make([]promoSeriesPoint, len(rawSeries))
	for i, p := range rawSeries {
		series[i] = promoSeriesPoint{Date: p.Date, Started: p.Started, Trialing: p.Trialing, Converted: p.Converted, Canceled: p.Canceled}
	}
	return newPromoStats(started, trialing, converted, canceled, expired), series, nil
}
