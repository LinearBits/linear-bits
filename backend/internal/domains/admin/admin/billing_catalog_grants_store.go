package admin

import (
	"context"
	"strings"
)

func (h *Handler) listAdminGrants(
	ctx context.Context,
	whereSQL string,
	args []any,
	start, end int,
) ([]adminGrantRow, int, error) {
	rows, total, err := h.h1.Entitlements.ListAdminGrants(ctx, whereSQL, args, start, end-start)
	if err != nil {
		return nil, 0, err
	}
	if len(rows) == 0 {
		return []adminGrantRow{}, total, nil
	}
	pidSet := map[string]struct{}{}
	keySet := map[string]struct{}{}
	for _, r := range rows {
		if r.ProfileID != "" {
			pidSet[r.ProfileID] = struct{}{}
		}
		if r.EntitlementKey != "" {
			keySet[r.EntitlementKey] = struct{}{}
		}
	}
	pids := make([]string, 0, len(pidSet))
	for id := range pidSet {
		pids = append(pids, id)
	}
	keys := make([]string, 0, len(keySet))
	for k := range keySet {
		keys = append(keys, k)
	}
	profiles, err := h.h1.Profiles.ProfileSummariesByIDs(ctx, h.db.Pool(), pids)
	if err != nil {
		return nil, 0, err
	}
	kinds, err := h.h1.Billing.EntitlementKindsByKeys(ctx, keys)
	if err != nil {
		return nil, 0, err
	}
	out := make([]adminGrantRow, len(rows))
	for i, r := range rows {
		label := r.ProfileID
		if s, ok := profiles[r.ProfileID]; ok {
			if strings.TrimSpace(s.Email) != "" {
				label = s.Email
			} else if strings.TrimSpace(s.DisplayName) != "" {
				label = s.DisplayName
			}
		}
		kind := kinds[r.EntitlementKey]
		revocable := r.SourceKind == "admin" && r.RevokedAt == nil &&
			r.State == "active" && (kind != "meter" || r.HasPositiveMeterRef)
		out[i] = adminGrantRow{
			ID: r.ID, ProfileID: r.ProfileID, ProfileLabel: label,
			SourceKind: r.SourceKind, Reason: r.Reason,
			EntitlementKey: r.EntitlementKey, EntitlementKind: kind,
			ContentRefType: r.ContentRefType, ContentRefID: r.ContentRefID,
			GrantAmount: r.GrantAmount, MeterAmount: r.MeterAmount,
			StartsAt: r.StartsAt, ExpiresAt: r.ExpiresAt, RevokedAt: r.RevokedAt,
			RevocationReason: r.RevocationReason, RevokedByProfileID: r.RevokedByProfileID,
			CreatedAt: r.CreatedAt, State: r.State, Revocable: revocable,
			ReversedMeterAmount: r.ReversedMeterAmount,
		}
	}
	return out, total, nil
}
