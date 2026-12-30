package learning

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func (r *Repository) ListStudyLists(ctx context.Context, ownerID string) ([]StudyListDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	listRows, err := tx.Query(ctx, `
select id::text, title, description, color, created_at, updated_at
from learn.learner_study_lists
where profile_id = $1
order by updated_at desc, created_at desc
limit $2`, uid, maxStudyListsPerOwner)
	if err != nil {
		return nil, err
	}
	out := make([]StudyListDTO, 0)
	byID := make(map[string]int)
	for listRows.Next() {
		var row StudyListDTO
		var createdAt, updatedAt time.Time
		if err := listRows.Scan(&row.ID, &row.Title, &row.Description, &row.Color, &createdAt, &updatedAt); err != nil {
			listRows.Close()
			return nil, err
		}
		row.CreatedAt = createdAt.UTC()
		row.UpdatedAt = updatedAt.UTC()
		row.ItemIDs = []string{}
		byID[row.ID] = len(out)
		out = append(out, row)
	}
	listRows.Close()
	if err := listRows.Err(); err != nil {
		return nil, err
	}
	if len(out) == 0 {
		return out, nil
	}

	itemRows, err := tx.Query(ctx, `
select i.list_id::text, i.item_id
from learn.learner_study_list_items i
join learn.learner_study_lists l on l.id = i.list_id
where l.profile_id = $1
order by i.list_id, i."position" asc, i.added_at asc`, uid)
	if err != nil {
		return nil, err
	}
	for itemRows.Next() {
		var listID, itemID string
		if err := itemRows.Scan(&listID, &itemID); err != nil {
			itemRows.Close()
			return nil, err
		}
		if idx, ok := byID[listID]; ok {
			out[idx].ItemIDs = append(out[idx].ItemIDs, itemID)
		}
	}
	itemRows.Close()
	if err := itemRows.Err(); err != nil {
		return nil, err
	}
	return out, nil
}

func readStudyListTx(ctx context.Context, tx pgx.Tx, ownerUID any, listUID any) (StudyListDTO, error) {
	var row StudyListDTO
	var createdAt, updatedAt time.Time
	err := tx.QueryRow(ctx, `
select id::text, title, description, color, created_at, updated_at
from learn.learner_study_lists
where id = $1 and profile_id = $2`, listUID, ownerUID).Scan(
		&row.ID, &row.Title, &row.Description, &row.Color, &createdAt, &updatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return StudyListDTO{}, errStudyListNotFound
		}
		return StudyListDTO{}, err
	}
	row.CreatedAt = createdAt.UTC()
	row.UpdatedAt = updatedAt.UTC()
	row.ItemIDs = []string{}

	rows, err := tx.Query(ctx, `
select item_id
from learn.learner_study_list_items
where list_id = $1
order by "position" asc, added_at asc`, listUID)
	if err != nil {
		return StudyListDTO{}, err
	}
	for rows.Next() {
		var itemID string
		if err := rows.Scan(&itemID); err != nil {
			rows.Close()
			return StudyListDTO{}, err
		}
		row.ItemIDs = append(row.ItemIDs, itemID)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return StudyListDTO{}, err
	}
	return row, nil
}

