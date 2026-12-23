package learning

import (
	"context"
	"errors"
)

// PublishedReadingIDs returns the subset of itemIDs that are published,
// non-archived readings in a live course/topic. Used to gate lesson-read writes.
func (r *Repository) PublishedReadingIDs(
	ctx context.Context,
	itemIDs []string,
) (map[string]struct{}, error) {
	if len(itemIDs) == 0 {
		return map[string]struct{}{}, nil
	}
	if r.catalog == nil {
		return nil, errors.New("learning catalog port not configured")
	}
	return r.catalog.PublishedReadingIDs(ctx, itemIDs)
}

// PublishedCatalogItemIDs returns the subset of itemIDs that are published and
// non-archived in a live course/topic, including a live linked problem for
// problem-kind items. Used to gate coaching assignment targets.
func (r *Repository) PublishedCatalogItemIDs(
	ctx context.Context,
	itemIDs []string,
) (map[string]struct{}, error) {
	if len(itemIDs) == 0 {
		return map[string]struct{}{}, nil
	}
	if r.catalog == nil {
		return nil, errors.New("learning catalog port not configured")
	}
	return r.catalog.PublishedCatalogItemIDs(ctx, itemIDs)
}
