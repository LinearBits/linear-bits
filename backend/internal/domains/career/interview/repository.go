package interview

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/domains/career/interview/sqlcgen"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// ErrSessionNotFound means a caller-named session does not exist or is not the
// caller's to use.
var ErrSessionNotFound = errors.New("session not found")

type Repository struct {
	db               *database.DB
	q                *sqlcgen.Queries
	deleteYjsDocTx   func(ctx context.Context, tx pgx.Tx, name string) error
	activeYjsDocs    func(ctx context.Context, cutoff time.Time) ([]string, error)
	bookedSessionIDs func(ctx context.Context, q database.DBTX, minEnd time.Time) ([]string, error)
}

// RepositoryOption configures cross-domain hooks on an interview Repository.
type RepositoryOption func(*Repository)

// WithBookedSessionLookup wires calendly-owned confirmed appointment lookups
// so interview spares upcoming booked sessions without reading crm_ops.appointments.
func WithBookedSessionLookup(fn func(ctx context.Context, q database.DBTX, minEnd time.Time) ([]string, error)) RepositoryOption {
	return func(r *Repository) {
		r.bookedSessionIDs = fn
	}
}

// WithYjsHooks wires collab-owned Yjs document delete and activity lookups so
// interview keeps ownership boundaries clean while deleting atomically and
// sparing sessions with recent CRDT edits.
func WithYjsHooks(
	deleteDocTx func(ctx context.Context, tx pgx.Tx, name string) error,
	activeDocsSince func(ctx context.Context, cutoff time.Time) ([]string, error),
) RepositoryOption {
	return func(r *Repository) {
		r.deleteYjsDocTx = deleteDocTx
		r.activeYjsDocs = activeDocsSince
	}
}

func NewRepository(db *database.DB, opts ...RepositoryOption) *Repository {
	r := &Repository{db: db, q: sqlcgen.New(db.Pool())}
	for _, opt := range opts {
		if opt != nil {
			opt(r)
		}
	}
	return r
}

// withTx runs fn over the sqlc queries inside one transaction. A nil error
// commits; anything else rolls back and is returned unchanged, so callers keep
// matching database.IsNoRows / IsUniqueViolation on it.
func (r *Repository) withTx(ctx context.Context, fn func(q *sqlcgen.Queries) error) error {
	return r.withTxConn(ctx, func(tx pgx.Tx) error { return fn(r.q.WithTx(tx)) })
}

// withTxConn is withTx for a caller that also runs raw SQL (an advisory lock,
// a count) on the transaction.
func (r *Repository) withTxConn(ctx context.Context, fn func(tx pgx.Tx) error) error {
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := fn(tx); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (r *Repository) CreateInterviewSession(ctx context.Context, ownerID, title, purpose string) (*InterviewSession, error) {
	return createInterviewSession(ctx, r.q, ownerID, title, purpose)
}

func createInterviewSession(ctx context.Context, q *sqlcgen.Queries, ownerID, title, purpose string) (*InterviewSession, error) {
	token, err := database.NewSessionToken()
	if err != nil {
		return nil, err
	}
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	row, err := q.CreateInterviewSession(ctx, sqlcgen.CreateInterviewSessionParams{
		OwnerProfileID: uid,
		Title:          title,
		Purpose:        purpose,
		GuestToken:     token,
	})
	if err != nil {
		return nil, err
	}
	return interviewFromCreate(row), nil
}

// CreateInterviewSessionForBooking is the retry-safe Calendly provisioner.
// The booking id is unique in the database, so a worker restart returns the
// original session instead of creating a duplicate room.
func (r *Repository) CreateInterviewSessionForBooking(ctx context.Context, bookingID, ownerID, title string) (string, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return "", err
	}
	bid, err := database.ParseUUID(bookingID)
	if err != nil {
		return "", err
	}
	return createBookingBoard(ctx, r.db.Pool(), bid, uid, title)
}

// ProvisionBookingBoard reserves a live board for a new booking in the same
// transaction as the booking. Ordinary Canvas writes use the same owner lock.
func ProvisionBookingBoard(ctx context.Context, tx pgx.Tx, bookingID, ownerID, title string, limit int) (string, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return "", err
	}
	bid, err := database.ParseUUID(bookingID)
	if err != nil {
		return "", err
	}
	var existing string
	err = tx.QueryRow(ctx, `select id::text from public.interview_sessions where calendly_booking_id = $1`, database.PgUUIDString(bid)).Scan(&existing)
	if err == nil {
		return existing, nil
	}
	if !database.IsNoRows(err) {
		return "", err
	}
	if err := requireBoardSlot(ctx, tx, uid, pgtype.UUID{}, limit); err != nil {
		return "", err
	}
	return createBookingBoard(ctx, tx, bid, uid, title)
}

