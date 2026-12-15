package learning

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

func errMemoryRoomOverrideStoreUnavailable() error {
	return fmt.Errorf("memory room override store unavailable")
}

func memoryRoomOverrideRowFromDB(row postgres.MemoryRoomOverride) memoryRoomOverrideRow {
	out := memoryRoomOverrideRow{
		ItemID: row.ItemID, RoomID: row.RoomID, PublishStatus: row.PublishStatus,
		StatusChangedAt: utc(row.StatusChangedAt),
		Hidden:          row.Hidden, IsDefault: row.IsDefault,
		Version: row.Version, UpdatedAt: utc(row.UpdatedAt),
	}
	out.SortOrder = intPtr(row.SortOrder)
	if row.StatusNote.Valid {
		note := row.StatusNote.String
		out.StatusNote = &note
	}
	if row.UpdatedByProfileID.Valid {
		id := database.PgUUIDString(row.UpdatedByProfileID)
		out.UpdatedByID = &id
	}
	if row.UpdatedByEmail.Valid {
		email := row.UpdatedByEmail.String
		out.UpdatedByEmail = &email
	}
	return out
}

// ListMemoryRoomOverrides returns every override row, admin-ordered. The
// public GET /api/memory-room-overrides handler calls this same method and
// simply projects a smaller JSON shape — there is only one "all overrides"
// query, not a separate admin/public read path.
func (r *Repository) ListMemoryRoomOverrides(ctx context.Context) ([]memoryRoomOverrideRow, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return nil, errMemoryRoomOverrideStoreUnavailable()
	}
	rows, err := r.db.Q.ListMemoryRoomOverrides(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]memoryRoomOverrideRow, 0, len(rows))
	for _, row := range rows {
		out = append(out, memoryRoomOverrideRowFromDB(row))
	}
	return out, nil
}

func lockMemoryRoomOverrideItem(ctx context.Context, tx pgx.Tx, itemID string) error {
	// There is no row to lock for a room with no override yet. A
	// transaction-scoped advisory lock serializes every write for one item, so
	// two concurrent first-writes for the same room cannot both insert past the
	// (item_id, room_id) unique constraint's ON CONFLICT and silently clobber
	// each other's version accounting. Mirrors lockMemorySceneProblem.
	_, err := tx.Exec(
		ctx,
		`select pg_advisory_xact_lock(hashtextextended($1, 0))`,
		"linear-pad:memory-rooms:"+itemID,
	)
	return err
}

// PutMemoryRoomOverrides upserts the submitted rooms for one item inside a
// single transaction: lock existing rows, validate each submitted room's
// expectedVersion against its locked row (0 means "no row yet"), clear any
// pre-existing default elsewhere on the item when a submitted room claims
// is_default, then upsert every submitted room and write one audit entry.
func (r *Repository) PutMemoryRoomOverrides(
	ctx context.Context,
	itemID string,
	rooms []memoryRoomOverrideWrite,
	audit memoryRoomAuditContext,
) ([]memoryRoomOverrideRow, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return nil, errMemoryRoomOverrideStoreUnavailable()
	}
	// Also done by the handler before validation. Repeated here so the store
	// holds its own invariant: a write that reached it another way must still
	// carry a status, or the upsert would fail the table's
	// memory_room_overrides_publish_status_check with a blank one.
	normalizeMemoryRoomWrites(rooms)
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := lockMemoryRoomOverrideItem(ctx, tx, itemID); err != nil {
		return nil, err
	}
	q := postgres.New(tx)
	existingRows, err := q.ListMemoryRoomOverridesForItemForUpdate(ctx, itemID)
	if err != nil {
		return nil, err
	}
	existing := make(map[string]postgres.MemoryRoomOverride, len(existingRows))
	for _, row := range existingRows {
		existing[row.RoomID] = row
	}

	var targetDefault string
	hasDefault := false
	for _, room := range rooms {
		if room.IsDefault {
			targetDefault = room.RoomID
			hasDefault = true
		}
		row, ok := existing[room.RoomID]
		switch {
		case ok && row.Version != room.ExpectedVersion:
			return nil, errMemoryRoomOverrideConflict
		case !ok && room.ExpectedVersion != 0:
			return nil, errMemoryRoomOverrideConflict
		}
	}

	actorProfileID, err := database.ParseUUID(audit.ActorProfileID)
	if err != nil {
		return nil, err
	}
	actorEmail := database.OptionalText(nullIfEmptyString(audit.ActorEmail))

	// Clear any pre-existing default on the item before upserting the new one,
	// so a submitted isDefault:true cannot trip
	// memory_room_overrides_one_default_per_item against a row this PUT never
	// mentioned (e.g. a default pinned by an earlier, narrower request).
	if hasDefault {
		if err := q.ClearMemoryRoomOverrideDefaults(ctx, postgres.ClearMemoryRoomOverrideDefaultsParams{
			UpdatedByProfileID: actorProfileID, UpdatedByEmail: actorEmail,
			ItemID: itemID, RoomID: targetDefault,
		}); err != nil {
			return nil, err
		}
	}

	before := make([]memoryRoomOverrideRow, 0, len(existingRows))
	for _, row := range existingRows {
		before = append(before, memoryRoomOverrideRowFromDB(row))
	}

	written := make([]memoryRoomOverrideRow, 0, len(rooms))
	for _, room := range rooms {
		version := int64(1)
		if row, ok := existing[room.RoomID]; ok {
			version = row.Version + 1
		}
		saved, err := q.UpsertMemoryRoomOverride(ctx, postgres.UpsertMemoryRoomOverrideParams{
			ItemID: itemID, RoomID: room.RoomID,
			PublishStatus: room.PublishStatus,
			StatusNote:    database.OptionalText(trimmedStatusNote(room.StatusNote)),
			IsDefault:     room.IsDefault,
			SortOrder:     pgInt4Ptr(room.SortOrder), Version: version,
			UpdatedByProfileID: actorProfileID, UpdatedByEmail: actorEmail,
		})
		if err != nil {
			return nil, err
		}
		written = append(written, memoryRoomOverrideRowFromDB(saved))
	}

	if err := insertMemoryRoomOverrideAudit(ctx, tx, "update", itemID, before, written, audit); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	// Re-read the full current list for the item post-commit: written rows plus
	// any sibling rows this PUT did not touch (including ones the default-clear
	// step above just flipped), in one indexed query rather than reconstructed
	// by hand.
	rows, err := r.db.Q.ListMemoryRoomOverridesForItem(ctx, itemID)
	if err != nil {
		return nil, err
	}
	out := make([]memoryRoomOverrideRow, 0, len(rows))
	for _, row := range rows {
		out = append(out, memoryRoomOverrideRowFromDB(row))
	}
	return out, nil
}

