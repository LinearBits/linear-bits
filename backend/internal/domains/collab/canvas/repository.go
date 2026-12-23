package canvas

import (
	"context"
	"encoding/json"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/domains/collab/canvas/sqlcgen"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

type Canvas struct {
	ID             string          `json:"id"`
	OwnerProfileID *string         `json:"ownerProfileId"`
	RoomCode       *string         `json:"roomCode"`
	Title          string          `json:"title"`
	Doc            json.RawMessage `json:"doc"`
	UpdatedAt      time.Time       `json:"updatedAt"`
}

type Repository struct {
	db *database.DB
	q  *sqlcgen.Queries
}

func NewRepository(db *database.DB) *Repository { return &Repository{db: db, q: sqlcgen.New(db.Pool())} }

func canvasDocBytes(doc json.RawMessage) []byte {
	if len(doc) == 0 {
		return []byte("{}")
	}
	return []byte(doc)
}

// CreateCanvas returns ErrCanvasLimit once the owner holds MaxCanvasesPerProfile.
func (r *Repository) CreateCanvas(ctx context.Context, ownerID, title string, doc json.RawMessage, roomCode *string) (string, time.Time, error) {
	return r.CreateCanvasWithLimit(ctx, ownerID, title, doc, roomCode, MaxCanvasesPerProfile)
}

// CreateCanvasWithLimit enforces maxCanvases under an owner-scoped advisory lock.
func (r *Repository) CreateCanvasWithLimit(ctx context.Context, ownerID, title string, doc json.RawMessage, roomCode *string, maxCanvases int) (string, time.Time, error) {
	if maxCanvases <= 0 {
		maxCanvases = MaxCanvasesPerProfile
	}
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return "", time.Time{}, err
	}
	tx, err := r.db.Pool().BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return "", time.Time{}, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	// Take the count snapshot after competing creates for this owner commit.
	if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended('canvas-create:' || $1::uuid::text, 0))`, uid); err != nil {
		return "", time.Time{}, err
	}
	row, err := r.q.WithTx(tx).CreateCanvas(ctx, sqlcgen.CreateCanvasParams{
		OwnerProfileID: uid,
		Title:          title,
		Doc:            canvasDocBytes(doc),
		RoomCode:       database.OptionalText(roomCode),
		MaxCanvases:    int64(maxCanvases),
	})
	if database.IsNoRows(err) {
		return "", time.Time{}, ErrCanvasLimit
	}
	if err != nil {
		return "", time.Time{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return "", time.Time{}, err
	}
	return row.ID, database.PgTimestamptzTime(row.UpdatedAt), nil
}

func (r *Repository) GetCanvas(ctx context.Context, id string) (*Canvas, error) {
	canvasID, ok := database.ResourceUUID(id)
	if !ok {
		return nil, nil
	}
	row, err := r.q.GetCanvas(ctx, canvasID)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return canvasFromRow(row)
}

func canvasFromRow(row sqlcgen.GetCanvasRow) (*Canvas, error) {
	c := Canvas{
		ID:        row.ID,
		Title:     row.Title,
		Doc:       json.RawMessage(row.Doc),
		UpdatedAt: database.PgTimestamptzTime(row.UpdatedAt),
	}
	if row.OwnerProfileID.Valid {
		s := row.OwnerProfileID.String()
		c.OwnerProfileID = &s
	}
	if row.RoomCode.Valid {
		s := row.RoomCode.String
		c.RoomCode = &s
	}
	return &c, nil
}

// updateCanvasQuery is db/queries/canvases.sql UpdateCanvas plus the optional
// optimistic-concurrency guard ($6): with it set, the write lands only while the
// row is still the version the client loaded.
const updateCanvasQuery = `
update crm_ops.collab_boards
set doc = coalesce($1::jsonb, doc),
    title = coalesce($2, title),
    room_code = coalesce($3, room_code),
    updated_at = now()
