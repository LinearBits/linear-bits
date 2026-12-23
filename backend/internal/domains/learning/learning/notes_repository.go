package learning

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5/pgtype"
)

func (r *Repository) ListNotes(ctx context.Context, ownerID string, limit int) ([]NoteDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.queries().ListNotes(ctx, postgres.ListNotesParams{
		ProfileID: uid,
		Lim:       boundedRepositoryLimit(limit, maxNotesPush),
	})
	if err != nil {
		return nil, err
	}
	out := make([]NoteDTO, len(rows))
	for i, row := range rows {
		out[i] = noteFromRow(row)
	}
	return out, nil
}

func (r *Repository) ListNotesPage(ctx context.Context, ownerID string, cursor *collectionCursor, limit int) ([]NoteDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	params := postgres.ListNotesPageParams{
		ProfileID: uid,
		Lim:       boundedRepositoryLimit(limit, maxNotesPush),
	}
	if cursor != nil {
		params.HasCursor = true
		params.CursorUpdatedAt = pgtype.Timestamptz{Time: cursor.UpdatedAt, Valid: true}
		params.CursorItemID = cursor.ItemID
		params.CursorVariant = cursor.Variant
	}
	rows, err := r.queries().ListNotesPage(ctx, params)
	if err != nil {
		return nil, err
	}
	out := make([]NoteDTO, len(rows))
	for i, row := range rows {
		out[i] = NoteDTO{ItemID: row.ItemID, Kind: row.Kind, Body: row.Body, UpdatedAt: utc(row.UpdatedAt), ArchivedAt: noteArchivedAt(row.ArchivedAt)}
	}
	return out, nil
}

func (r *Repository) UpsertNotes(ctx context.Context, ownerID string, notes []NoteDTO) ([]NoteDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	out, err := upsertNoteRows(ctx, tx, uid, notes)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return out, nil
}

// DeleteNote removes the note and records the delete at deletedAt, even when
// no row exists yet, so a device that still holds the note cannot push it back.
func (r *Repository) DeleteNote(ctx context.Context, ownerID, itemID, kind string, deletedAt time.Time) (bool, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return false, err
	}
	n, err := r.db.Q.DeleteNote(ctx, postgres.DeleteNoteParams{
		ProfileID: uid,
		ItemID:    itemID,
		Kind:      normalizeNoteKind(kind),
		DeletedAt: pgTime(deletedAt),
	})
	if err != nil {
		return false, err
	}
	return n > 0, nil
}

// UpdateNoteArchived files one of the owner's notes away from the library list or
// brings it back. It reports false when no such note exists. Archiving keeps the
// first archived time and never touches the body or updated_at, so it cannot
// win or lose a last-write-wins race with an edit.
func (r *Repository) UpdateNoteArchived(ctx context.Context, ownerID, itemID, kind string, archived bool) (*time.Time, bool, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, false, err
	}
	at, err := r.db.Q.SetNoteArchived(ctx, postgres.SetNoteArchivedParams{
		Archived:  archived,
		ProfileID: uid,
		ItemID:    itemID,
		Kind:      normalizeNoteKind(kind),
	})
	if database.IsNoRows(err) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	return noteArchivedAt(at), true, nil
}

func (r *Repository) ListDrafts(ctx context.Context, ownerID string, limit int) ([]CodeDraftDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.queries().ListCodeDrafts(ctx, postgres.ListCodeDraftsParams{
		ProfileID: uid,
		Lim:       boundedRepositoryLimit(limit, maxDraftsPush),
	})
	if err != nil {
		return nil, err
	}
	out := make([]CodeDraftDTO, len(rows))
	for i, row := range rows {
		out[i] = draftFromRow(row)
	}
	return out, nil
}

func (r *Repository) ListDraftsPage(ctx context.Context, ownerID string, cursor *collectionCursor, limit int) ([]CodeDraftDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	params := postgres.ListCodeDraftsPageParams{
		ProfileID: uid,
		Lim:       boundedRepositoryLimit(limit, maxDraftsPush),
	}
	if cursor != nil {
		params.HasCursor = true
		params.CursorUpdatedAt = pgtype.Timestamptz{Time: cursor.UpdatedAt, Valid: true}
		params.CursorItemID = cursor.ItemID
		params.CursorVariant = cursor.Variant
	}
	rows, err := r.queries().ListCodeDraftsPage(ctx, params)
	if err != nil {
		return nil, err
	}
	out := make([]CodeDraftDTO, len(rows))
	for i, row := range rows {
		out[i] = CodeDraftDTO{ItemID: row.ItemID, Language: row.Language, Code: row.Code, UpdatedAt: utc(row.UpdatedAt)}
	}
	return out, nil
}

func (r *Repository) UpsertDrafts(ctx context.Context, ownerID string, drafts []CodeDraftDTO) ([]CodeDraftDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	args := make([]postgres.UpsertCodeDraftParams, 0, len(drafts))
	for _, d := range drafts {
		updated := d.UpdatedAt
		if updated.IsZero() {
			updated = time.Now()
		}
		args = append(args, postgres.UpsertCodeDraftParams{
			ProfileID: uid,
			ItemID:    d.ItemID,
			Language:  d.Language,
			Code:      d.Code,
			UpdatedAt: pgTime(updated),
		})
	}
	rows, err := postgres.UpsertCodeDraftBatch(ctx, tx, args)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	out := make([]CodeDraftDTO, len(rows))
	for i, row := range rows {
		out[i] = draftFromUpsert(row)
	}
	return out, nil
}

// DeleteDraft removes the draft and records the delete, like DeleteNote.
func (r *Repository) DeleteDraft(ctx context.Context, ownerID, itemID, language string, deletedAt time.Time) (bool, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return false, err
	}
	n, err := r.db.Q.DeleteCodeDraft(ctx, postgres.DeleteCodeDraftParams{
		ProfileID: uid,
		ItemID:    itemID,
		Language:  language,
		DeletedAt: pgTime(deletedAt),
	})
	if err != nil {
		return false, err
	}
	return n > 0, nil
}

func normalizeNoteKind(kind string) string {
	if kind == "edge_cases" {
		return "edge_cases"
	}
	return "note"
}