func (r *Repository) CreateStudyList(
	ctx context.Context,
	ownerID, title, description, color string,
	itemIDs []string,
) (StudyListDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return StudyListDTO{}, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return StudyListDTO{}, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	if err := lockLearnerSet(ctx, tx, "learner-study-lists", ownerID); err != nil {
		return StudyListDTO{}, err
	}
	var count int
	if err := tx.QueryRow(ctx, `select count(*) from learn.learner_study_lists where profile_id = $1`, uid).Scan(&count); err != nil {
		return StudyListDTO{}, err
	}
	if count >= maxStudyListsPerOwner {
		return StudyListDTO{}, errStudyListLimitReached
	}

	var listID string
	if err := tx.QueryRow(ctx, `
insert into learn.learner_study_lists (profile_id, title, description, color)
values ($1, $2, $3, $4)
returning id::text`, uid, title, description, color).Scan(&listID); err != nil {
		return StudyListDTO{}, err
	}
	listUID, err := database.ParseUUID(listID)
	if err != nil {
		return StudyListDTO{}, err
	}
	if err := insertStudyListItemsTx(ctx, tx, listUID, itemIDs); err != nil {
		return StudyListDTO{}, err
	}
	created, err := readStudyListTx(ctx, tx, uid, listUID)
	if err != nil {
		return StudyListDTO{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return StudyListDTO{}, err
	}
	return created, nil
}

func (r *Repository) UpdateStudyList(
	ctx context.Context,
	ownerID, listID string,
	title, description, color *string,
	itemIDs []string,
	replaceItems bool,
) (StudyListDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return StudyListDTO{}, err
	}
	listUID, err := database.ParseUUID(listID)
	if err != nil {
		return StudyListDTO{}, errStudyListNotFound
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return StudyListDTO{}, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	if err := lockLearnerSet(ctx, tx, "learner-study-lists", ownerID); err != nil {
		return StudyListDTO{}, err
	}
	current, err := readStudyListTx(ctx, tx, uid, listUID)
	if err != nil {
		return StudyListDTO{}, err
	}
	nextTitle := current.Title
	if title != nil {
		nextTitle = *title
	}
	nextDesc := current.Description
	if description != nil {
		nextDesc = *description
	}
	nextColor := current.Color
	if color != nil {
		nextColor = *color
	}
	if _, err := tx.Exec(ctx, `
update learn.learner_study_lists
set title = $1, description = $2, color = $3, updated_at = now()
where id = $4 and profile_id = $5`, nextTitle, nextDesc, nextColor, listUID, uid); err != nil {
		return StudyListDTO{}, err
	}
	if replaceItems {
		if _, err := tx.Exec(ctx, `delete from learn.learner_study_list_items where list_id = $1`, listUID); err != nil {
			return StudyListDTO{}, err
		}
		if err := insertStudyListItemsTx(ctx, tx, listUID, itemIDs); err != nil {
			return StudyListDTO{}, err
		}
	}
	updated, err := readStudyListTx(ctx, tx, uid, listUID)
	if err != nil {
		return StudyListDTO{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return StudyListDTO{}, err
	}
	return updated, nil
}

func insertStudyListItemsTx(ctx context.Context, tx pgx.Tx, listUID pgtype.UUID, itemIDs []string) error {
	if len(itemIDs) == 0 {
		return nil
	}
	_, err := tx.Exec(ctx, `
insert into learn.learner_study_list_items (list_id, item_id, "position")
select $1, item_id, (ord - 1)::int
from unnest($2::text[]) with ordinality as items(item_id, ord)
on conflict (list_id, item_id) do nothing`, listUID, itemIDs)
	return err
}

func (r *Repository) DeleteStudyList(ctx context.Context, ownerID, listID string) (bool, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return false, err
	}
	listUID, err := database.ParseUUID(listID)
	if err != nil {
		//nolint:nilerr // malformed list UUID affects no row
		return false, nil
	}
	tag, err := r.db.Pool().Exec(ctx, `
delete from learn.learner_study_lists
where id = $1 and profile_id = $2`, listUID, uid)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func (r *Repository) MutateStudyListItem(
	ctx context.Context,
	ownerID, listID, itemID, action string,
) (StudyListDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return StudyListDTO{}, err
	}
	listUID, err := database.ParseUUID(listID)
	if err != nil {
		return StudyListDTO{}, errStudyListNotFound
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return StudyListDTO{}, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	if err := lockLearnerSet(ctx, tx, "learner-study-lists", ownerID); err != nil {
		return StudyListDTO{}, err
	}
	current, err := readStudyListTx(ctx, tx, uid, listUID)
	if err != nil {
		return StudyListDTO{}, err
	}
	exists := false
	for _, existing := range current.ItemIDs {
		if existing == itemID {
			exists = true
			break
		}
	}
	shouldAdd := action == "add" || (action == "toggle" && !exists)
	shouldRemove := action == "remove" || (action == "toggle" && exists)

	if shouldAdd && !exists {
		if len(current.ItemIDs) >= maxStudyListItems {
			return StudyListDTO{}, errStudyListItemsTooMany
		}
		if _, err := tx.Exec(ctx, `
insert into learn.learner_study_list_items (list_id, item_id, "position")
values ($1, $2, $3)
on conflict (list_id, item_id) do nothing`, listUID, itemID, len(current.ItemIDs)); err != nil {
			return StudyListDTO{}, err
		}
	} else if shouldRemove && exists {
		if _, err := tx.Exec(ctx, `
delete from learn.learner_study_list_items
where list_id = $1 and item_id = $2`, listUID, itemID); err != nil {
			return StudyListDTO{}, err
		}
	}
	if _, err := tx.Exec(ctx, `
update learn.learner_study_lists
set updated_at = now()
where id = $1 and profile_id = $2`, listUID, uid); err != nil {
		return StudyListDTO{}, err
	}
	updated, err := readStudyListTx(ctx, tx, uid, listUID)
	if err != nil {
		return StudyListDTO{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return StudyListDTO{}, err
	}
	return updated, nil
}
