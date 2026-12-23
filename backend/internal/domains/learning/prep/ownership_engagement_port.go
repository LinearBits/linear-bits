package prep

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// EngagementPlanTemplate holds published template metadata for engagement reports.
type EngagementPlanTemplate struct {
	ID    string
	Title string
}

// EngagementPrepPlan holds a template-derived prep plan and its item rollup.
type EngagementPrepPlan struct {
	ID               string
	OwnerProfileID   string
	SourceTemplateID string
	CreatedAt        time.Time
	UpdatedAt        time.Time
	ItemIDs          []string
	ItemCount        int
	CompletedItems   int
}

// ListPublishedPlanTemplates returns published, non-archived plan templates.
func ListPublishedPlanTemplates(ctx context.Context, q database.DBTX) ([]EngagementPlanTemplate, error) {
	rows, err := q.Query(ctx, `
select t.id, t.title
from public.plan_templates t
where t.published_at is not null and t.archived_at is null`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []EngagementPlanTemplate{}
	for rows.Next() {
		var t EngagementPlanTemplate
		if err := rows.Scan(&t.ID, &t.Title); err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

// ListEngagementPrepPlans returns template-derived prep plans created before to
// along with their item IDs and completion totals.
func ListEngagementPrepPlans(
	ctx context.Context,
	q database.DBTX,
	to time.Time,
	planIDFilter string,
) ([]EngagementPrepPlan, error) {
	rows, err := q.Query(ctx, `
select p.id::text, p.owner_profile_id::text, p.source_template_id,
       p.created_at, p.updated_at,
       coalesce(array_agg(i.item_id) filter (where i.item_id is not null), '{}'::text[]),
       count(i.item_id)::int,
       count(i.item_id) filter (where i.completed)::int
from public.prep_plans p
left join public.prep_plan_items i on i.plan_id = p.id
where p.source_template_id is not null
  and p.created_at < $1
  and ($2 = '' or p.source_template_id = $2 or p.id::text = $2)
group by p.id`, to, planIDFilter)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []EngagementPrepPlan{}
	for rows.Next() {
		var p EngagementPrepPlan
		if err := rows.Scan(
			&p.ID, &p.OwnerProfileID, &p.SourceTemplateID,
			&p.CreatedAt, &p.UpdatedAt, &p.ItemIDs, &p.ItemCount, &p.CompletedItems,
		); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}