func createBookingBoard(ctx context.Context, q sqlcgen.DBTX, bid, uid pgtype.UUID, title string) (string, error) {
	token, err := database.NewSessionToken()
	if err != nil {
		return "", err
	}
	var id string
	err = q.QueryRow(ctx, `
insert into public.interview_sessions (owner_profile_id, title, guest_token, calendly_booking_id)
values ($1::uuid, $2, $3, $4::uuid)
on conflict (calendly_booking_id) do update
set calendly_booking_id = excluded.calendly_booking_id
returning id::text`, uid, title, token, bid).Scan(&id)
	return id, err
}

// All live boards count, including personal-room and booking-provisioned boards.
// The board being reopened is excluded so it never counts against itself.
const activeBoardsSQL = `
select count(*)::int from public.interview_sessions
where owner_profile_id = $1 and status <> 'ended' and id is distinct from $2::uuid`

// ErrBoardLimitReached means the owner already holds their interview_boards
// allowance of open boards.
var ErrBoardLimitReached = errors.New("interview board limit reached")

// ErrGuestLimitReached means the board already holds the host's board_guests
// allowance of approved guests.
var ErrGuestLimitReached = errors.New("interview guest limit reached")

// CountActiveInterviewBoards is the interview_boards standing count in one
// query (activeBoardsSQL).
func (r *Repository) CountActiveInterviewBoards(ctx context.Context, ownerID string) (int, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return 0, err
	}
	var n int
	err = r.db.Pool().QueryRow(ctx, activeBoardsSQL, uid, pgtype.UUID{}).Scan(&n)
	return n, err
}

// withBoardSlot runs write in one transaction that holds the owner's
// board-slot lock and has counted room for one more open board under limit.
// The handler's own count let parallel creates or reopens each see a free
// slot. reopening names the board being reopened; it is not counted.
func (r *Repository) withBoardSlot(
	ctx context.Context, ownerID, reopening string, limit int,
	write func(q *sqlcgen.Queries) error,
) error {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return err
	}
	reopeningID, _ := database.ResourceUUID(reopening)
	return r.withTxConn(ctx, func(tx pgx.Tx) error {
		if err := requireBoardSlot(ctx, tx, uid, reopeningID, limit); err != nil {
			return err
		}
		return write(r.q.WithTx(tx))
	})
}

func requireBoardSlot(ctx context.Context, tx pgx.Tx, ownerID, reopening pgtype.UUID, limit int) error {
	if _, err := tx.Exec(ctx,
		`select pg_advisory_xact_lock(hashtextextended('interview_boards:' || $1::uuid::text, 0))`, ownerID); err != nil {
		return err
	}
	var active int
	if err := tx.QueryRow(ctx, activeBoardsSQL, ownerID, reopening).Scan(&active); err != nil {
		return err
	}
	if active >= limit {
		return ErrBoardLimitReached
	}
	return nil
}

// CreateInterviewSessionWithinLimit creates a board unless the owner already
// holds limit open ones (ErrBoardLimitReached).
func (r *Repository) CreateInterviewSessionWithinLimit(
	ctx context.Context, ownerID, title, purpose string, limit int,
) (*InterviewSession, error) {
	var session *InterviewSession
	err := r.withBoardSlot(ctx, ownerID, "", limit, func(q *sqlcgen.Queries) error {
		var err error
		session, err = createInterviewSession(ctx, q, ownerID, title, purpose)
		return err
	})
	return session, err
}

// ReopenInterviewSessionWithinLimit reopens an ended board unless the owner
// already holds limit other open ones (ErrBoardLimitReached).
func (r *Repository) ReopenInterviewSessionWithinLimit(
	ctx context.Context, id, ownerID string, limit int,
) (*InterviewSession, bool, error) {
	var (
		session *InterviewSession
		found   bool
	)
	err := r.withBoardSlot(ctx, ownerID, id, limit, func(q *sqlcgen.Queries) error {
		var err error
		session, found, err = reopenInterviewSession(ctx, q, id, ownerID)
		return err
	})
	return session, found, err
}

