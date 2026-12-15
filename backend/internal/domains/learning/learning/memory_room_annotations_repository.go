package learning

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5"
)

func errMemoryRoomAnnotationStoreUnavailable() error {
	return fmt.Errorf("memory room annotation store unavailable")
}

// decodeMemoryRoomPlacements reads the stored jsonb array.
//
// A malformed value can only come from something that bypassed this package —
// the column is written exclusively by marshalling a validated slice — so it
// degrades to "no placements" rather than failing the whole listing and taking
// every other room's dots down with it.
func decodeMemoryRoomPlacements(raw []byte) []memoryRoomPlacement {
	if len(raw) == 0 {
		return []memoryRoomPlacement{}
	}
	var placements []memoryRoomPlacement
	if err := json.Unmarshal(raw, &placements); err != nil || placements == nil {
		return []memoryRoomPlacement{}
	}
	return placements
}

func memoryRoomAnnotationRowFromDB(row postgres.MemoryRoomAnnotation) memoryRoomAnnotationRow {
	out := memoryRoomAnnotationRow{
		ItemID: row.ItemID, RoomID: row.RoomID, AssetKey: row.AssetKey,
		Placements:  decodeMemoryRoomPlacements(row.Placements),
		SpecGrammar: row.SpecGrammar, PlateAligned: row.PlateAligned,
		Version: row.Version, UpdatedAt: utc(row.UpdatedAt),
	}
	if row.Note.Valid {
		note := row.Note.String
		out.Note = &note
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

// ListMemoryRoomAnnotations backs the public mirror: at most one row per
// (item, room), newest write winning. The collapse happens in SQL because the
// learner client indexes annotations by (itemId, roomId) alone — see the query.
func (r *Repository) ListMemoryRoomAnnotations(
	ctx context.Context,
) ([]memoryRoomAnnotationRow, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return nil, errMemoryRoomAnnotationStoreUnavailable()
	}
	rows, err := r.db.Q.ListMemoryRoomAnnotations(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]memoryRoomAnnotationRow, 0, len(rows))
	for _, row := range rows {
		out = append(out, memoryRoomAnnotationRowFromDB(row))
	}
	return out, nil
}

// ListAllMemoryRoomAnnotations backs the admin read: every plate revision, so
// an operator can see the rows a re-render orphaned.
func (r *Repository) ListAllMemoryRoomAnnotations(
	ctx context.Context,
) ([]memoryRoomAnnotationRow, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return nil, errMemoryRoomAnnotationStoreUnavailable()
	}
	rows, err := r.db.Q.ListAllMemoryRoomAnnotations(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]memoryRoomAnnotationRow, 0, len(rows))
	for _, row := range rows {
		out = append(out, memoryRoomAnnotationRowFromDB(row))
	}
	return out, nil
}

// A transaction-scoped advisory lock serializing every annotation write for one
// (item, room). There is no row to lock before the first write, so two
// concurrent first-writes for the same plate could otherwise both insert past
// the unique constraint's ON CONFLICT and clobber each other's version
// accounting.
//
// Its own key prefix, distinct from lockMemoryRoomOverrideItem's: placing dots
// and moving a room through the publication lifecycle touch different tables,
// and making one wait on the other would be contention for nothing.
func lockMemoryRoomAnnotationRoom(ctx context.Context, tx pgx.Tx, itemID, roomID string) error {
	_, err := tx.Exec(
		ctx,
		`select pg_advisory_xact_lock(hashtextextended($1, 0))`,
		"linear-pad:memory-room-annotations:"+itemID+"\x1f"+roomID,
	)
	return err
}

