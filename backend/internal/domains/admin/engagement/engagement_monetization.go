package engagement

import (
	"context"
	"fmt"
	"sort"
)

type engagementBreakdownItem struct {
	Key    string `json:"key"`
	Events int    `json:"events"`
	Users  int    `json:"users"`
}

type engagementMonetizationMetrics struct {
	PaywallViews       int                       `json:"paywallViews"`
	LockViews          int                       `json:"lockViews"`
	UpgradeDialogViews int                       `json:"upgradeDialogViews"`
	CheckoutStarts     int                       `json:"checkoutStarts"`
	Purchases          int                       `json:"purchases"`
	QuotaWalls         int                       `json:"quotaWalls"`
	QuotaExhausted     int                       `json:"quotaExhausted"`
	PortalOpens        int                       `json:"portalOpens"`
	ByReason           []engagementBreakdownItem `json:"byReason"`
	ByFeature          []engagementBreakdownItem `json:"byFeature"`
	ByPlan             []engagementBreakdownItem `json:"byPlan"`
}

type engagementTelemetryMetrics struct {
	EventsIngested       int                       `json:"eventsIngested"`
	DistinctEventNames   int                       `json:"distinctEventNames"`
	BySection            []engagementBreakdownItem `json:"bySection"`
	TopMonetizationSteps []engagementBreakdownItem `json:"topMonetizationSteps"`
}

type monetizationEventRow struct {
	profileID, name, outcome, feature, planAt, section string
}

func (h *Handler) queryEngagementMonetization(ctx context.Context, w engagementWindow, out *engagementReport) error {
	out.Monetization = engagementMonetizationMetrics{
		ByReason:  []engagementBreakdownItem{},
		ByFeature: []engagementBreakdownItem{},
		ByPlan:    []engagementBreakdownItem{},
	}
	out.Telemetry = engagementTelemetryMetrics{
		BySection:            []engagementBreakdownItem{},
		TopMonetizationSteps: []engagementBreakdownItem{},
	}
	patternProblemIDs, err := h.loadPatternProblemIDs(ctx, w.Pattern)
	if err != nil {
		return fmt.Errorf("engagement monetization pattern catalog: %w", err)
	}
	rows, err := h.db.Pool().Query(ctx, `
select e.profile_id::text, e.name, coalesce(e.outcome, ''), coalesce(e.feature, ''),
       coalesce(nullif(e.plan_id_at_event, ''), 'free'), coalesce(e.section, '')
from platform.product_engagement_events e
where e.created_at >= $1 and e.created_at < $2
  and ($3 = '' or e.problem_id = $3)
  and ($4 = '' or e.pattern = $4 or e.problem_id = any($6::text[]))
  and ($5 = '' or e.plan_id = $5)`,
		w.From, w.To, w.ProblemID, w.Pattern, w.PlanID, patternProblemIDs)
	if err != nil {
		return fmt.Errorf("engagement monetization summary: %w", err)
	}
	raw := []monetizationEventRow{}
	idSet := map[string]bool{}
	for rows.Next() {
		var r monetizationEventRow
		if err = rows.Scan(&r.profileID, &r.name, &r.outcome, &r.feature, &r.planAt, &r.section); err != nil {
			break
		}
		raw = append(raw, r)
		idSet[r.profileID] = true
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("engagement monetization summary: %w", err)
	}
	meta, err := h.loadProfileMetaMap(ctx, idSet)
	if err != nil {
		return fmt.Errorf("engagement monetization profiles: %w", err)
	}
	events := make([]monetizationEventRow, 0, len(raw))
	for _, r := range raw {
		if m, ok := meta[r.profileID]; ok && !m.IsTest && !m.IsAnonymous {
			events = append(events, r)
		}
	}

	distinctNames := map[string]bool{}
	monetizationEvents := []monetizationEventRow{}
	for _, e := range events {
		distinctNames[e.name] = true
		switch e.name {
		case "paywall_view":
			out.Monetization.PaywallViews++
			monetizationEvents = append(monetizationEvents, e)
		case "lock_view":
			out.Monetization.LockViews++
			monetizationEvents = append(monetizationEvents, e)
		case "upgrade_dialog_view":
			out.Monetization.UpgradeDialogViews++
			monetizationEvents = append(monetizationEvents, e)
		case "checkout_start":
			out.Monetization.CheckoutStarts++
			monetizationEvents = append(monetizationEvents, e)
		case "purchase":
			out.Monetization.Purchases++
			monetizationEvents = append(monetizationEvents, e)
		case "quota_wall_view":
			out.Monetization.QuotaWalls++
			monetizationEvents = append(monetizationEvents, e)
		case "run_quota_exhausted":
			out.Monetization.QuotaExhausted++
			monetizationEvents = append(monetizationEvents, e)
		case "billing_portal_open":
			out.Monetization.PortalOpens++
			monetizationEvents = append(monetizationEvents, e)
		case "token_spend":
			monetizationEvents = append(monetizationEvents, e)
		}
	}
	out.Telemetry.EventsIngested = len(events)
	out.Telemetry.DistinctEventNames = len(distinctNames)
	out.Monetization.ByReason = topBreakdown(monetizationEvents, func(e monetizationEventRow) string { return e.outcome }, 12)
	out.Monetization.ByFeature = topBreakdown(monetizationEvents, func(e monetizationEventRow) string { return e.feature }, 12)
	out.Monetization.ByPlan = topBreakdown(monetizationEvents, func(e monetizationEventRow) string { return e.planAt }, 8)
	out.Telemetry.BySection = topBreakdown(events, func(e monetizationEventRow) string { return e.section }, 12)
	out.Telemetry.TopMonetizationSteps = topBreakdown(monetizationEvents, func(e monetizationEventRow) string { return e.name }, 10)
	return nil
}

func topBreakdown(rows []monetizationEventRow, keyFn func(monetizationEventRow) string, limit int) []engagementBreakdownItem {
	type agg struct {
		events int
		users  map[string]bool
	}
	m := map[string]*agg{}
	for _, r := range rows {
		k := keyFn(r)
		if k == "" {
			continue
		}
		a := m[k]
		if a == nil {
			a = &agg{users: map[string]bool{}}
			m[k] = a
		}
		a.events++
		a.users[r.profileID] = true
	}
	out := make([]engagementBreakdownItem, 0, len(m))
	for k, a := range m {
		out = append(out, engagementBreakdownItem{Key: k, Events: a.events, Users: len(a.users)})
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Events != out[j].Events {
			return out[i].Events > out[j].Events
		}
		if out[i].Users != out[j].Users {
			return out[i].Users > out[j].Users
		}
		return out[i].Key < out[j].Key
	})
	if len(out) > limit {
		out = out[:limit]
	}
	return out
}
