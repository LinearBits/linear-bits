package collab

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/collab/collab/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// ErrCanvasLimit means the owner already holds the allowed number of canvases.
var ErrCanvasLimit = errors.New("canvas limit reached")

// StaleCanvasError reports a save made against a version that a newer save replaced.
type StaleCanvasError struct{ UpdatedAt time.Time }

func (e *StaleCanvasError) Error() string { return "canvas changed since it was opened" }

// CanvasRecord is the full persisted canvas row owned by collab.
type CanvasRecord struct {
	ID             string
	OwnerProfileID *string
	RoomCode       *string
	Title          string
	Doc            json.RawMessage
	UpdatedAt      time.Time
}

// CanvasCursor is the keyset cursor for listing canvases newest first.
type CanvasCursor struct {
	UpdatedAt time.Time
	ID        string
}

// CanvasSummary is one row returned by ListCanvases.
type CanvasSummary struct {
	ID         string
	Title      string
	RoomCode   string
	UpdatedAt  string
	ArchivedAt *string
}

// CanvasBoardStore persists canvas rows in crm_ops.collab_boards and purges
// minted public.yjs_documents atomically inside the same transaction.
type CanvasBoardStore struct {
	db     *database.DB
	q      *sqlcgen.Queries
	guards RoomClaimGuards
}

// NewCanvasBoardStore constructs a CanvasBoardStore backed by db and guards.
func NewCanvasBoardStore(db *database.DB, guards RoomClaimGuards) *CanvasBoardStore {
	return &CanvasBoardStore{db: db, q: sqlcgen.New(db.Pool()), guards: guards}
}

func (s *CanvasBoardStore) CreateCanvasWithLimit(ctx context.Context, ownerID, title string, doc json.RawMessage, roomCode *string, maxCanvases int) (string, time.Time, error) {
	if s.guards.PersonalTenantID == nil {
		return "", time.Time{}, errRoomClaimGuardsUnavailable
	}
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return "", time.Time{}, err
	}
	tx, err := s.db.Pool().BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return "", time.Time{}, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended('canvas-create:' || $1::uuid::text, 0))`, uid); err != nil {
		return "", time.Time{}, err
	}
	tenantID, err := s.guards.PersonalTenantID(ctx, tx, ownerID)
	if err != nil {
		return "", time.Time{}, err
	}
	if len(doc) == 0 {
		doc = json.RawMessage("{}")
	}
	row, err := s.q.WithTx(tx).CreateCanvas(ctx, sqlcgen.CreateCanvasParams{
		TenantID:       tenantID,
		OwnerProfileID: uid,
		Title:          title,
		Doc:            []byte(doc),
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

func (s *CanvasBoardStore) GetCanvas(ctx context.Context, id string) (*CanvasRecord, error) {
	canvasID, ok := database.ResourceUUID(id)
	if !ok {
		return nil, nil
	}
	row, err := s.q.GetCanvas(ctx, canvasID)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	rec := CanvasRecord{
		ID:        row.ID,
		Title:     row.Title,
		Doc:       json.RawMessage(row.Doc),
		UpdatedAt: database.PgTimestamptzTime(row.UpdatedAt),
	}
	if row.OwnerProfileID.Valid {
		v := row.OwnerProfileID.String()
		rec.OwnerProfileID = &v
	}
	if row.RoomCode.Valid {
		v := row.RoomCode.String
		rec.RoomCode = &v
	}
	return &rec, nil
}

const updateCanvasBoardQuery = `
update crm_ops.collab_boards
set doc = coalesce($1::jsonb, doc),
    title = coalesce($2, title),
    room_code = coalesce($3, room_code),
    updated_at = now()
where id = $4::uuid and owner_profile_id = $5::uuid
  and board_kind = 'canvas'
  and ($6::timestamptz is null or updated_at = $6::timestamptz)
