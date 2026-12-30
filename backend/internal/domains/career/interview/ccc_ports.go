package interview

import (
	"context"
	"strings"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// EndedSessionRef identifies an interview session transitioned to ended so
// callers can revoke its realtime room post-commit.
type EndedSessionRef struct {
	ID       string
	RoomCode string
}

// EndSessionsForBookingTx ends active interview sessions bound to bookingID
// (or linkedSessionID when the booking references an interview session id)
// inside the caller's transaction/DBTX.
func EndSessionsForBookingTx(ctx context.Context, q database.DBTX, bookingID, linkedSessionID string) ([]EndedSessionRef, error) {
	var linked pgtype.UUID
	if trimmed := strings.TrimSpace(linkedSessionID); trimmed != "" {
		if parsed, err := database.ParseUUID(trimmed); err == nil {
			linked = parsed
		}
	}
	rows, err := q.Query(ctx, `
update collab.interview_sessions s
set status = 'ended', ended_at = coalesce(s.ended_at, now()), updated_at = now()
where s.status <> 'ended'
  and (
    s.calendly_booking_id = $1::uuid::text
    or (s.purpose = 'interview' and $2::uuid is not null and s.id = $2::uuid)
  )
returning s.id::text, coalesce(s.room_code, '')`, bookingID, linked)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var ended []EndedSessionRef
	for rows.Next() {
		var ref EndedSessionRef
		if err := rows.Scan(&ref.ID, &ref.RoomCode); err != nil {
			return nil, err
		}
		ended = append(ended, ref)
	}
	return ended, rows.Err()
}

// RoomCodeClaimed reports whether any interview session holds roomCode.
func RoomCodeClaimed(ctx context.Context, q database.DBTX, roomCode string) (bool, error) {
	var claimed bool
	err := q.QueryRow(ctx, `
select exists (
  select 1 from collab.interview_sessions s
  where s.room_code = $1
)`, roomCode).Scan(&claimed)
	return claimed, err
}

// FilterProtectedYjsDocs returns the subset of candidates protected because a
// study or active interview session references them by docPrefix+id or room_code.
func FilterProtectedYjsDocs(ctx context.Context, q database.DBTX, docPrefix string, candidates []string) (map[string]bool, error) {
	out := make(map[string]bool)
	if len(candidates) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select $2 || s.id::text
from collab.interview_sessions s
where (s.purpose = 'study' or s.status = 'active')
  and ($2 || s.id::text) = any($1::text[])
union
select s.room_code
from collab.interview_sessions s
where (s.purpose = 'study' or s.status = 'active')
  and s.room_code = any($1::text[])`, candidates, docPrefix)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			return nil, err
		}
		out[name] = true
	}
	return out, rows.Err()
}

// SessionRoomClaimGuardSQL returns the SQL predicate confirming no other
// interview session claims roomExpr (parameterised by $1).
func SessionRoomClaimGuardSQL(roomExpr string) string {
	return `not exists (
		        select 1 from collab.interview_sessions s
		        where s.room_code = ` + roomExpr + ` and s.owner_profile_id is distinct from $1
		      )`
}

// SessionOwnedRoomDocsSQL returns the SQL union subqueries yielding interview
// doc names and unshared room codes owned by profile $1.
func SessionOwnedRoomDocsSQL(extraGuards ...string) string {
	var b strings.Builder
	b.WriteString(`select 'interview:' || id::text from collab.interview_sessions
		    where owner_profile_id = $1
		   union
		   select s.room_code from collab.interview_sessions s
		    where s.owner_profile_id = $1 and s.room_code is not null`)
	for _, g := range extraGuards {
		b.WriteString("\n\t\t      and ")
		b.WriteString(g)
	}
	b.WriteString(`
		      and not exists (
		        select 1 from collab.interview_sessions other
		        where other.room_code = s.room_code and other.owner_profile_id is distinct from $1
		      )`)
	return b.String()
}
