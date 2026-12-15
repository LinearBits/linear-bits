package interview

import (
	"encoding/json"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5/pgtype"
)

// InterviewSession is a durable interview whiteboard session.
type InterviewSession struct {
	ID               string          `json:"id"`
	OwnerProfileID   *string         `json:"ownerProfileId"`
	RoomCode         *string         `json:"roomCode"`
	PreviousRoomCode *string         `json:"-"`
	Title            string          `json:"title"`
	Purpose          string          `json:"purpose"`
	Brief            json.RawMessage `json:"brief"`
	Status           string          `json:"status"`
	GuestToken       string          `json:"guestToken"`
	GuestLinkEnabled bool            `json:"guestLinkEnabled"`
	CanvasLocked     bool            `json:"canvasLocked"`
	Canvas           json.RawMessage `json:"canvas"`
	Questions        json.RawMessage `json:"questions"`
	Notes            string          `json:"notes"`
	Rubric           json.RawMessage `json:"rubric"`
	Recommendation   string          `json:"recommendation"`
	Timeline         json.RawMessage `json:"timeline"`
	Settings         json.RawMessage `json:"settings"`
	CreatedAt        time.Time       `json:"createdAt"`
	UpdatedAt        time.Time       `json:"updatedAt"`
	EndedAt          *time.Time      `json:"endedAt"`
	// PreviousUpdatedAt is the version a PATCH replaced, set only on its
	// answer. A client whose write was unversioned adopts UpdatedAt only when
	// this is the version it already knew (see buildUpdateInterviewQuery).
	PreviousUpdatedAt *time.Time `json:"previousUpdatedAt,omitempty"`
}

// InterviewSummary is a lightweight row for list views.
type InterviewSummary struct {
	ID               string          `json:"id"`
	Title            string          `json:"title"`
	Purpose          string          `json:"purpose"`
	Brief            json.RawMessage `json:"brief"`
	Status           string          `json:"status"`
	RoomCode         *string         `json:"roomCode"`
	GuestLinkEnabled bool            `json:"guestLinkEnabled"`
	CanvasLocked     bool            `json:"canvasLocked"`
	UpdatedAt        time.Time       `json:"updatedAt"`
	// ArchivedAt is set while the owner has filed the board away. Archiving
	// only hides it from the working list; status and the room are untouched.
	ArchivedAt *time.Time `json:"archivedAt"`
}

// InterviewPatch carries partial-update fields; nil means "leave unchanged".
type InterviewPatch struct {
	Title            *string
	Brief            json.RawMessage
	Canvas           json.RawMessage
	Questions        json.RawMessage
	Notes            *string
	Rubric           json.RawMessage
	Recommendation   *string
	Timeline         json.RawMessage
	Settings         json.RawMessage
	CanvasLocked     *bool
	GuestLinkEnabled *bool
	RoomCode         *string
	// ExpectedUpdatedAt, when set, makes the write land only while the row is
	// still that version. It is a guard, not a field: IsEmpty ignores it.
	ExpectedUpdatedAt *time.Time
	// AccessOnly returns the written row's access columns (sessionAccessCols)
	// instead of the whole row, board included. Not a field either.
	AccessOnly bool
}

// Admission statuses for interview_participants.
const (
	AdmissionPending  = "pending"
	AdmissionApproved = "approved"
	AdmissionKicked   = "kicked"
)

// MaxPendingJoinRequests is how many guests one session's waiting room holds.
// A guest already on the roster always refreshes their row; a new one past
// this is refused (ErrWaitingRoomFull) until the host admits or removes
// someone, so a leaked invite link cannot fill the roster without bound.
const MaxPendingJoinRequests = 50

// MaxRosterRows bounds the host roster the console polls every few seconds.
const MaxRosterRows = 100

// ErrWaitingRoomFull means the session already has MaxPendingJoinRequests
// guests waiting.
var ErrWaitingRoomFull = errors.New("interview waiting room is full")

// RosterCounts is how many guests a session holds in each admission state.
type RosterCounts struct {
	Pending  int `json:"pending"`
	Approved int `json:"approved"`
	Kicked   int `json:"kicked"`
}

// InterviewParticipant is one host/guest row on a session's admit roster.
type InterviewParticipant struct {
	ProfileID       string    `json:"profileId"`
	Role            string    `json:"role"`
	AdmissionStatus string    `json:"admissionStatus"`
	DisplayName     string    `json:"displayName"`
	FirstJoinedAt   time.Time `json:"firstJoinedAt"`
	LastSeenAt      time.Time `json:"lastSeenAt"`
}

func (p InterviewPatch) IsEmpty() bool {
	return p.Title == nil && p.Brief == nil && p.Canvas == nil && p.Questions == nil && p.Notes == nil &&
		p.Rubric == nil && p.Recommendation == nil && p.Timeline == nil && p.Settings == nil &&
		p.CanvasLocked == nil && p.GuestLinkEnabled == nil && p.RoomCode == nil
}

