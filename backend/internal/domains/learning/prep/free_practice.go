package prep

import (
	"context"
	"fmt"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/learning/prep/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// FreePracticeTemplatePublished reports whether the canonical free-practice
// plan template is marked as the free set, published, and not archived.
func FreePracticeTemplatePublished(ctx context.Context, pool *pgxpool.Pool) (bool, error) {
	var published bool
	if err := pool.QueryRow(ctx, `
select exists (
  select 1 from public.plan_templates
  where id = 'free-practice'
    and is_free_set
    and published_at is not null
    and archived_at is null
)`).Scan(&published); err != nil {
		return false, fmt.Errorf("inspect free-practice template: %w", err)
	}
	return published, nil
}

// FreePracticeTemplateItems returns the count, distinct count, and ordered
// item IDs stored on the canonical free-practice plan template.
func FreePracticeTemplateItems(ctx context.Context, pool *pgxpool.Pool) (count, uniqueCount int, itemIDs []string, err error) {
	if err = pool.QueryRow(ctx, `
select count(*)::int,
       count(distinct item_id)::int,
       coalesce(array_agg(item_id order by position), '{}'::text[])
from public.plan_template_items
where template_id = 'free-practice'`).Scan(&count, &uniqueCount, &itemIDs); err != nil {
		return 0, 0, nil, fmt.Errorf("inspect free-practice items: %w", err)
	}
	return count, uniqueCount, itemIDs, nil
}

// FreeSetItemIDs returns the ordered item IDs of the curated free set.
func (r *Repository) FreeSetItemIDs(ctx context.Context) ([]string, error) {
	return r.q.FreeSetItemIDs(ctx)
}

// PrepPlanForAssessment returns creation time and item IDs for an owned prep plan.
func (r *Repository) PrepPlanForAssessment(ctx context.Context, ownerID, planID string) (time.Time, []string, bool, error) {
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return time.Time{}, nil, false, err
	}
	planUUID, err := database.ParseUUID(planID)
	if err != nil {
		return time.Time{}, nil, false, nil //nolint:nilerr // malformed id cannot name an owned plan
	}
	header, err := r.q.GetPrepPlanHeader(ctx, sqlcgen.GetPrepPlanHeaderParams{
		ID: planUUID, OwnerProfileID: ownerUUID,
	})
	if database.IsNoRows(err) {
		return time.Time{}, nil, false, nil
	}
	if err != nil {
		return time.Time{}, nil, false, err
	}
	rows, err := r.q.ListPrepPlanItems(ctx, planUUID)
	if err != nil {
		return time.Time{}, nil, false, err
	}
	ids := make([]string, len(rows))
	for i, row := range rows {
		ids[i] = row.ItemID
	}
	var createdAt time.Time
	if header.CreatedAt.Valid {
		createdAt = header.CreatedAt.Time.UTC()
	}
	return createdAt, ids, true, nil
}