// DeleteMemoryRoomOverrides resets an item to defaults: it checks the locked
// rows against expectedVersions, deletes every override row for the item and
// writes one audit entry carrying the operator's reason.
func (r *Repository) DeleteMemoryRoomOverrides(
	ctx context.Context,
	itemID string,
	expectedVersions map[string]int64,
	audit memoryRoomAuditContext,
) error {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return errMemoryRoomOverrideStoreUnavailable()
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := lockMemoryRoomOverrideItem(ctx, tx, itemID); err != nil {
		return err
	}
	q := postgres.New(tx)
	existingRows, err := q.ListMemoryRoomOverridesForItemForUpdate(ctx, itemID)
	if err != nil {
		return err
	}
	before := make([]memoryRoomOverrideRow, 0, len(existingRows))
	for _, row := range existingRows {
		before = append(before, memoryRoomOverrideRowFromDB(row))
	}
	if memoryRoomResetDrifted(before, expectedVersions) {
		return errMemoryRoomOverrideConflict
	}
	if err := q.DeleteMemoryRoomOverridesForItem(ctx, itemID); err != nil {
		return err
	}
	if err := insertMemoryRoomOverrideAudit(ctx, tx, "reset", itemID, before, nil, audit); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func memoryRoomOverrideAuditRows(rows []memoryRoomOverrideRow) []map[string]any {
	out := make([]map[string]any, 0, len(rows))
	for _, row := range rows {
		out = append(out, map[string]any{
			"roomId": row.RoomID, "publishStatus": row.PublishStatus,
			"statusNote": row.StatusNote, "hidden": row.Hidden, "isDefault": row.IsDefault,
			"sortOrder": row.SortOrder, "version": row.Version,
		})
	}
	return out
}

func insertMemoryRoomOverrideAudit(
	ctx context.Context,
	tx pgx.Tx,
	action string,
	itemID string,
	before []memoryRoomOverrideRow,
	after []memoryRoomOverrideRow,
	audit memoryRoomAuditContext,
) error {
	beforeJSON, err := json.Marshal(memoryRoomOverrideAuditRows(before))
	if err != nil {
		return err
	}
	afterJSON, err := json.Marshal(memoryRoomOverrideAuditRows(after))
	if err != nil {
		return err
	}
	summary := fmt.Sprintf("%s memory room overrides for %s", action, itemID)
	if audit.Reason != "" {
		summary += ": " + audit.Reason
	}
	_, err = tx.Exec(ctx, `
insert into kernel.audit_logs
  (tenant_id, source_domain, actor_profile_id, actor_id, actor_email, user_email, actor_role, role_type,
   action, resource, record_id, entity_id, summary, before_json, after_json, ip_address, user_agent, request_id)
values
  (kernel.system_tenant_id(), 'pad_admin', $1::uuid, $1::text, $2, $2, $3, $3,
   $4, 'memory_rooms', $5, $5, $6, $7::jsonb, $8::jsonb, $9, $10, $11)`,
		audit.ActorProfileID, sceneNullIfEmpty(audit.ActorEmail), sceneNullIfEmpty(audit.ActorRole),
		action, itemID, summary,
		string(beforeJSON), string(afterJSON),
		sceneNullIfEmpty(audit.IP), sceneNullIfEmpty(audit.UserAgent), sceneNullIfEmpty(audit.RequestID),
	)
	return err
}

// SetMemoryRoomPublishStatus moves one room to a new publication state inside a
// single transaction: lock the item, check CAS against the room's current row
// (0 means "no row yet", the state of every room that has never been touched),
// clear the item's default pin when the room leaving `published` held it, then
// upsert and write one audit entry named after the transition.
func (r *Repository) SetMemoryRoomPublishStatus(
	ctx context.Context,
	itemID string,
	roomID string,
	req memoryRoomStatusRequest,
	audit memoryRoomAuditContext,
) (memoryRoomOverrideRow, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return memoryRoomOverrideRow{}, errMemoryRoomOverrideStoreUnavailable()
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return memoryRoomOverrideRow{}, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := lockMemoryRoomOverrideItem(ctx, tx, itemID); err != nil {
		return memoryRoomOverrideRow{}, err
	}
	q := postgres.New(tx)

	existing, err := q.GetMemoryRoomOverrideForUpdate(ctx, postgres.GetMemoryRoomOverrideForUpdateParams{
		ItemID: itemID, RoomID: roomID,
	})
	hasRow := true
	if errors.Is(err, pgx.ErrNoRows) {
		hasRow = false
	} else if err != nil {
		return memoryRoomOverrideRow{}, err
	}

	switch {
	case hasRow && existing.Version != req.ExpectedVersion:
		return memoryRoomOverrideRow{}, errMemoryRoomOverrideConflict
	case !hasRow && req.ExpectedVersion != 0:
		return memoryRoomOverrideRow{}, errMemoryRoomOverrideConflict
	}

	actorProfileID, err := database.ParseUUID(audit.ActorProfileID)
	if err != nil {
		return memoryRoomOverrideRow{}, err
	}
	actorEmail := database.OptionalText(nullIfEmptyString(audit.ActorEmail))

	version := int64(1)
	isDefault := false
	var before []memoryRoomOverrideRow
	if hasRow {
		version = existing.Version + 1
		// Pulling a room off the shelf gives up its default pin — the database
		// refuses an unpublished default outright, and silently keeping the pin
		// on a room learners cannot see would be worse than dropping it.
		isDefault = existing.IsDefault && req.PublishStatus == memoryRoomPublished
		before = append(before, memoryRoomOverrideRowFromDB(existing))
	}

	saved, err := q.UpsertMemoryRoomOverride(ctx, postgres.UpsertMemoryRoomOverrideParams{
		ItemID: itemID, RoomID: roomID,
		PublishStatus: req.PublishStatus,
		StatusNote:    database.OptionalText(trimmedStatusNote(req.StatusNote)),
		IsDefault:     isDefault,
		SortOrder:     existingSortOrder(existing, hasRow), Version: version,
		UpdatedByProfileID: actorProfileID, UpdatedByEmail: actorEmail,
	})
	if err != nil {
		return memoryRoomOverrideRow{}, err
	}
	written := memoryRoomOverrideRowFromDB(saved)

	action := memoryRoomStatusAuditAction(req.PublishStatus)
	if err := insertMemoryRoomOverrideAudit(
		ctx, tx, action, itemID, before, []memoryRoomOverrideRow{written}, audit,
	); err != nil {
		return memoryRoomOverrideRow{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return memoryRoomOverrideRow{}, err
	}
	return written, nil
}

// A status change is not a reorder: the room keeps whatever rank it had.
func existingSortOrder(row postgres.MemoryRoomOverride, hasRow bool) pgtype.Int4 {
	if !hasRow {
		return pgtype.Int4{}
	}
	return row.SortOrder
}

func memoryRoomStatusAuditAction(status string) string {
	switch status {
	case memoryRoomInReview:
		return "review"
	case memoryRoomUnpublished:
		return "unpublish"
	default:
		return "publish"
	}
}

func trimmedStatusNote(note *string) *string {
	if note == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*note)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}

func nullIfEmptyString(value string) *string {
	if value == "" {
		return nil
	}
	return &value
}

var _ MemoryRoomOverrideStore = (*Repository)(nil)
