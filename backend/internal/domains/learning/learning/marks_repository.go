package learning

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
)

func (r *Repository) ListBookmarks(ctx context.Context, ownerID string, limit int) ([]string, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	return r.db.Q.ListBookmarks(ctx, postgres.ListBookmarksParams{
		ProfileID: uid,
		Lim:       boundedRepositoryLimit(limit, maxBookmarks),
	})
}

// MergeBookmarks unions itemIDs into the owner's set, leaving anything already
// saved in place. Guest import uses it so a partial device list cannot wipe the
// account's bookmarks.
func (r *Repository) MergeBookmarks(ctx context.Context, ownerID string, itemIDs []string) ([]string, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := lockLearnerSet(ctx, tx, "learner-bookmarks", ownerID); err != nil {
		return nil, err
	}
	q := r.db.Q.WithTx(tx)
	if _, err := mergeBookmarkRows(ctx, q, uid, itemIDs); err != nil {
		return nil, err
	}
	list, err := q.ListBookmarks(ctx, postgres.ListBookmarksParams{
		ProfileID: uid,
		Lim:       maxBookmarks,
	})
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return list, nil
}

func (r *Repository) ListProblemTags(ctx context.Context, ownerID string, limit int) ([]ProblemTagDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Q.ListProblemTags(ctx, postgres.ListProblemTagsParams{
		ProfileID: uid,
		Lim:       boundedRepositoryLimit(limit, maxProblemTagItems),
	})
	if err != nil {
		return nil, err
	}
	out := make([]ProblemTagDTO, len(rows))
	for i, row := range rows {
		out[i] = ProblemTagDTO{ItemID: row.ItemID, Tags: row.Tags}
	}
	return out, nil
}

// ReplaceProblemTags swaps the owner's learner tags for build(existing), under the lock
// ApplyProblemTagDelta takes.
func (r *Repository) ReplaceProblemTags(
	ctx context.Context,
	ownerID string,
	build func(existing []ProblemTagDTO) ([]ProblemTagDTO, error),
) ([]ProblemTagDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	q := r.db.Q.WithTx(tx)
	if err := lockLearnerSet(ctx, tx, "learner-problem-tags", ownerID); err != nil {
		return nil, err
	}
	rows, err := q.ListProblemTags(ctx, postgres.ListProblemTagsParams{
		ProfileID: uid,
		Lim:       maxProblemTagItems,
	})
	if err != nil {
		return nil, err
	}
	existing := make([]ProblemTagDTO, len(rows))
	for i, row := range rows {
		existing[i] = ProblemTagDTO{ItemID: row.ItemID, Tags: row.Tags}
	}
	next, err := build(existing)
	if err != nil {
		return nil, err
	}
	if _, err := replaceProblemTagRows(ctx, tx, q, uid, next); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return r.ListProblemTags(ctx, ownerID, maxProblemTagItems)
}
