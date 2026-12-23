package content

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/domains/learning/content/sqlcgen"
)

// TemplateItemMeta describes a catalog item referenced by a prep plan template.
type TemplateItemMeta struct {
	ID               string
	Kind             string
	Difficulty       string
	EstimatedMinutes int
	Resolved         bool
}

// CatalogItemExists reports whether itemID exists in public.items.
func (r *Repository) CatalogItemExists(ctx context.Context, itemID string) (bool, error) {
	return r.q.CatalogItemExists(ctx, itemID)
}

// ResolvePlanTemplateItemMeta batch-resolves catalog metadata for prep plan
// template item IDs in a single query.
func (r *Repository) ResolvePlanTemplateItemMeta(ctx context.Context, itemIDs []string) (map[string]TemplateItemMeta, error) {
	out := make(map[string]TemplateItemMeta, len(itemIDs))
	if len(itemIDs) == 0 {
		return out, nil
	}
	rows, err := r.q.ResolvePlanTemplateItemMeta(ctx, itemIDs)
	if err != nil {
		return nil, err
	}
	for _, row := range rows {
		out[row.ID] = TemplateItemMeta{
			ID:               row.ID,
			Kind:             row.Kind,
			Difficulty:       row.Difficulty,
			EstimatedMinutes: int(row.EstimatedMinutes),
			Resolved:         row.Resolved.Valid && row.Resolved.Bool,
		}
	}
	return out, nil
}

// ListSessionCandidateItems exposes published catalog candidates for app-layer
// prep session generation.
func (r *Repository) ListSessionCandidateItems(ctx context.Context, courseIDs []string) ([]sqlcgen.ListSessionCandidateItemsRow, error) {
	return r.q.ListSessionCandidateItems(ctx, courseIDs)
}
