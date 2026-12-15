package learning

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
)

// lockLearnerSet serializes delta writes to one owner's set for the rest of
// the transaction, so the cap is checked against rows no concurrent delta is
// still adding to.
func lockLearnerSet(ctx context.Context, tx pgx.Tx, set, ownerID string) error {
	_, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended($1, 0))`, set+":"+ownerID)
	return err
}

func textArray(values []string) []string {
	if values == nil {
		return []string{}
	}
	return values
}

func (r *Repository) ApplyBookmarkDelta(
	ctx context.Context,
	ownerID string,
	add, remove []string,
) ([]string, error) {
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
	if len(remove) > 0 {
		if _, err := tx.Exec(ctx, `
delete from public.bookmarks
where profile_id = $1::uuid and item_id = any($2::text[])`, uid, textArray(remove)); err != nil {
			return nil, err
		}
	}
	if len(add) > 0 {
		tag, err := tx.Exec(ctx, `
insert into public.bookmarks (profile_id, item_id)
select $1::uuid, unnest($2::text[])
on conflict (profile_id, item_id) do nothing`, uid, textArray(add))
		if err != nil {
			return nil, err
		}
		if tag.RowsAffected() > 0 {
			var count int
			if err := tx.QueryRow(ctx, `
select count(*) from public.bookmarks where profile_id = $1::uuid`, uid).Scan(&count); err != nil {
				return nil, err
			}
			if count > maxBookmarks {
				return nil, errLearnerSetFull
			}
		}
	}
	list, err := r.db.Q.WithTx(tx).ListBookmarks(ctx, postgres.ListBookmarksParams{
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

func (r *Repository) ApplyProblemTagDelta(
	ctx context.Context,
	ownerID string,
	add, remove []ProblemTagDTO,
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

	if err := lockLearnerSet(ctx, tx, "learner-problem-tags", ownerID); err != nil {
		return nil, err
	}
	current, err := lockedProblemTagRows(ctx, tx, uid, add, remove)
	if err != nil {
		return nil, err
	}
	upserts, deletes := planProblemTagDelta(current, add, remove)
	if len(deletes) > 0 {
		if _, err := tx.Exec(ctx, `
delete from public.learner_problem_tags
where profile_id = $1::uuid and item_id = any($2::text[])`, uid, deletes); err != nil {
			return nil, err
		}
	}
	if len(upserts) > 0 {
		args := make([]postgres.UpsertProblemTagParams, len(upserts))
		created := false
		for i, row := range upserts {
			args[i] = postgres.UpsertProblemTagParams{ProfileID: uid, ItemID: row.ItemID, Tags: row.Tags}
			if _, existed := current[row.ItemID]; !existed {
				created = true
			}
		}
		if err := postgres.UpsertProblemTagBatch(ctx, tx, args); err != nil {
			return nil, err
		}
		if created {
			var count int
			if err := tx.QueryRow(ctx, `
select count(*) from public.learner_problem_tags where profile_id = $1::uuid`, uid).Scan(&count); err != nil {
				return nil, err
			}
			if count > maxProblemTagItems {
				return nil, errLearnerSetFull
			}
		}
	}
	rows, err := r.db.Q.WithTx(tx).ListProblemTags(ctx, postgres.ListProblemTagsParams{
		ProfileID: uid,
		Lim:       maxProblemTagItems,
	})
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	out := make([]ProblemTagDTO, len(rows))
	for i, row := range rows {
		out[i] = ProblemTagDTO{ItemID: row.ItemID, Tags: row.Tags}
	}
	return out, nil
}

// lockedProblemTagRows reads the stored tags of every item the delta names,
// holding their row locks so a concurrent full-set PUT waits for this write.
func lockedProblemTagRows(
	ctx context.Context,
	tx pgx.Tx,
	uid pgtype.UUID,
	add, remove []ProblemTagDTO,
) (map[string][]string, error) {
	ids := make([]string, 0, len(add)+len(remove))
	for _, row := range add {
		ids = append(ids, row.ItemID)
	}
	for _, row := range remove {
		ids = append(ids, row.ItemID)
	}
	current := make(map[string][]string, len(ids))
	if len(ids) == 0 {
		return current, nil
	}
	rows, err := tx.Query(ctx, `
select item_id, tags
from public.learner_problem_tags
where profile_id = $1::uuid and item_id = any($2::text[])
for update`, uid, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var itemID string
		var tags []string
		if err := rows.Scan(&itemID, &tags); err != nil {
			return nil, err
		}
		current[itemID] = tags
	}
	return current, rows.Err()
}

// planProblemTagDelta turns a delta into the rows to write: items whose tags
// changed, and items left with none. Untouched items are skipped so repeating
// a delta does not reorder the list by bumping updated_at.
func planProblemTagDelta(
	current map[string][]string,
	add, remove []ProblemTagDTO,
) (upserts []ProblemTagDTO, deletes []string) {
	type change struct{ add, remove []string }
	changes := make(map[string]*change, len(add)+len(remove))
	order := make([]string, 0, len(add)+len(remove))
	changeFor := func(itemID string) *change {
		c, ok := changes[itemID]
		if !ok {
			c = &change{}
			changes[itemID] = c
			order = append(order, itemID)
		}
		return c
	}
	for _, row := range add {
		c := changeFor(row.ItemID)
		c.add = append(c.add, row.Tags...)
	}
	for _, row := range remove {
		c := changeFor(row.ItemID)
		c.remove = append(c.remove, row.Tags...)
	}
	for _, itemID := range order {
		c := changes[itemID]
		stored, existed := current[itemID]
		next := applyProblemTagDelta(stored, c.add, c.remove)
		switch {
		case len(next) == 0:
			if existed {
				deletes = append(deletes, itemID)
			}
		case !existed || !sameTagList(stored, next):
			upserts = append(upserts, ProblemTagDTO{ItemID: itemID, Tags: next})
		}
	}
	return upserts, deletes
}
