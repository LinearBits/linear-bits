package billing

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// PlanCatalogFeatures holds a plan catalog ID and its entitled feature keys.
type PlanCatalogFeatures struct {
	ID       string
	Features []string
}

// ListPlanCatalogFeatures returns every plan's ID and feature array from billing.plan_catalog.
func ListPlanCatalogFeatures(ctx context.Context, q database.DBTX) ([]PlanCatalogFeatures, error) {
	rows, err := q.Query(ctx, `select id, coalesce(features, '{}'::text[]) from billing.plan_catalog`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []PlanCatalogFeatures{}
	for rows.Next() {
		var p PlanCatalogFeatures
		if err := rows.Scan(&p.ID, &p.Features); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}