returning updated_at`

func (s *CanvasBoardStore) UpdateCanvas(ctx context.Context, id, ownerID string, doc json.RawMessage, title, roomCode *string, expectedUpdatedAt *time.Time) (time.Time, bool, error) {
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
	err = s.db.Pool().QueryRow(ctx, updateCanvasBoardQuery, docArg, database.OptionalText(title),
		database.OptionalText(roomCode), canvasID, ownerUUID, expected).Scan(&updated)
	if database.IsNoRows(err) {
		if expectedUpdatedAt == nil {
			return time.Time{}, false, nil
		}
		var current pgtype.Timestamptz
		err = s.db.Pool().QueryRow(ctx,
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

const listCanvasBoardsPageQuery = `
select id::text, title, room_code, updated_at, archived_at
from crm_ops.collab_boards
where owner_profile_id = $1::uuid
  and board_kind = 'canvas'
  and ($2::timestamptz is null or (updated_at, id) < ($2::timestamptz, $3::uuid))
order by updated_at desc, id desc
limit $4`

func (s *CanvasBoardStore) ListCanvases(ctx context.Context, ownerID string, before *CanvasCursor, limit int) ([]CanvasSummary, error) {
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
	rows, err := s.db.Pool().Query(ctx, listCanvasBoardsPageQuery, uid, beforeAt, beforeID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]CanvasSummary, 0)
	for rows.Next() {
		var row sqlcgen.ListCanvasesRow
		if err := rows.Scan(&row.ID, &row.Title, &row.RoomCode, &row.UpdatedAt, &row.ArchivedAt); err != nil {
			return nil, err
		}
		var archived *string
		if row.ArchivedAt.Valid {
			v := database.PgTimestamptzRFC3339(row.ArchivedAt)
			archived = &v
		}
		out = append(out, CanvasSummary{
			ID:         row.ID,
			Title:      row.Title,
			RoomCode:   database.PgTextString(row.RoomCode),
			UpdatedAt:  database.PgTimestamptzRFC3339(row.UpdatedAt),
			ArchivedAt: archived,
		})
	}
	return out, rows.Err()
}

func (s *CanvasBoardStore) DeleteCanvasAndPurgedDoc(ctx context.Context, id, ownerID string) (bool, string, error) {
	canvasID, ok := database.ResourceUUID(id)
	if !ok {
		return false, "", nil
	}
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return false, "", err
	}
	if s.guards.InterviewRoomClaimed == nil || s.guards.PersonalRoomClaimedByOther == nil {
		return false, "", errRoomClaimGuardsUnavailable
	}
	tx, err := s.db.Pool().Begin(ctx)
	if err != nil {
		return false, "", err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	var deletedID string
	var roomCode pgtype.Text
	var minted bool
	err = tx.QueryRow(ctx, `
delete from crm_ops.collab_boards
where id = $1::uuid and owner_profile_id = $2::uuid and board_kind = 'canvas'
returning id::text, room_code, room_code_minted`, canvasID, ownerUUID).Scan(&deletedID, &roomCode, &minted)
	if database.IsNoRows(err) {
		return false, "", nil
	}
	if err != nil {
		return false, "", err
	}
	var purgedDoc string
	if roomCode.Valid && minted {
		var otherBoard bool
		if err := tx.QueryRow(ctx, `
select exists (select 1 from crm_ops.collab_boards where room_code = $1)`, roomCode.String).Scan(&otherBoard); err != nil {
			return false, "", err
		}
		if !otherBoard {
			claimedByInterview, err := s.guards.InterviewRoomClaimed(ctx, tx, roomCode.String)
			if err != nil {
				return false, "", err
			}
			claimedByProfile, err := s.guards.PersonalRoomClaimedByOther(ctx, tx, roomCode.String, "")
			if err != nil {
				return false, "", err
			}
			if !claimedByInterview && !claimedByProfile {
				err = tx.QueryRow(ctx, `
delete from public.yjs_documents
where name = $1
returning name`, roomCode.String).Scan(&purgedDoc)
				if err != nil && !database.IsNoRows(err) {
					return false, "", err
				}
			}
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return false, "", err
	}
	return true, purgedDoc, nil
}

func (s *CanvasBoardStore) UpdateCanvasArchived(ctx context.Context, id, ownerID string, archived bool) (*time.Time, bool, error) {
	canvasID, ok := database.ResourceUUID(id)
	if !ok {
		return nil, false, nil
	}
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, false, err
	}
	at, err := s.q.SetCanvasArchived(ctx, sqlcgen.SetCanvasArchivedParams{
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
