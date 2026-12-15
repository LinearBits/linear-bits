package learning

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5/pgtype"
)

// SetDefaultMemoryRoom serializes default changes for one item and preserves
// the selected room's publication status, note, and order.
func (r *Repository) SetDefaultMemoryRoom(
	ctx context.Context, itemID, roomID string, expectedVersion int64, audit memoryRoomAuditContext,
) ([]memoryRoomOverrideRow, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return nil, errMemoryRoomOverrideStoreUnavailable()
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := lockMemoryRoomOverrideItem(ctx, tx, itemID); err != nil {
		return nil, err
	}
	q := postgres.New(tx)
	current, err := q.ListMemoryRoomOverridesForItemForUpdate(ctx, itemID)
	if err != nil {
		return nil, err
	}
	var target *postgres.MemoryRoomOverride
	before := make([]memoryRoomOverrideRow, 0, len(current))
	for i := range current {
		before = append(before, memoryRoomOverrideRowFromDB(current[i]))
		if current[i].RoomID == roomID {
			target = &current[i]
		}
	}
	switch {
	case target != nil && target.Version != expectedVersion:
		return nil, errMemoryRoomOverrideConflict
	case target == nil && expectedVersion != 0:
		return nil, errMemoryRoomOverrideConflict
	case target != nil && target.PublishStatus != memoryRoomPublished:
		return nil, errMemoryRoomDefaultUnpublished
	}
	if target != nil && target.IsDefault {
		return before, nil
	}
	actorProfileID, err := database.ParseUUID(audit.ActorProfileID)
	if err != nil {
		return nil, err
	}
	actorEmail := database.OptionalText(nullIfEmptyString(audit.ActorEmail))
	if err := q.ClearMemoryRoomOverrideDefaults(ctx, postgres.ClearMemoryRoomOverrideDefaultsParams{
		UpdatedByProfileID: actorProfileID, UpdatedByEmail: actorEmail,
		ItemID: itemID, RoomID: roomID,
	}); err != nil {
		return nil, err
	}
	status := memoryRoomPublished
	version := int64(1)
	var note = database.OptionalText(nil)
	if target != nil {
		status = target.PublishStatus
		version = target.Version + 1
		note = target.StatusNote
	}
	if _, err := q.UpsertMemoryRoomOverride(ctx, postgres.UpsertMemoryRoomOverrideParams{
		ItemID: itemID, RoomID: roomID, PublishStatus: status,
		StatusNote: note, IsDefault: true, SortOrder: existingSortOrderValue(target),
		Version: version, UpdatedByProfileID: actorProfileID, UpdatedByEmail: actorEmail,
	}); err != nil {
		return nil, err
	}
	updated, err := q.ListMemoryRoomOverridesForItem(ctx, itemID)
	if err != nil {
		return nil, err
	}
	after := make([]memoryRoomOverrideRow, 0, len(updated))
	for _, row := range updated {
		after = append(after, memoryRoomOverrideRowFromDB(row))
	}
	if err := insertMemoryRoomOverrideAudit(ctx, tx, "set_default", itemID, before, after, audit); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return after, nil
}

func existingSortOrderValue(row *postgres.MemoryRoomOverride) pgtype.Int4 {
	if row == nil {
		return pgtype.Int4{}
	}
	return row.SortOrder
}

var _ memoryRoomDefaultStore = (*Repository)(nil)
