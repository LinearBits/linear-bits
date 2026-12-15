package learning

import (
	"context"
	"errors"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

type contentReactionQuerier interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

func (r *Repository) GetContentReaction(
	ctx context.Context,
	entityType, entityID, viewerID string,
) (ContentReactionSnapshot, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return ContentReactionSnapshot{}, errorsSceneRetirementStoreUnavailable()
	}
	var viewer pgtype.UUID
	includeMine := false
	if viewerID != "" {
		uid, err := database.ParseUUID(viewerID)
		if err != nil {
			return ContentReactionSnapshot{}, err
		}
		viewer = uid
		includeMine = true
	}
	return readContentReactionSnapshot(ctx, r.db.Pool(), entityType, entityID, viewer, includeMine)
}

func (r *Repository) ToggleContentReaction(
	ctx context.Context,
	entityType, entityID, ownerID, reaction string,
) (ContentReactionSnapshot, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return ContentReactionSnapshot{}, errorsSceneRetirementStoreUnavailable()
	}
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return ContentReactionSnapshot{}, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return ContentReactionSnapshot{}, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	var current string
	err = tx.QueryRow(ctx, `
select reaction
from public.content_reactions
where profile_id = $1
  and entity_type = $2
  and entity_id = $3
for update`, uid, entityType, entityID).Scan(&current)
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		if _, err = tx.Exec(
			ctx,
			`select pg_advisory_xact_lock(hashtextextended($1, 0))`,
			"linear-pad:content-reactions:"+ownerID,
		); err != nil {
			return ContentReactionSnapshot{}, err
		}
		// A new vote counts against the account's cap; changing or clearing one
		// it already holds never does.
		var held int
		if err = tx.QueryRow(ctx, `
select count(*)::int from public.content_reactions where profile_id = $1`, uid).Scan(&held); err != nil {
			return ContentReactionSnapshot{}, err
		}
		if held >= maxContentReactionsPerAccount {
			return ContentReactionSnapshot{}, ErrContentReactionLimit
		}
		// FOR UPDATE locks nothing when the row is absent, so a concurrent first
		// vote (double tap) can insert in between; without the conflict arm that
		// loser hit the primary key and came back as a 500.
		_, err = tx.Exec(ctx, `
insert into public.content_reactions
  (profile_id, entity_type, entity_id, reaction)
values ($1, $2, $3, $4)
on conflict (profile_id, entity_type, entity_id) do update
  set reaction = excluded.reaction, updated_at = now()`, uid, entityType, entityID, reaction)
	case err != nil:
		return ContentReactionSnapshot{}, err
	case current == reaction:
		_, err = tx.Exec(ctx, `
delete from public.content_reactions
where profile_id = $1
  and entity_type = $2
  and entity_id = $3`, uid, entityType, entityID)
	default:
		_, err = tx.Exec(ctx, `
update public.content_reactions
set reaction = $4,
    updated_at = now()
where profile_id = $1
  and entity_type = $2
  and entity_id = $3`, uid, entityType, entityID, reaction)
	}
	if err != nil {
		return ContentReactionSnapshot{}, err
	}
	snapshot, err := readContentReactionSnapshot(ctx, tx, entityType, entityID, uid, true)
	if err != nil {
		return ContentReactionSnapshot{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return ContentReactionSnapshot{}, err
	}
	return snapshot, nil
}

func readContentReactionSnapshot(
	ctx context.Context,
	q contentReactionQuerier,
	entityType, entityID string,
	viewer pgtype.UUID,
	includeMine bool,
) (ContentReactionSnapshot, error) {
	rows, err := q.Query(ctx, `
select reaction, count(*)::int
from public.content_reactions
where entity_type = $1
  and entity_id = $2
group by reaction`, entityType, entityID)
	if err != nil {
		return ContentReactionSnapshot{}, err
	}
	defer rows.Close()
	counts := emptyContentReactionCounts()
	for rows.Next() {
		var reaction string
		var count int
		if err := rows.Scan(&reaction, &count); err != nil {
			return ContentReactionSnapshot{}, err
		}
		if _, ok := counts[reaction]; ok && count > 0 {
			counts[reaction] = count
		}
	}
	if err := rows.Err(); err != nil {
		return ContentReactionSnapshot{}, err
	}
	mine := ""
	if includeMine {
		err = q.QueryRow(ctx, `
select reaction
from public.content_reactions
where profile_id = $1
  and entity_type = $2
  and entity_id = $3`, viewer, entityType, entityID).Scan(&mine)
		if errors.Is(err, pgx.ErrNoRows) {
			mine = ""
		} else if err != nil {
			return ContentReactionSnapshot{}, err
		}
	}
	return finishContentReactionSnapshot(counts, mine, includeMine), nil
}
