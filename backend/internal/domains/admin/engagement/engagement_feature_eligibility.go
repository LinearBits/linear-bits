package engagement

import (
	"context"
	"fmt"
	"slices"
)

var featureEntitlements = []struct {
	name        string
	entitlement string
}{
	{"room_opened", "problem_scenes"},
	{"animation_started", "learn"},
	{"dojo_started", "games"},
	{"similarity_opened", "learn"},
	{"explanation_requested", "learn"},
	{"room_3d_activated", "problem_scenes"},
	{"collaboration_started", "canvas"},
	{"interview_started", "canvas"},
	{"schedule_viewed", "scheduling"},
	{"library_viewed", "learn"},
	{"big_o_viewed", "learn"},
	{"alphabet_viewed", "memorization"},
}

func (h *Handler) queryEngagementFeatureEligibility(ctx context.Context, w engagementWindow, out *engagementReport) error {
	if err := h.requirePort("billing", h.ports.Billing != nil); err != nil {
		return err
	}
	plans, err := h.ports.Billing.ListPlanCatalogFeatures(ctx)
	if err != nil {
		return fmt.Errorf("feature eligibility plans: %w", err)
	}
	planFeatures := make(map[string][]string, len(plans))
	for _, p := range plans {
		planFeatures[p.ID] = p.Features
	}

	rows, err := h.db.Pool().Query(ctx, `
select distinct e.profile_id::text, e.name, coalesce(nullif(e.plan_id_at_event, ''), '')
from platform.product_engagement_events e
where e.created_at >= $1 and e.created_at < $2`, w.From, w.To)
	if err != nil {
		return fmt.Errorf("feature eligibility: %w", err)
	}
	type eventRow struct {
		profileID string
		name      string
		planAt    string
	}
	events := []eventRow{}
	idSet := map[string]bool{}
	for rows.Next() {
		var r eventRow
		if err = rows.Scan(&r.profileID, &r.name, &r.planAt); err != nil {
			break
		}
		events = append(events, r)
		idSet[r.profileID] = true
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("feature eligibility: %w", err)
	}

	meta, err := h.loadProfileMetaMap(ctx, idSet)
	if err != nil {
		return fmt.Errorf("feature eligibility profiles: %w", err)
	}

	type activePair struct {
		profileID string
		name      string
		planID    string
	}
	active := make([]activePair, 0, len(events))
	for _, ev := range events {
		m, ok := meta[ev.profileID]
		if !ok || m.IsTest || m.IsAnonymous {
			continue
		}
		planID := ev.planAt
		if planID == "" {
			planID = m.PlanID
		}
		if _, exists := planFeatures[planID]; !exists {
			continue
		}
		active = append(active, activePair{profileID: ev.profileID, name: ev.name, planID: planID})
	}

	for _, f := range featureEntitlements {
		entitledPlans := map[string]bool{}
		for pid, features := range planFeatures {
			if slices.Contains(features, f.entitlement) {
				entitledPlans[pid] = true
			}
		}
		eligibleSet := map[string]bool{}
		adopterSet := map[string]bool{}
		for _, a := range active {
			if !entitledPlans[a.planID] {
				continue
			}
			eligibleSet[a.profileID] = true
			if a.name == f.name {
				adopterSet[a.profileID] = true
			}
		}
		eligible, adopters := len(eligibleSet), len(adopterSet)
		found := false
		for i := range out.Features {
			if out.Features[i].Name == f.name {
				out.Features[i].EligibleUsers = eligible
				out.Features[i].EligibleAdopters = adopters
				if out.Features[i].Action == "*" {
					found = true
				}
			}
		}
		if !found {
			out.Features = append(out.Features, engagementFeatureCount{
				Name: f.name, Action: "*", EligibleUsers: eligible, EligibleAdopters: adopters,
			})
		}
	}
	return nil
}