// ListInterviewSessions returns one page of the owner's sessions plus the total
// row count, both resolved in SQL. archived picks the side: false is the
// working list, true the boards the owner archived. A limit of 0 only counts.
func (r *Repository) ListInterviewSessions(
	ctx context.Context,
	ownerID string,
	archived bool,
	limit, offset int,
) ([]InterviewSummary, int, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, 0, err
	}
	total, err := r.q.CountInterviewSummaries(ctx, sqlcgen.CountInterviewSummariesParams{
		OwnerProfileID: uid,
		Archived:       archived,
	})
	if err != nil {
		return nil, 0, err
	}
	if total == 0 || limit <= 0 || offset >= int(total) {
		return []InterviewSummary{}, int(total), nil
	}
	rows, err := r.q.ListInterviewSummaries(ctx, sqlcgen.ListInterviewSummariesParams{
		OwnerProfileID: uid,
		Archived:       archived,
		Lim:            int32(limit),
		Off:            int32(offset),
	})
	if err != nil {
		return nil, 0, err
	}
	out := make([]InterviewSummary, len(rows))
	for i, row := range rows {
		v := InterviewSummary{
			ID:               row.ID,
			Title:            row.Title,
			Purpose:          row.Purpose,
			Brief:            json.RawMessage(row.Brief),
			Status:           row.Status,
			GuestLinkEnabled: row.GuestLinkEnabled,
			CanvasLocked:     row.CanvasLocked,
			UpdatedAt:        database.PgTimestamptzTime(row.UpdatedAt),
		}
		if row.RoomCode.Valid {
			s := row.RoomCode.String
			v.RoomCode = &s
		}
		if row.ArchivedAt.Valid {
			at := row.ArchivedAt.Time
			v.ArchivedAt = &at
		}
		out[i] = v
	}
	return out, int(total), nil
}

// CountArchivedInterviewSessions is the Archived view's badge count.
func (r *Repository) CountArchivedInterviewSessions(ctx context.Context, ownerID string) (int, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return 0, err
	}
	n, err := r.q.CountInterviewSummaries(ctx, sqlcgen.CountInterviewSummariesParams{
		OwnerProfileID: uid,
		Archived:       true,
	})
	return int(n), err
}

