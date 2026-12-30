package interview

import (
	"context"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/domains/career/interview/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/database"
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
	q := `with prev as (select id, room_code, updated_at from collab.interview_sessions where ` + where + ` for update) ` +
		`update collab.interview_sessions as s set ` + strings.Join(sets, ", ") +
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
	row, err := r.q.EndInterviewSession(ctx, sqlcgen.EndInterviewSessionParams{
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
	err := r.withTx(ctx, func(q *sqlcgen.Queries) error {
		var err error
		session, found, err = reopenInterviewSession(ctx, q, id, ownerID)
		return err
	})
	return session, found, err
}

// reopenInterviewSession reopens a board inside the caller's transaction. A
// board that is not the owner's is found=false, not an error.
func reopenInterviewSession(ctx context.Context, q *sqlcgen.Queries, id, ownerID string) (*InterviewSession, bool, error) {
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
	row, err := q.ReopenInterviewSession(ctx, sqlcgen.ReopenInterviewSessionParams{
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
	var row sqlcgen.RotateInterviewTokenRow
	err = r.withTx(ctx, func(q *sqlcgen.Queries) error {
		var txErr error
		row, txErr = q.RotateInterviewToken(ctx, sqlcgen.RotateInterviewTokenParams{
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