where id = $4::uuid and owner_profile_id = $5::uuid
  and board_kind = 'canvas'
  and ($6::timestamptz is null or updated_at = $6::timestamptz)
returning updated_at`

func (r *Repository) UpdateCanvas(ctx context.Context, id, ownerID string, doc json.RawMessage, title, roomCode *string, expectedUpdatedAt *time.Time) (time.Time, bool, error) {
	canvasID, ok := database.ResourceUUID(id)
	if !ok {
		return time.Time{}, false, nil
	}
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return time.Time{}, false, err
	}
	var docArg []byte
	if len(doc) > 0 {
		docArg = doc
	}
	var expected pgtype.Timestamptz
	if expectedUpdatedAt != nil {
		expected = pgtype.Timestamptz{Time: *expectedUpdatedAt, Valid: true}
	}
	var updated pgtype.Timestamptz
	err = r.db.Pool().QueryRow(ctx, updateCanvasQuery, docArg, database.OptionalText(title),
		database.OptionalText(roomCode), canvasID, ownerUUID, expected).Scan(&updated)
	if database.IsNoRows(err) {
		if expectedUpdatedAt == nil {
			return time.Time{}, false, nil
		}
		// Missing and stale both miss the guarded update; only a row that still
		// exists for this owner is a conflict.
		var current pgtype.Timestamptz
		err = r.db.Pool().QueryRow(ctx,
			`select updated_at from crm_ops.collab_boards where id = $1::uuid and owner_profile_id = $2::uuid and board_kind = 'canvas'`,
			canvasID, ownerUUID).Scan(&current)
		if database.IsNoRows(err) {
			return time.Time{}, false, nil
		}
		if err != nil {
			return time.Time{}, false, err
		}
		return time.Time{}, true, &StaleCanvasError{UpdatedAt: database.PgTimestamptzTime(current)}
	}
	if err != nil {
		return time.Time{}, false, err
	}
	return database.PgTimestamptzTime(updated), true, nil
}

// canvasListPage is one page of an owner's saved canvases, newest first.
const canvasListPage = 100

// CanvasCursor is the last row of the previous page; the next page starts just
// below it in (updated_at, id) order.
type CanvasCursor struct {
	UpdatedAt time.Time
	ID        string
}

const listCanvasesPageQuery = `
select id::text, title, room_code, updated_at, archived_at
from crm_ops.collab_boards
where owner_profile_id = $1::uuid
  and board_kind = 'canvas'
  and ($2::timestamptz is null or (updated_at, id) < ($2::timestamptz, $3::uuid))
