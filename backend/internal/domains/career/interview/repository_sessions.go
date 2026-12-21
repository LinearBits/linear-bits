package interview

import (
	"context"
	"errors"
	"strconv"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5/pgtype"
)

// roomCodeArg maps a cleared room code to SQL NULL. The unique index on
// room_code is partial (where room_code is not null), so writing an empty
// string would make the second session to clear its code collide with the
// first and 500.
func roomCodeArg(code string) any {
	if strings.TrimSpace(code) == "" {
		return nil
	}
	return code
}

func buildUpdateInterviewQuery(
	id, ownerID string, p InterviewPatch,
) (string, []any, func(interface{ Scan(dest ...any) error }) (*InterviewSession, error), bool) {
	if _, ok := database.ResourceUUID(id); !ok {
		return "", nil, nil, false
	}
	sets := []string{}
	args := []any{}
	add := func(clause string, val any) {
		args = append(args, val)
		sets = append(sets, clause+" = $"+strconv.Itoa(len(args)))
	}
	if p.Title != nil {
		add("title", *p.Title)
	}
	if p.Brief != nil {
		add("brief", string(p.Brief))
		sets[len(sets)-1] += "::jsonb"
	}
	if p.Canvas != nil {
		add("canvas", string(p.Canvas))
		sets[len(sets)-1] += "::jsonb"
	}
	if p.Questions != nil {
		add("questions", string(p.Questions))
		sets[len(sets)-1] += "::jsonb"
	}
	if p.Notes != nil {
		add("notes", *p.Notes)
	}
	if p.Rubric != nil {
		add("rubric", string(p.Rubric))
		sets[len(sets)-1] += "::jsonb"
	}
	if p.Recommendation != nil {
		add("recommendation", *p.Recommendation)
	}
	if p.Timeline != nil {
		add("timeline", string(p.Timeline))
		sets[len(sets)-1] += "::jsonb"
	}
	if p.Settings != nil {
		add("settings", string(p.Settings))
		sets[len(sets)-1] += "::jsonb"
	}
	if p.CanvasLocked != nil {
		add("canvas_locked", *p.CanvasLocked)
	}
	if p.GuestLinkEnabled != nil {
		add("guest_link_enabled", *p.GuestLinkEnabled)
	}
	if p.RoomCode != nil {
		add("room_code", roomCodeArg(*p.RoomCode))
	}
	sets = append(sets, "updated_at = now()")
	args = append(args, id, ownerID)
	where := `id = $` + strconv.Itoa(len(args)-1) + ` and owner_profile_id = $` + strconv.Itoa(len(args))
	if p.Canvas != nil {
		where += ` and status <> 'ended'`
	}
	if p.ExpectedUpdatedAt != nil {
		args = append(args, *p.ExpectedUpdatedAt)
		where += ` and updated_at = $` + strconv.Itoa(len(args))
	}
	// Every write reads the row it replaces (locked, so a concurrent writer is
	// waited out and the pre-image is the one this update really applied over)
	// and answers with that row's updated_at beside its own. A client whose
	// write carried no expectedUpdatedAt (a board autosave) may only adopt the
	// new version when the replaced one is the version it already knew; adopting
	// it regardless let a stale notes save through after another device wrote.
	q := `with prev as (select id, room_code, updated_at from public.interview_sessions where ` + where + ` for update) ` +
		`update public.interview_sessions as s set ` + strings.Join(sets, ", ") +
		` from prev where s.id = prev.id`
	withRoom := p.RoomCode != nil
	if p.AccessOnly {
		q += ` returning s.id::text, s.owner_profile_id::text, s.room_code, s.status, s.guest_token, s.guest_link_enabled, s.canvas_locked, s.updated_at, prev.room_code, prev.updated_at`
		return q, args, scanSessionAccessWithPrev(withRoom), true
	}
	q += ` returning s.id::text, s.owner_profile_id, s.room_code, s.title, s.purpose, s.brief, s.status, s.guest_token, s.guest_link_enabled, s.canvas_locked, s.canvas, s.questions, s.notes, s.rubric, s.recommendation, s.timeline, s.settings, s.created_at, s.updated_at, s.ended_at, prev.room_code, prev.updated_at`
	return q, args, scanInterviewSessionWithPrev(withRoom), true
}

