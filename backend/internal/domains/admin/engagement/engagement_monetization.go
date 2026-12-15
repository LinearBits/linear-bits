package engagement

import (
	"context"
	"fmt"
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

func (h *Handler) queryBreakdown(ctx context.Context, w engagementWindow, colExpr, extraWhere string, limit int) ([]engagementBreakdownItem, error) {
	query := fmt.Sprintf(`
select %s as k, count(*)::int, count(distinct e.profile_id)::int
from public.product_engagement_events e
join public.profiles p on p.id = e.profile_id
where not p.is_test and not p.is_anonymous and e.created_at >= $1 and e.created_at < $2
  and ($3 = '' or e.problem_id = $3)
  and ($4 = '' or e.pattern = $4 or exists (select 1 from public.problem_tags pt where pt.problem_id = e.problem_id and pt.tag_id = $4))
  and ($5 = '' or e.plan_id = $5)
  %s
group by 1
having %s <> ''
order by 2 desc, 3 desc, 1
limit %d`, colExpr, extraWhere, colExpr, limit)
	rows, err := h.db.Pool().Query(ctx, query, w.From, w.To, w.ProblemID, w.Pattern, w.PlanID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]engagementBreakdownItem, 0)
	for rows.Next() {
		var item engagementBreakdownItem
		if err := rows.Scan(&item.Key, &item.Events, &item.Users); err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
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
	err := h.db.Pool().QueryRow(ctx, `
select
  count(*) filter (where e.name = 'paywall_view')::int,
  count(*) filter (where e.name = 'lock_view')::int,
  count(*) filter (where e.name = 'upgrade_dialog_view')::int,
  count(*) filter (where e.name = 'checkout_start')::int,
  count(*) filter (where e.name = 'purchase')::int,
  count(*) filter (where e.name = 'quota_wall_view')::int,
  count(*) filter (where e.name = 'run_quota_exhausted')::int,
  count(*) filter (where e.name = 'billing_portal_open')::int,
  count(*)::int,
  count(distinct e.name)::int
from public.product_engagement_events e
join public.profiles p on p.id = e.profile_id
where not p.is_test and not p.is_anonymous and e.created_at >= $1 and e.created_at < $2
  and ($3 = '' or e.problem_id = $3)
  and ($4 = '' or e.pattern = $4 or exists (select 1 from public.problem_tags pt where pt.problem_id = e.problem_id and pt.tag_id = $4))
  and ($5 = '' or e.plan_id = $5)`,
		w.From, w.To, w.ProblemID, w.Pattern, w.PlanID,
	).Scan(
		&out.Monetization.PaywallViews,
		&out.Monetization.LockViews,
		&out.Monetization.UpgradeDialogViews,
		&out.Monetization.CheckoutStarts,
		&out.Monetization.Purchases,
		&out.Monetization.QuotaWalls,
		&out.Monetization.QuotaExhausted,
		&out.Monetization.PortalOpens,
		&out.Telemetry.EventsIngested,
		&out.Telemetry.DistinctEventNames,
	)
	if err != nil {
		return fmt.Errorf("engagement monetization summary: %w", err)
	}

	const monetizationFilter = `and e.name in ('paywall_view','lock_view','upgrade_dialog_view','checkout_start','purchase','quota_wall_view','run_quota_exhausted','billing_portal_open','token_spend')`
	if out.Monetization.ByReason, err = h.queryBreakdown(ctx, w, `coalesce(e.outcome, '')`, monetizationFilter, 12); err != nil {
		return fmt.Errorf("engagement monetization reasons: %w", err)
	}
	if out.Monetization.ByFeature, err = h.queryBreakdown(ctx, w, `coalesce(e.feature, '')`, monetizationFilter, 12); err != nil {
		return fmt.Errorf("engagement monetization features: %w", err)
	}
	if out.Monetization.ByPlan, err = h.queryBreakdown(ctx, w, `coalesce(nullif(e.plan_id_at_event, ''), 'free')`, monetizationFilter, 8); err != nil {
		return fmt.Errorf("engagement monetization plans: %w", err)
	}
	if out.Telemetry.BySection, err = h.queryBreakdown(ctx, w, `coalesce(e.section, '')`, ``, 12); err != nil {
		return fmt.Errorf("engagement telemetry sections: %w", err)
	}
	if out.Telemetry.TopMonetizationSteps, err = h.queryBreakdown(ctx, w, `e.name`, monetizationFilter, 10); err != nil {
		return fmt.Errorf("engagement telemetry monetization steps: %w", err)
	}
	return nil
}