// PutMemoryRoomAnnotation writes one plate's dots inside a single transaction:
// lock the room, CAS the submitted expectedVersion against the row for this
// asset_key (0 meaning "no row for this plate revision yet"), upsert, and write
// one audit entry.
func (r *Repository) PutMemoryRoomAnnotation(
	ctx context.Context,
	itemID string,
	roomID string,
	req memoryRoomAnnotationWrite,
	audit memoryRoomAuditContext,
) (memoryRoomAnnotationRow, error) {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return memoryRoomAnnotationRow{}, errMemoryRoomAnnotationStoreUnavailable()
	}
	placements := req.Placements
	if placements == nil {
		placements = []memoryRoomPlacement{}
	}
	placementsJSON, err := json.Marshal(placements)
	if err != nil {
		return memoryRoomAnnotationRow{}, err
	}

	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return memoryRoomAnnotationRow{}, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := lockMemoryRoomAnnotationRoom(ctx, tx, itemID, roomID); err != nil {
		return memoryRoomAnnotationRow{}, err
	}
	q := postgres.New(tx)

	existingRows, err := q.ListMemoryRoomAnnotationsForRoomForUpdate(
		ctx, postgres.ListMemoryRoomAnnotationsForRoomForUpdateParams{ItemID: itemID, RoomID: roomID},
	)
	if err != nil {
		return memoryRoomAnnotationRow{}, err
	}
	var existing postgres.MemoryRoomAnnotation
	hasRow := false
	for _, row := range existingRows {
		if row.AssetKey == req.AssetKey {
			existing = row
			hasRow = true
			break
		}
	}

	switch {
	case hasRow && existing.Version != req.ExpectedVersion:
		return memoryRoomAnnotationRow{}, errMemoryRoomAnnotationConflict
	case !hasRow && req.ExpectedVersion != 0:
		return memoryRoomAnnotationRow{}, errMemoryRoomAnnotationConflict
	}

	actorProfileID, err := database.ParseUUID(audit.ActorProfileID)
	if err != nil {
		return memoryRoomAnnotationRow{}, err
	}
	actorEmail := database.OptionalText(nullIfEmptyString(audit.ActorEmail))

	version := int64(1)
	var before []memoryRoomAnnotationRow
	if hasRow {
		version = existing.Version + 1
		before = append(before, memoryRoomAnnotationRowFromDB(existing))
	}

	saved, err := q.UpsertMemoryRoomAnnotation(ctx, postgres.UpsertMemoryRoomAnnotationParams{
		ItemID: itemID, RoomID: roomID, AssetKey: req.AssetKey,
		Placements: placementsJSON, SpecGrammar: req.SpecGrammar,
		PlateAligned:       req.PlateAligned,
		Note:               database.OptionalText(trimmedStatusNote(req.Note)),
		Version:            version,
		UpdatedByProfileID: actorProfileID, UpdatedByEmail: actorEmail,
	})
	if err != nil {
		return memoryRoomAnnotationRow{}, err
	}
	written := memoryRoomAnnotationRowFromDB(saved)

	if err := insertMemoryRoomAnnotationAudit(
		ctx, tx, "annotate", itemID, roomID, before, []memoryRoomAnnotationRow{written}, audit,
	); err != nil {
		return memoryRoomAnnotationRow{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return memoryRoomAnnotationRow{}, err
	}
	return written, nil
}