func interviewFromSessionRow(
	id string,
	owner pgtype.UUID,
	room pgtype.Text,
	title, purpose, status, guestToken string,
	brief []byte,
	guestLinkEnabled, canvasLocked bool,
	canvas, questions, rubric, timeline, settings []byte,
	notes, recommendation string,
	createdAt, updatedAt, endedAt pgtype.Timestamptz,
) *InterviewSession {
	v := InterviewSession{
		ID:               id,
		Title:            title,
		Purpose:          purpose,
		Brief:            json.RawMessage(brief),
		Status:           status,
		GuestToken:       guestToken,
		GuestLinkEnabled: guestLinkEnabled,
		CanvasLocked:     canvasLocked,
		Canvas:           json.RawMessage(canvas),
		Questions:        json.RawMessage(questions),
		Notes:            notes,
		Rubric:           json.RawMessage(rubric),
		Recommendation:   recommendation,
		Timeline:         json.RawMessage(timeline),
		Settings:         json.RawMessage(settings),
		CreatedAt:        database.PgTimestamptzTime(createdAt),
		UpdatedAt:        database.PgTimestamptzTime(updatedAt),
	}
	if owner.Valid {
		s := owner.String()
		v.OwnerProfileID = &s
	}
	if room.Valid {
		s := room.String
		v.RoomCode = &s
	}
	if endedAt.Valid {
		t := endedAt.Time
		v.EndedAt = &t
	}
	if len(v.Canvas) == 0 {
		v.Canvas = json.RawMessage(`{}`)
	}
	if len(v.Brief) == 0 {
		v.Brief = json.RawMessage(`{}`)
	}
	if len(v.Questions) == 0 {
		v.Questions = json.RawMessage(`[]`)
	}
	if len(v.Rubric) == 0 {
		v.Rubric = json.RawMessage(`[]`)
	}
	if len(v.Timeline) == 0 {
		v.Timeline = json.RawMessage(`[]`)
	}
	if len(v.Settings) == 0 {
		v.Settings = json.RawMessage(`{}`)
	}
	return &v
}

func interviewFromCreate(row postgres.CreateInterviewSessionRow) *InterviewSession {
	return interviewFromSessionRow(
		row.ID, row.OwnerProfileID, row.RoomCode, row.Title, row.Purpose, row.Status, row.GuestToken,
		row.Brief,
		row.GuestLinkEnabled, row.CanvasLocked, row.Canvas, row.Questions, row.Rubric, row.Timeline, row.Settings,
		row.Notes, row.Recommendation, row.CreatedAt, row.UpdatedAt, row.EndedAt,
	)
}

func interviewFromGet(row postgres.GetInterviewSessionRow) *InterviewSession {
	return interviewFromSessionRow(
		row.ID, row.OwnerProfileID, row.RoomCode, row.Title, row.Purpose, row.Status, row.GuestToken,
		row.Brief,
		row.GuestLinkEnabled, row.CanvasLocked, row.Canvas, row.Questions, row.Rubric, row.Timeline, row.Settings,
		row.Notes, row.Recommendation, row.CreatedAt, row.UpdatedAt, row.EndedAt,
	)
}

func interviewFromEnd(row postgres.EndInterviewSessionRow) *InterviewSession {
	return interviewFromSessionRow(
		row.ID, row.OwnerProfileID, row.RoomCode, row.Title, row.Purpose, row.Status, row.GuestToken,
		row.Brief,
		row.GuestLinkEnabled, row.CanvasLocked, row.Canvas, row.Questions, row.Rubric, row.Timeline, row.Settings,
		row.Notes, row.Recommendation, row.CreatedAt, row.UpdatedAt, row.EndedAt,
	)
}

func interviewFromReopen(row postgres.ReopenInterviewSessionRow) *InterviewSession {
	return interviewFromSessionRow(
		row.ID, row.OwnerProfileID, row.RoomCode, row.Title, row.Purpose, row.Status, row.GuestToken,
		row.Brief,
		row.GuestLinkEnabled, row.CanvasLocked, row.Canvas, row.Questions, row.Rubric, row.Timeline, row.Settings,
		row.Notes, row.Recommendation, row.CreatedAt, row.UpdatedAt, row.EndedAt,
	)
}

func interviewFromRotate(row postgres.RotateInterviewTokenRow) *InterviewSession {
	return interviewFromSessionRow(
		row.ID, row.OwnerProfileID, row.RoomCode, row.Title, row.Purpose, row.Status, row.GuestToken,
		row.Brief,
		row.GuestLinkEnabled, row.CanvasLocked, row.Canvas, row.Questions, row.Rubric, row.Timeline, row.Settings,
		row.Notes, row.Recommendation, row.CreatedAt, row.UpdatedAt, row.EndedAt,
	)
}