// setPrevious records what the update replaced: always its version, and its
// room code only when the patch moved the room (the handler ejects and revokes
// the previous room's peers from it).
func setPrevious(s *InterviewSession, withRoom bool, prevRoom *string, prevUpdated pgtype.Timestamptz) {
	if withRoom {
		s.PreviousRoomCode = prevRoom
	}
	if prevUpdated.Valid {
		t := database.PgTimestamptzTime(prevUpdated)
		s.PreviousUpdatedAt = &t
	}
}

func scanSessionAccessWithPrev(withRoom bool) func(row interface{ Scan(dest ...any) error }) (*InterviewSession, error) {
	return func(row interface{ Scan(dest ...any) error }) (*InterviewSession, error) {
		var (
			s           InterviewSession
			updated     pgtype.Timestamptz
			prevRoom    *string
			prevUpdated pgtype.Timestamptz
		)
		if err := row.Scan(&s.ID, &s.OwnerProfileID, &s.RoomCode, &s.Status, &s.GuestToken,
			&s.GuestLinkEnabled, &s.CanvasLocked, &updated, &prevRoom, &prevUpdated); err != nil {
			if database.IsNoRows(err) {
				return nil, nil
			}
			return nil, err
		}
		s.UpdatedAt = database.PgTimestamptzTime(updated)
		setPrevious(&s, withRoom, prevRoom, prevUpdated)
		return &s, nil
	}
}

func scanInterviewSessionWithPrev(withRoom bool) func(row interface{ Scan(dest ...any) error }) (*InterviewSession, error) {
	return func(row interface{ Scan(dest ...any) error }) (*InterviewSession, error) {
		var (
			sid, title, purpose, status, guestToken, notes, recommendation string
			owner                                                          pgtype.UUID
			room                                                           pgtype.Text
			prevRoom                                                       *string
			guestLinkEnabled, canvasLocked                                 bool
			brief, canvas, questions, rubric, timeline, settings           []byte
			createdAt, updatedAt, endedAt, prevUpdated                     pgtype.Timestamptz
		)
		err := row.Scan(
			&sid, &owner, &room, &title, &purpose, &brief, &status, &guestToken,
			&guestLinkEnabled, &canvasLocked, &canvas, &questions, &notes, &rubric,
			&recommendation, &timeline, &settings, &createdAt, &updatedAt, &endedAt, &prevRoom, &prevUpdated,
		)
		if database.IsNoRows(err) {
			return nil, nil
		}
		if err != nil {
			return nil, err
		}
		s := interviewFromSessionRow(
			sid, owner, room, title, purpose, status, guestToken,
			brief,
			guestLinkEnabled, canvasLocked, canvas, questions, rubric, timeline, settings,
			notes, recommendation, createdAt, updatedAt, endedAt,
		)
		setPrevious(s, withRoom, prevRoom, prevUpdated)
		return s, nil
	}
}

// UpdateInterviewSession applies a partial patch via dynamic SQL (fields vary per call).
func (r *Repository) UpdateInterviewSession(ctx context.Context, id, ownerID string, p InterviewPatch) (*InterviewSession, bool, error) {
	q, args, scan, ok := buildUpdateInterviewQuery(id, ownerID, p)
	if !ok {
		return nil, false, nil
	}
	v, err := scan(r.db.Pool().QueryRow(ctx, q, args...))
	if err != nil || v == nil {
		return nil, false, err
	}
	return v, true, nil
}

func (r *Repository) EndInterviewSession(ctx context.Context, id, ownerID string) (*InterviewSession, bool, error) {
	planID, ok := database.ResourceUUID(id)
	if !ok {
		return nil, false, nil
	}
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, false, err
	}
	row, err := r.db.Q.EndInterviewSession(ctx, postgres.EndInterviewSessionParams{
		ID:             planID,
		OwnerProfileID: ownerUUID,
	})
	if database.IsNoRows(err) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	v := interviewFromEnd(row)
	return v, true, nil
}