// DeleteMemoryRoomAnnotations clears a room's dots — every plate revision of
// them — and writes one audit entry carrying what was removed, because nobody
// can regenerate these coordinates from anything.
func (r *Repository) DeleteMemoryRoomAnnotations(
	ctx context.Context,
	itemID string,
	roomID string,
	audit memoryRoomAuditContext,
) error {
	if r == nil || r.db == nil || r.db.Pool() == nil {
		return errMemoryRoomAnnotationStoreUnavailable()
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := lockMemoryRoomAnnotationRoom(ctx, tx, itemID, roomID); err != nil {
		return err
	}
	q := postgres.New(tx)
	existingRows, err := q.ListMemoryRoomAnnotationsForRoomForUpdate(
		ctx, postgres.ListMemoryRoomAnnotationsForRoomForUpdateParams{ItemID: itemID, RoomID: roomID},
	)
	if err != nil {
		return err
	}
	if err := q.DeleteMemoryRoomAnnotationsForRoom(
		ctx, postgres.DeleteMemoryRoomAnnotationsForRoomParams{ItemID: itemID, RoomID: roomID},
	); err != nil {
		return err
	}
	before := make([]memoryRoomAnnotationRow, 0, len(existingRows))
	for _, row := range existingRows {
		before = append(before, memoryRoomAnnotationRowFromDB(row))
	}
	if err := insertMemoryRoomAnnotationAudit(
		ctx, tx, "clear", itemID, roomID, before, nil, audit,
	); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// The audit payload records the plate identity and how many dots moved rather
// than every coordinate: the point of the log is "who changed what, when", and
// a full coordinate dump per revision would bury it.
//
// `withCoordinates` is the exception, and it exists for exactly one caller.
// Placements are read off a painting by hand and cannot be regenerated from
// anything — no spec, no seed, no other table holds them — so a clear is the
// one irreversible operation in this package. Recording only "8 dots for facts
// [anchor, rug, …] were deleted" tells an operator what they lost and gives
// them no way to get it back. For a destructive action the log IS the backup.
func memoryRoomAnnotationAuditRows(
	rows []memoryRoomAnnotationRow,
	withCoordinates bool,
) []map[string]any {
	out := make([]map[string]any, 0, len(rows))
	for _, row := range rows {
		facts := make([]string, 0, len(row.Placements))
		for _, placement := range row.Placements {
			facts = append(facts, placement.FactID)
		}
		entry := map[string]any{
			"roomId": row.RoomID, "assetKey": row.AssetKey,
			"placementCount": len(row.Placements), "facts": facts,
			"specGrammar": row.SpecGrammar, "plateAligned": row.PlateAligned,
			"note": row.Note, "version": row.Version,
		}
		if withCoordinates {
			entry["placements"] = row.Placements
		}
		out = append(out, entry)
	}
	return out
}

func insertMemoryRoomAnnotationAudit(
	ctx context.Context,
	tx pgx.Tx,
	action string,
	itemID string,
	roomID string,
	before []memoryRoomAnnotationRow,
	after []memoryRoomAnnotationRow,
	audit memoryRoomAuditContext,
) error {
	// Only the destructive action keeps full coordinates, and only in `before` —
	// `after` is empty for a clear anyway.
	destructive := action == "clear"
	beforeJSON, err := json.Marshal(memoryRoomAnnotationAuditRows(before, destructive))
	if err != nil {
		return err
	}
	afterJSON, err := json.Marshal(memoryRoomAnnotationAuditRows(after, false))
	if err != nil {
		return err
	}
	summary := fmt.Sprintf("%s memory room annotations for %s / %s", action, itemID, roomID)
	if audit.Reason != "" {
		summary += ": " + audit.Reason
	}
	// record_id is the item, matching the memory_rooms resource: filtering the
	// audit log by an item then shows its publication transitions and its dot
	// placements together. The room is in the summary and in both payloads.
	_, err = tx.Exec(ctx, `
insert into kernel.audit_logs
  (tenant_id, source_domain, actor_profile_id, actor_id, actor_email, user_email, actor_role, role_type,
   action, resource, record_id, entity_id, summary, before_json, after_json, ip_address, user_agent, request_id)
values
  (kernel.system_tenant_id(), 'pad_admin', $1::uuid, $1::text, $2, $2, $3, $3,
   $4, 'memory_room_annotations', $5, $5, $6, $7::jsonb, $8::jsonb, $9, $10, $11)`,
		audit.ActorProfileID, sceneNullIfEmpty(audit.ActorEmail), sceneNullIfEmpty(audit.ActorRole),
		action, itemID, summary,
		string(beforeJSON), string(afterJSON),
		sceneNullIfEmpty(audit.IP), sceneNullIfEmpty(audit.UserAgent), sceneNullIfEmpty(audit.RequestID),
	)
	return err
}

var _ MemoryRoomAnnotationStore = (*Repository)(nil)