func interviewFromActive(row postgres.GetActiveInterviewSessionByOwnerRow) *InterviewSession {
	return interviewFromSessionRow(
		row.ID, row.OwnerProfileID, row.RoomCode, row.Title, row.Purpose, row.Status, row.GuestToken,
		row.Brief,
		row.GuestLinkEnabled, row.CanvasLocked, row.Canvas, row.Questions, row.Rubric, row.Timeline, row.Settings,
		row.Notes, row.Recommendation, row.CreatedAt, row.UpdatedAt, row.EndedAt,
	)
}

func interviewFromByRoomAny(row postgres.GetInterviewSessionByRoomCodeAnyRow) *InterviewSession {
	return interviewFromSessionRow(
		row.ID, row.OwnerProfileID, row.RoomCode, row.Title, row.Purpose, row.Status, row.GuestToken,
		row.Brief,
		row.GuestLinkEnabled, row.CanvasLocked, row.Canvas, row.Questions, row.Rubric, row.Timeline, row.Settings,
		row.Notes, row.Recommendation, row.CreatedAt, row.UpdatedAt, row.EndedAt,
	)
}

func interviewFromByRoom(row postgres.GetInterviewSessionByRoomCodeRow) *InterviewSession {
	return interviewFromSessionRow(
		row.ID, row.OwnerProfileID, row.RoomCode, row.Title, row.Purpose, row.Status, row.GuestToken,
		row.Brief,
		row.GuestLinkEnabled, row.CanvasLocked, row.Canvas, row.Questions, row.Rubric, row.Timeline, row.Settings,
		row.Notes, row.Recommendation, row.CreatedAt, row.UpdatedAt, row.EndedAt,
	)
}

func interviewFromBind(row postgres.BindInterviewRoomCodeRow) *InterviewSession {
	return interviewFromSessionRow(
		row.ID, row.OwnerProfileID, row.RoomCode, row.Title, row.Purpose, row.Status, row.GuestToken,
		row.Brief,
		row.GuestLinkEnabled, row.CanvasLocked, row.Canvas, row.Questions, row.Rubric, row.Timeline, row.Settings,
		row.Notes, row.Recommendation, row.CreatedAt, row.UpdatedAt, row.EndedAt,
	)
}

func interviewFromCreateWithRoom(row postgres.CreateInterviewSessionWithRoomRow) *InterviewSession {
	return interviewFromSessionRow(
		row.ID, row.OwnerProfileID, row.RoomCode, row.Title, row.Purpose, row.Status, row.GuestToken,
		row.Brief,
		row.GuestLinkEnabled, row.CanvasLocked, row.Canvas, row.Questions, row.Rubric, row.Timeline, row.Settings,
		row.Notes, row.Recommendation, row.CreatedAt, row.UpdatedAt, row.EndedAt,
	)
}

func participantFromList(row postgres.ListInterviewParticipantsRow) InterviewParticipant {
	return InterviewParticipant{
		ProfileID:       row.ProfileID,
		Role:            row.Role,
		AdmissionStatus: row.AdmissionStatus,
		DisplayName:     row.DisplayName,
		FirstJoinedAt:   database.PgTimestamptzTime(row.FirstJoinedAt),
		LastSeenAt:      database.PgTimestamptzTime(row.LastSeenAt),
	}
}

func participantFromUpsert(row postgres.UpsertInterviewJoinRequestRow) InterviewParticipant {
	return InterviewParticipant{
		ProfileID:       row.ProfileID,
		Role:            row.Role,
		AdmissionStatus: row.AdmissionStatus,
		DisplayName:     row.DisplayName,
		FirstJoinedAt:   database.PgTimestamptzTime(row.FirstJoinedAt),
		LastSeenAt:      database.PgTimestamptzTime(row.LastSeenAt),
	}
}

func participantFromGet(row postgres.GetInterviewParticipantRow) InterviewParticipant {
	return InterviewParticipant{
		ProfileID:       row.ProfileID,
		Role:            row.Role,
		AdmissionStatus: row.AdmissionStatus,
		DisplayName:     row.DisplayName,
		FirstJoinedAt:   database.PgTimestamptzTime(row.FirstJoinedAt),
		LastSeenAt:      database.PgTimestamptzTime(row.LastSeenAt),
	}
}

func participantFromSet(row postgres.SetInterviewParticipantAdmissionRow) InterviewParticipant {
	return InterviewParticipant{
		ProfileID:       row.ProfileID,
		Role:            row.Role,
		AdmissionStatus: row.AdmissionStatus,
		DisplayName:     row.DisplayName,
		FirstJoinedAt:   database.PgTimestamptzTime(row.FirstJoinedAt),
		LastSeenAt:      database.PgTimestamptzTime(row.LastSeenAt),
	}
}

const interviewCols = `id::text, owner_profile_id, room_code, title, purpose, brief, status, guest_token,
	guest_link_enabled, canvas_locked, canvas, questions, notes, rubric,
	recommendation, timeline, settings, created_at, updated_at, ended_at`