func (r *Repository) ReopenInterviewSession(ctx context.Context, id, ownerID string) (*InterviewSession, bool, error) {
	var (
		session *InterviewSession
		found   bool
	)
	err := r.withTx(ctx, func(q *postgres.Queries) error {
		var err error
		session, found, err = reopenInterviewSession(ctx, q, id, ownerID)
		return err
	})
	return session, found, err
}

// reopenInterviewSession reopens a board inside the caller's transaction. A
// board that is not the owner's is found=false, not an error.
func reopenInterviewSession(ctx context.Context, q *postgres.Queries, id, ownerID string) (*InterviewSession, bool, error) {
	token, err := database.NewSessionToken()
	if err != nil {
		return nil, false, err
	}
	planID, ok := database.ResourceUUID(id)
	if !ok {
		return nil, false, nil
	}
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, false, err
	}
	// The fresh token only revokes the old link; admission lives on the
	// participant row, so previously approved guests are sent back to the
	// waiting room in the same transaction. Kicked guests stay kicked.
	row, err := q.ReopenInterviewSession(ctx, postgres.ReopenInterviewSessionParams{
		ID:             planID,
		OwnerProfileID: ownerUUID,
		GuestToken:     token,
	})
	if database.IsNoRows(err) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	if err := q.ResetInterviewGuestAdmissions(ctx, planID); err != nil {
		return nil, false, err
	}
	return interviewFromReopen(row), true, nil
}

func (r *Repository) RotateInterviewToken(ctx context.Context, id, ownerID string) (*InterviewSession, bool, error) {
	token, err := database.NewSessionToken()
	if err != nil {
		return nil, false, err
	}
	planID, ok := database.ResourceUUID(id)
	if !ok {
		return nil, false, nil
	}
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, false, err
	}
	// Rotating exists to cut off everyone holding the old link; an approved
	// participant row would let them back in without it. Same reset as reopen.
	var row postgres.RotateInterviewTokenRow
	err = r.withTx(ctx, func(q *postgres.Queries) error {
		var txErr error
		row, txErr = q.RotateInterviewToken(ctx, postgres.RotateInterviewTokenParams{
			ID:             planID,
			OwnerProfileID: ownerUUID,
			GuestToken:     token,
		})
		if txErr != nil {
			return txErr
		}
		return q.ResetInterviewGuestAdmissions(ctx, planID)
	})
	if database.IsNoRows(err) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	v := interviewFromRotate(row)
	return v, true, nil
}