order by updated_at desc, id desc
limit $4`

func (r *Repository) ListCanvases(ctx context.Context, ownerID string, before *CanvasCursor) ([]map[string]any, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	var beforeAt pgtype.Timestamptz
	var beforeID pgtype.UUID
	if before != nil {
		beforeAt = pgtype.Timestamptz{Time: before.UpdatedAt, Valid: true}
		if beforeID, err = database.ParseUUID(before.ID); err != nil {
			return nil, err
		}
	}
	rows, err := r.db.Pool().Query(ctx, listCanvasesPageQuery, uid, beforeAt, beforeID, canvasListPage)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var row sqlcgen.ListCanvasesRow
		if err := rows.Scan(&row.ID, &row.Title, &row.RoomCode, &row.UpdatedAt, &row.ArchivedAt); err != nil {
			return nil, err
		}
		out = append(out, listCanvasToMap(row))
	}
	return out, rows.Err()
}

// deleteCanvasQuery deletes an owner's canvas and, in the same statement, the
// collab document named by its room code — but only when the server minted
// that code for this canvas and no other record claims it.
//
// yjs_documents is keyed by room code with no foreign key back, so a canvas
// delete that left the document behind leaked it for good (the reason the purge
// exists). But a canvas saved before the server minted its codes carries
// whatever code the client chose — typically the live room it was saved from —
// and the document under that code is that room's board: another member's
// personal room, an interview's, one more saved canvas's, or a freeform room
// no record claims at all. Purging by code alone wiped it for everyone, so
// only a minted code (room_code_minted, migration 361) is purged; a legacy
// board is left to the Yjs retention sweeper. The claim checks stay as a
// second guard: no other canvas (anyone's) still names it, no interview
// session holds it, and it is no profile's personal room (including the deleter's).
//
// This is the only copy of the statement: db/queries/canvases.sql has no
// DeleteCanvas, so a generated one cannot bring back the unguarded purge.
// Every sub-statement of the CTE sees the snapshot from before the delete,
// hence `c.id <> $1`.
const deleteCanvasQuery = `
with deleted as (
  delete from crm_ops.collab_boards
  where id = $1::uuid and owner_profile_id = $2::uuid and board_kind = 'canvas'
  returning id, room_code, room_code_minted
), purged as (
  delete from public.yjs_documents y
  using deleted d
  where d.room_code is not null
    and d.room_code_minted
    and y.name = d.room_code
    and not exists (
      select 1 from crm_ops.collab_boards c
      where c.room_code = d.room_code and c.id <> d.id
    )
    and not exists (
      select 1 from public.interview_sessions s
      where s.room_code = d.room_code
    )
    and not exists (
      select 1 from public.profiles p
      where p.personal_room_code = d.room_code
    )
  returning y.name
)
select (select count(*) from deleted), coalesce((select name from purged limit 1), '')`

func (r *Repository) DeleteCanvas(ctx context.Context, id, ownerID string) (bool, error) {
	deleted, _, err := r.DeleteCanvasAndPurgedDoc(ctx, id, ownerID)
	return deleted, err
}

// DeleteCanvasAndPurgedDoc deletes an owner's canvas and returns whether it
// existed plus the purged Yjs document name (when its minted document was also
// deleted) so callers can evict any in-memory relay copy before it flushes back.
func (r *Repository) DeleteCanvasAndPurgedDoc(ctx context.Context, id, ownerID string) (bool, string, error) {
	canvasID, ok := database.ResourceUUID(id)
	if !ok {
		return false, "", nil
	}
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return false, "", err
	}
	var n int64
	var purgedDoc string
	if err := r.db.Pool().QueryRow(ctx, deleteCanvasQuery, canvasID, ownerUUID).Scan(&n, &purgedDoc); err != nil {
		return false, "", err
	}
	return n > 0, purgedDoc, nil
}

func listCanvasToMap(c sqlcgen.ListCanvasesRow) map[string]any {
	// camelCase to match GET /api/canvases/{id} and the rest of the pad API.
	return map[string]any{
		"id":         c.ID,
		"title":      c.Title,
		"roomCode":   database.PgTextString(c.RoomCode),
		"updatedAt":  database.PgTimestamptzRFC3339(c.UpdatedAt),
		"archivedAt": canvasArchivedAt(c.ArchivedAt),
	}
}

// canvasArchivedAt is null for a canvas in the working list.
func canvasArchivedAt(t pgtype.Timestamptz) *string {
	if !t.Valid {
		return nil
	}
	s := database.PgTimestamptzRFC3339(t)
	return &s
}

// UpdateCanvasArchived files an owner's canvas away or brings it back. It reports
// false when the canvas does not exist or belongs to someone else. Archiving
// keeps the first archived time and never touches updated_at.
func (r *Repository) UpdateCanvasArchived(ctx context.Context, id, ownerID string, archived bool) (*time.Time, bool, error) {
	canvasID, ok := database.ResourceUUID(id)
	if !ok {
		return nil, false, nil
	}
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, false, err
	}
	at, err := r.q.SetCanvasArchived(ctx, sqlcgen.SetCanvasArchivedParams{
		Archived:       archived,
		ID:             canvasID,
		OwnerProfileID: ownerUUID,
	})
	if database.IsNoRows(err) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	if !at.Valid {
		return nil, true, nil
	}
	t := at.Time.UTC()
	return &t, true, nil
}
