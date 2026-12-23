package engagement

import (
	"context"
	"fmt"
)

type engagementEmailCategory struct {
	Category     string `json:"category"`
	Subscribers  int    `json:"subscribers"`
	OptIns       int    `json:"optIns"`
	OptOuts      int    `json:"optOuts"`
	Unsubscribes int    `json:"unsubscribes"`
	Delivered    int    `json:"delivered"`
	Failed       int    `json:"failed"`
	Suppressed   int    `json:"suppressed"`
}

type engagementEmailMetrics struct {
	EligibleAccounts int                       `json:"eligibleAccounts"`
	Categories       []engagementEmailCategory `json:"categories"`
}

func (h *Handler) queryEngagementEmailMetrics(ctx context.Context, w engagementWindow) (engagementEmailMetrics, error) {
	out := engagementEmailMetrics{Categories: []engagementEmailCategory{
		{Category: "product_updates"},
		{Category: "progress_summary"},
		{Category: "review_digest"},
	}}
	if err := h.requirePort("profiles", h.ports.Profiles != nil); err != nil {
		return out, err
	}
	if err := h.requirePort("auth", h.ports.Auth != nil); err != nil {
		return out, err
	}
	if err := h.requirePort("reminders", h.ports.Reminders != nil); err != nil {
		return out, err
	}
	if err := h.requirePort("outbox", h.ports.Outbox != nil); err != nil {
		return out, err
	}
	accounts, err := h.ports.Profiles.ListEmailAccountsForMetrics(ctx)
	if err != nil {
		return out, fmt.Errorf("email eligible accounts: %w", err)
	}
	var unverifiedIDs, unverifiedEmails []string
	for _, a := range accounts {
		if !a.EmailVerified {
			unverifiedIDs = append(unverifiedIDs, a.ID)
			unverifiedEmails = append(unverifiedEmails, a.Email)
		}
	}
	verifiedByAuth, err := h.ports.Auth.VerifiedEmailIdentitiesByPairs(ctx, unverifiedIDs, unverifiedEmails)
	if err != nil {
		return out, fmt.Errorf("email verified identities: %w", err)
	}
	eligibleIDs := make([]string, 0, len(accounts))
	for _, a := range accounts {
		if a.EmailVerified || verifiedByAuth[a.ID] {
			eligibleIDs = append(eligibleIDs, a.ID)
		}
	}
	out.EligibleAccounts = len(eligibleIDs)

	productUpdates, progressSummary, reviewDigest, err := h.ports.Reminders.CountEmailSubscribers(ctx, eligibleIDs)
	if err != nil {
		return out, fmt.Errorf("email subscribers: %w", err)
	}
	out.Categories[0].Subscribers = productUpdates
	out.Categories[1].Subscribers = progressSummary
	out.Categories[2].Subscribers = reviewDigest

	transitions, err := h.ports.Reminders.ListPreferenceTransitions(ctx, w.From, w.To)
	if err != nil {
		return out, fmt.Errorf("email preference transitions: %w", err)
	}
	idSet := map[string]bool{}
	for _, tr := range transitions {
		idSet[tr.ProfileID] = true
	}
	meta, err := h.loadProfileMetaMap(ctx, idSet)
	if err != nil {
		return out, fmt.Errorf("email transition profiles: %w", err)
	}
	for _, tr := range transitions {
		m, ok := meta[tr.ProfileID]
		if !ok || m.IsAnonymous || m.IsTest {
			continue
		}
		for i := range out.Categories {
			if out.Categories[i].Category == tr.Category {
				out.Categories[i].OptIns += tr.OptIns
				out.Categories[i].OptOuts += tr.OptOuts
				out.Categories[i].Unsubscribes += tr.Unsubscribes
			}
		}
	}

	delivery, err := h.ports.Outbox.DeliveryMetricsByEvent(
		ctx,
		[]string{"product_updates", "progress_summary", "review_digest"},
		w.From, w.To,
	)
	if err != nil {
		return out, fmt.Errorf("email delivery metrics: %w", err)
	}
	for i := range out.Categories {
		if m, ok := delivery[out.Categories[i].Category]; ok {
			out.Categories[i].Delivered = m.Delivered
			out.Categories[i].Failed = m.Failed
			out.Categories[i].Suppressed = m.Suppressed
		}
	}
	return out, nil
}