// EnsurePersonalInterviewSession returns a session bound to the owner's personal
// room code. When preferredSessionID is set and owned, that session is rebound
// (and reopened if ended). Otherwise the most recent active session is used, or
// a new one is created.
//
// No route calls it: POST /api/interviews/ensure, which no client used, was
// removed because adopting "the most recent active session" could move a live
// interview bound to another code off its room. Only the integration tests use
// it, to set up a session bound to a room.
func (r *Repository) EnsurePersonalInterviewSession(
	ctx context.Context, ownerID, personalRoomCode, title, preferredSessionID string,
) (*InterviewSession, error) {
	roomCode := strings.TrimSpace(personalRoomCode)
	if roomCode == "" {
		return nil, errors.New("personal room code required")
	}
	ownerUUID, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}

	var session *InterviewSession
	if preferred := strings.TrimSpace(preferredSessionID); preferred != "" {
		existing, getErr := r.GetInterviewSession(ctx, preferred)
		if getErr != nil {
			return nil, getErr
		}
		if existing == nil || existing.OwnerProfileID == nil || *existing.OwnerProfileID != ownerID {
			return nil, ErrSessionNotFound
		}
		if existing.Status != "active" {
			reopened, ok, reopenErr := r.ReopenInterviewSession(ctx, preferred, ownerID)
			if reopenErr != nil {
				return nil, reopenErr
			}
			if !ok || reopened == nil {
				return nil, ErrSessionNotFound
			}
			session = reopened
		} else {
			session = existing
		}
	} else {
		active, activeErr := r.db.Q.GetActiveInterviewSessionByOwner(ctx, ownerUUID)
		if activeErr != nil && !database.IsNoRows(activeErr) {
			return nil, activeErr
		}
		if activeErr == nil {
			session = r.closeIfIdle(ctx, interviewFromActive(active))
			if session != nil && session.Status != "active" {
				session = nil
			}
		}
	}

	// Clear + bind, or clear + insert + host row, is one unit: two concurrent
	// ensures used to interleave on the partial unique index and the loser
	// surfaced as a 500 with a half-written row. In a transaction the loser
	// fails cleanly with a unique violation the handler maps to 409.
	if session != nil {
		var bound *InterviewSession
		err := r.withTx(ctx, func(q *postgres.Queries) error {
			var txErr error
			bound, txErr = bindPersonalRoomQ(ctx, q, session, ownerUUID, roomCode)
			return txErr
		})
		if err != nil {
			return nil, err
		}
		return bound, nil
	}

	token, err := database.NewSessionToken()
	if err != nil {
		return nil, err
	}
	// Free the personal code from any ended/stale session before insert.
	exceptID, err := database.ParseUUID("00000000-0000-0000-0000-000000000000")
	if err != nil {
		return nil, err
	}
	var created *InterviewSession
	err = r.withTx(ctx, func(q *postgres.Queries) error {
		if err := q.ClearInterviewRoomCode(ctx, postgres.ClearInterviewRoomCodeParams{
			RoomCode:       pgtype.Text{String: roomCode, Valid: true},
			OwnerProfileID: ownerUUID,
			ExceptID:       exceptID,
		}); err != nil {
			return err
		}
		row, err := q.CreateInterviewSessionWithRoom(ctx, postgres.CreateInterviewSessionWithRoomParams{
			OwnerProfileID: ownerUUID,
			Title:          title,
			GuestToken:     token,
			RoomCode:       pgtype.Text{String: roomCode, Valid: true},
		})
		if err != nil {
			return err
		}
		created = interviewFromCreateWithRoom(row)
		sid, ok := database.ResourceUUID(created.ID)
		if !ok {
			return errors.New("invalid session id")
		}
		return recordParticipantQ(ctx, q, sid, ownerUUID, "host")
	})
	if err != nil {
		return nil, err
	}
	return created, nil
}

func bindPersonalRoomQ(
	ctx context.Context,
	q *postgres.Queries,
	session *InterviewSession,
	ownerUUID pgtype.UUID,
	roomCode string,
) (*InterviewSession, error) {
	sid, ok := database.ResourceUUID(session.ID)
	if !ok {
		return nil, errors.New("invalid session id")
	}
	current := ""
	if session.RoomCode != nil {
		current = *session.RoomCode
	}
	if current == roomCode {
		if err := recordParticipantQ(ctx, q, sid, ownerUUID, "host"); err != nil {
			return nil, err
		}
		return session, nil
	}
	if err := q.ClearInterviewRoomCode(ctx, postgres.ClearInterviewRoomCodeParams{
		RoomCode:       pgtype.Text{String: roomCode, Valid: true},
		OwnerProfileID: ownerUUID,
		ExceptID:       sid,
	}); err != nil {
		return nil, err
	}
	bound, err := q.BindInterviewRoomCode(ctx, postgres.BindInterviewRoomCodeParams{
		RoomCode:       pgtype.Text{String: roomCode, Valid: true},
		ID:             sid,
		OwnerProfileID: ownerUUID,
	})
	if err != nil {
		return nil, err
	}
	out := interviewFromBind(bound)
	if err := recordParticipantQ(ctx, q, sid, ownerUUID, "host"); err != nil {
		return nil, err
	}
	return out, nil
}
