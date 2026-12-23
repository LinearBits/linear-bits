package interview

import (
	"context"
	"errors"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// RecordParticipant notes that profileID was authorized onto the session's
// collab document. Attestation credentials bind to this, not to the brief.
func (r *Repository) RecordParticipant(ctx context.Context, sessionID, profileID, role string) error {
	sid, ok := database.ResourceUUID(sessionID)
	if !ok {
		return nil
	}
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	return recordParticipantQ(ctx, r.db.Q, sid, pid, role)
}

func recordParticipantQ(
	ctx context.Context, q *postgres.Queries, sid, pid pgtype.UUID, role string,
) error {
	if role != "host" {
		role = "guest"
	}
	return q.RecordInterviewParticipant(ctx, postgres.RecordInterviewParticipantParams{
		SessionID: sid,
		ProfileID: pid,
		Role:      role,
	})
}

// ListParticipantRoster is the host roster: at most limit rows, waiting guests
// first (ListInterviewParticipants' order), and how many guests the session
// holds in each admission state, so the roster can say what it left out.
func (r *Repository) ListParticipantRoster(ctx context.Context, sessionID string, limit int) ([]InterviewParticipant, RosterCounts, error) {
	var counts RosterCounts
	sid, ok := database.ResourceUUID(sessionID)
	if !ok {
		return nil, counts, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select profile_id::text, role, admission_status, display_name, first_joined_at, last_seen_at
from public.interview_participants
where session_id = $1
order by
  case admission_status when 'pending' then 0 when 'approved' then 1 else 2 end,
  first_joined_at
limit $2`, sid, limit)
	if err != nil {
		return nil, counts, err
	}
	defer rows.Close()
	out := []InterviewParticipant{}
	for rows.Next() {
		var (
			p              InterviewParticipant
			joined, seenAt pgtype.Timestamptz
		)
		if err := rows.Scan(&p.ProfileID, &p.Role, &p.AdmissionStatus, &p.DisplayName, &joined, &seenAt); err != nil {
			return nil, counts, err
		}
		p.FirstJoinedAt = database.PgTimestamptzTime(joined)
		p.LastSeenAt = database.PgTimestamptzTime(seenAt)
		out = append(out, p)
	}
	if err := rows.Err(); err != nil {
		return nil, counts, err
	}
	err = r.db.Pool().QueryRow(ctx, `
select
  count(*) filter (where admission_status = 'pending')::int,
  count(*) filter (where admission_status = 'approved')::int,
  count(*) filter (where admission_status = 'kicked')::int
from public.interview_participants
where session_id = $1 and role <> 'host'`, sid).Scan(&counts.Pending, &counts.Approved, &counts.Kicked)
	return out, counts, err
}

func (r *Repository) ListParticipants(ctx context.Context, sessionID string) ([]InterviewParticipant, error) {
	sid, ok := database.ResourceUUID(sessionID)
	if !ok {
		return nil, nil
	}
	rows, err := r.db.Q.ListInterviewParticipants(ctx, sid)
	if err != nil {
		return nil, err
	}
	out := make([]InterviewParticipant, len(rows))
	for i, row := range rows {
		out[i] = participantFromList(row)
	}
	return out, nil
}

func (r *Repository) UpsertJoinRequest(
	ctx context.Context, sessionID, profileID, displayName string,
) (*InterviewParticipant, error) {
	return r.UpsertJoinRequestWithLimit(ctx, sessionID, profileID, displayName, MaxPendingJoinRequests)
}

func (r *Repository) UpsertJoinRequestWithLimit(
	ctx context.Context, sessionID, profileID, displayName string, maxPending int,
) (*InterviewParticipant, error) {
	if maxPending <= 0 {
		maxPending = MaxPendingJoinRequests
	}
	sid, ok := database.ResourceUUID(sessionID)
	if !ok {
		return nil, nil
	}
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	// Runes, not bytes: the gate caps the name at 40 characters.
	name := clipRunes(strings.TrimSpace(displayName), 40)
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx,
		`select pg_advisory_xact_lock(hashtextextended('interview_waiting_room:' || $1::text, 0))`,
		sessionID,
	); err != nil {
		return nil, err
	}
	var (
		p                    InterviewParticipant
		firstJoined, lastAt  pgtype.Timestamptz
		outProfileID         string
	)
	err = tx.QueryRow(ctx, `
insert into public.interview_participants (
  session_id, profile_id, role, admission_status, display_name
)
select $1::uuid, $2::uuid, 'guest', 'pending', $3
where exists (
    select 1 from public.interview_participants existing
    where existing.session_id = $1::uuid and existing.profile_id = $2::uuid
  )
  or (
    select count(*) from public.interview_participants waiting
    where waiting.session_id = $1::uuid and waiting.admission_status = 'pending'
  ) < $4::int
on conflict (session_id, profile_id) do update set
  -- Kicked guests cannot overwrite their display name or keep an idle session alive.
  display_name = case
    when public.interview_participants.admission_status = 'kicked' then public.interview_participants.display_name
    else excluded.display_name
  end,
  last_seen_at = case
    when public.interview_participants.admission_status = 'kicked' then public.interview_participants.last_seen_at
    else now()
  end,
  admission_status = case
    when public.interview_participants.admission_status = 'kicked' then 'kicked'
    when public.interview_participants.admission_status = 'approved' then 'approved'
    else 'pending'
  end
returning profile_id::text, role, admission_status, display_name, first_joined_at, last_seen_at`,
		sid, pid, name, maxPending,
	).Scan(&outProfileID, &p.Role, &p.AdmissionStatus, &p.DisplayName, &firstJoined, &lastAt)
	if database.IsNoRows(err) {
		return nil, ErrWaitingRoomFull
	}
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	p.ProfileID = outProfileID
	p.FirstJoinedAt = firstJoined.Time
	p.LastSeenAt = lastAt.Time
	return &p, nil
}

func (r *Repository) GetParticipant(
	ctx context.Context, sessionID, profileID string,
) (*InterviewParticipant, error) {
	sid, ok := database.ResourceUUID(sessionID)
	if !ok {
		return nil, nil
	}
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	row, err := r.db.Q.GetInterviewParticipant(ctx, postgres.GetInterviewParticipantParams{
		SessionID: sid,
		ProfileID: pid,
	})
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	p := participantFromGet(row)
	return &p, nil
}

func (r *Repository) UpdateParticipantAdmission(
	ctx context.Context, sessionID, profileID, status string,
) (*InterviewParticipant, bool, error) {
	sid, ok := database.ResourceUUID(sessionID)
	if !ok {
		return nil, false, nil
	}
	// A malformed profile id names no participant: not found, not a 500.
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, false, nil
	}
	switch status {
	case AdmissionPending, AdmissionApproved, AdmissionKicked:
	default:
		return nil, false, errors.New("invalid admission status")
	}
	row, err := r.db.Q.SetInterviewParticipantAdmission(ctx, postgres.SetInterviewParticipantAdmissionParams{
		AdmissionStatus: status,
		SessionID:       sid,
		ProfileID:       pid,
	})
	if database.IsNoRows(err) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	p := participantFromSet(row)
	return &p, true, nil
}

// ApproveParticipantWithinLimit approves a guest unless the board already
// holds limit other approved guests (ErrGuestLimitReached). The count and the
// approval share one transaction under a per-board lock: counted apart,
// parallel approvals each saw a free seat.
func (r *Repository) ApproveParticipantWithinLimit(
	ctx context.Context, sessionID, profileID string, limit int,
) (*InterviewParticipant, bool, error) {
	sid, ok := database.ResourceUUID(sessionID)
	if !ok {
		return nil, false, nil
	}
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, false, nil
	}
	var (
		participant *InterviewParticipant
		found       bool
	)
	err = r.withTxConn(ctx, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx,
			`select pg_advisory_xact_lock(hashtextextended('interview_board_guests:' || $1::uuid::text, 0))`, sid); err != nil {
			return err
		}
		var (
			approved        int
			alreadyApproved bool
		)
		if err := tx.QueryRow(ctx, `
select count(*)::int, coalesce(bool_or(profile_id = $2), false)
from public.interview_participants
where session_id = $1 and role <> 'host' and admission_status = 'approved'`, sid, pid).Scan(&approved, &alreadyApproved); err != nil {
			return err
		}
		if !alreadyApproved && approved >= limit {
			return ErrGuestLimitReached
		}
		row, err := r.db.Q.WithTx(tx).SetInterviewParticipantAdmission(ctx, postgres.SetInterviewParticipantAdmissionParams{
			AdmissionStatus: AdmissionApproved,
			SessionID:       sid,
			ProfileID:       pid,
		})
		if database.IsNoRows(err) {
			return nil
		}
		if err != nil {
			return err
		}
		p := participantFromSet(row)
		participant, found = &p, true
		return nil
	})
	return participant, found, err
}