// UpdateInterviewSessionArchived files the owner's board away (archived) or brings
// it back. It touches only archived_at: status, the room and the board quota
// stay as they were. found is false for a missing or foreign session.
func (r *Repository) UpdateInterviewSessionArchived(
	ctx context.Context, id, ownerID string, archived bool,
) (*time.Time, bool, error) {
	uid, ok := database.ResourceUUID(id)
	if !ok {
		return nil, false, nil
	}
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, false, err
	}
	at, err := r.q.SetInterviewSessionArchived(ctx, sqlcgen.SetInterviewSessionArchivedParams{
		Archived:       archived,
		ID:             uid,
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
	t := at.Time
	return &t, true, nil
}

func (r *Repository) GetInterviewSession(ctx context.Context, id string) (*InterviewSession, error) {
	uid, ok := database.ResourceUUID(id)
	if !ok {
		return nil, nil
	}
	row, err := r.q.GetInterviewSession(ctx, uid)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return r.closeIfIdle(ctx, interviewFromGet(row)), nil
}

// sessionAccessCols is what deciding who may join a session reads: identity,
// status, invite and lock, without the board, brief, questions or rubric.
const sessionAccessCols = `id::text, owner_profile_id::text, room_code, status, guest_token,
	guest_link_enabled, canvas_locked, updated_at`

func scanSessionAccess(row interface{ Scan(dest ...any) error }) (*InterviewSession, error) {
	var (
		s       InterviewSession
		updated pgtype.Timestamptz
	)
	if err := row.Scan(&s.ID, &s.OwnerProfileID, &s.RoomCode, &s.Status, &s.GuestToken,
		&s.GuestLinkEnabled, &s.CanvasLocked, &updated); err != nil {
		if database.IsNoRows(err) {
			return nil, nil
		}
		return nil, err
	}
	s.UpdatedAt = database.PgTimestamptzTime(updated)
	return &s, nil
}

// GetInterviewSessionAccess is GetInterviewSession reduced to sessionAccessCols.
// Collab authorization reads a session for every token mint and, through the
// relay's re-check, for every live connection about once a minute; the full row
// carried the board (up to 2 MiB) and the brief, questions and rubric with it
// on every one of those reads. Content fields stay zero unless the read itself
// ends an idle session, which returns the whole row.
func (r *Repository) GetInterviewSessionAccess(ctx context.Context, id string) (*InterviewSession, error) {
	uid, ok := database.ResourceUUID(id)
	if !ok {
		return nil, nil
	}
	s, err := scanSessionAccess(r.db.Pool().QueryRow(ctx,
		`select `+sessionAccessCols+` from public.interview_sessions where id = $1`, uid))
	if err != nil || s == nil {
		return nil, err
	}
	return r.closeIfIdle(ctx, s), nil
}

// GetInterviewSessionAccessByRoomCodeAny is the status-blind room lookup
// (GetInterviewSessionByRoomCodeAny) reduced to sessionAccessCols.
func (r *Repository) GetInterviewSessionAccessByRoomCodeAny(ctx context.Context, roomCode string) (*InterviewSession, error) {
	code := strings.TrimSpace(roomCode)
	if code == "" {
		return nil, nil
	}
	s, err := scanSessionAccess(r.db.Pool().QueryRow(ctx,
		`select `+sessionAccessCols+` from public.interview_sessions where room_code = $1
		order by (status = 'active') desc, updated_at desc, id desc limit 1`, code))
	if err != nil || s == nil {
		return nil, err
	}
	return r.closeIfIdle(ctx, s), nil
}

// GetInterviewSessionByToken is the guest-link read: sessionAccessCols plus the
// title and purpose the join gate shows. Waiting guests poll it every few
// seconds, and the full row carried the board (up to 2 MiB), brief, questions
// and rubric on each poll for fields no guest route returns. Content fields
// stay zero unless the read itself ends an idle session.
func (r *Repository) GetInterviewSessionByToken(ctx context.Context, token string) (*InterviewSession, error) {
	var (
		s       InterviewSession
		updated pgtype.Timestamptz
	)
	err := r.db.Pool().QueryRow(ctx, `
select id::text, owner_profile_id::text, room_code, status, guest_token,
  guest_link_enabled, canvas_locked, updated_at, title, purpose
from public.interview_sessions where guest_token = $1`, token).Scan(
		&s.ID, &s.OwnerProfileID, &s.RoomCode, &s.Status, &s.GuestToken,
		&s.GuestLinkEnabled, &s.CanvasLocked, &updated, &s.Title, &s.Purpose)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	s.UpdatedAt = database.PgTimestamptzTime(updated)
	return r.closeIfIdle(ctx, &s), nil
}

func (r *Repository) GetInterviewSessionByRoomCode(ctx context.Context, roomCode string) (*InterviewSession, error) {
	code := strings.TrimSpace(roomCode)
	if code == "" {
		return nil, nil
	}
	row, err := r.q.GetInterviewSessionByRoomCode(ctx, pgtype.Text{String: code, Valid: true})
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return r.closeIfIdle(ctx, interviewFromByRoom(row)), nil
}

// GetInterviewSessionByRoomCodeAny is the status-blind lookup hub admission
// needs: an ended session keeps its code, and "no active session" must not read
// as "not an interview room".
func (r *Repository) GetInterviewSessionByRoomCodeAny(ctx context.Context, roomCode string) (*InterviewSession, error) {
	code := strings.TrimSpace(roomCode)
	if code == "" {
		return nil, nil
	}
	row, err := r.q.GetInterviewSessionByRoomCodeAny(ctx, pgtype.Text{String: code, Valid: true})
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return r.closeIfIdle(ctx, interviewFromByRoomAny(row)), nil
}

// DeleteInterviewSession removes an owner's draft or ended session. A live
// room (active with a bound code) is left alone; found is false for it and for
// rows the caller does not own.
func (r *Repository) DeleteInterviewSession(ctx context.Context, id, ownerID string) (bool, error) {
	uid, ok := database.ResourceUUID(id)
	if !ok {
		return false, nil
	}
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return false, err
	}
	// Delete the session and its interview:<id> Yjs body atomically so deleted
	// boards do not linger for 90 days.
	var deleted int64
	err = r.withTxConn(ctx, func(tx pgx.Tx) error {
		n, txErr := r.q.WithTx(tx).DeleteInterviewSession(ctx, sqlcgen.DeleteInterviewSessionParams{
			ID:             uid,
			OwnerProfileID: ownerUUID,
		})
		if txErr != nil {
			return txErr
		}
		deleted = n
		if deleted > 0 && r.deleteYjsDocTx != nil {
			if txErr := r.deleteYjsDocTx(ctx, tx, "interview:"+uid.String()); txErr != nil {
				return txErr
			}
		}
		return nil
	})
	if err != nil {
		return false, err
	}
	return deleted > 0, nil
}

// ListActiveBookedDocNames returns Yjs document names bound to confirmed
// upcoming appointments (`appointment_end >= now()`) so collab's retention
// sweeper spares them without querying crm_ops.appointments directly.
func (r *Repository) ListActiveBookedDocNames(ctx context.Context) ([]string, error) {
	sessionIDs, err := r.loadBookedSessionIDs(ctx, time.Now().UTC())
	if err != nil {
		return nil, err
	}
	if len(sessionIDs) == 0 {
		return []string{}, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select id::text, room_code
from public.interview_sessions
where id = any($1::uuid[])`, sessionIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	names := make([]string, 0, len(sessionIDs)*2)
	for rows.Next() {
		var sessionID string
		var roomCode pgtype.Text
		if err := rows.Scan(&sessionID, &roomCode); err != nil {
			return nil, err
		}
		if sessionID != "" {
			names = append(names, "interview:"+sessionID)
		}
		if roomCode.Valid && roomCode.String != "" {
			names = append(names, roomCode.String)
		}
	}
	return names, rows.Err()
}
