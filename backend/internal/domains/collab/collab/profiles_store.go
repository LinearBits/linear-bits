package collab

import (
	"context"
	"errors"
	"strings"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

var errPersonalRoomCodeExhausted = errors.New("collab: exhausted personal room code retries")

// PersonalRoomCodeClaimedByOther reports whether another profile already holds
// roomCode as their personal_room_code in collab.collab_profiles.
func PersonalRoomCodeClaimedByOther(ctx context.Context, q database.DBTX, roomCode, excludeProfileID string) (bool, error) {
	if strings.TrimSpace(roomCode) == "" {
		return false, nil
	}
	var excludeUID pgtype.UUID
	if trimmed := strings.TrimSpace(excludeProfileID); trimmed != "" {
		parsed, err := database.ParseUUID(trimmed)
		if err != nil {
			return false, err
		}
		excludeUID = parsed
	}
	var claimed bool
	err := q.QueryRow(ctx, `
		select exists (
		  select 1 from collab.collab_profiles cp
		  where cp.personal_room_code = $1
		    and ($2::uuid is null or cp.user_id is distinct from $2::uuid)
		)`, roomCode, excludeUID).Scan(&claimed)
	return claimed, err
}

// FilterPersonalRoomCodes returns the subset of candidates that match any user's
// personal_room_code in collab.collab_profiles.
func FilterPersonalRoomCodes(ctx context.Context, q database.DBTX, candidates []string) (map[string]bool, error) {
	out := make(map[string]bool)
	if len(candidates) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
		select distinct personal_room_code
		from collab.collab_profiles
		where personal_room_code = any($1::text[])`, candidates)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var code string
		if err := rows.Scan(&code); err != nil {
			return nil, err
		}
		out[code] = true
	}
	return out, rows.Err()
}

// PersonalRoomOwnedSQL returns the SQL subquery selecting user $1's personal
// room code when not already claimed by another user.
func PersonalRoomOwnedSQL(extraGuards ...string) string {
	var b strings.Builder
	b.WriteString(`select cp.personal_room_code from collab.collab_profiles cp
		    where cp.user_id = $1 and cp.personal_room_code is not null
		      and not exists (
		        select 1 from collab.collab_profiles other
		        where other.personal_room_code = cp.personal_room_code and other.user_id is distinct from $1
		      )`)
	for _, g := range extraGuards {
		if strings.TrimSpace(g) != "" {
			b.WriteString("\n\t\t      and ")
			b.WriteString(g)
		}
	}
	return b.String()
}

// PersonalRoomClaimGuardSQL returns a SQL predicate confirming no other user in
// collab.collab_profiles holds roomExpr (parameterised by $1 = user_id).
func PersonalRoomClaimGuardSQL(roomExpr string) string {
	return `not exists (
		        select 1 from collab.collab_profiles other
		        where other.personal_room_code = ` + roomExpr + ` and other.user_id is distinct from $1
		      )`
}

// PersonalRoomCodeByIDs returns user_id -> personal_room_code for ids.
func PersonalRoomCodeByIDs(ctx context.Context, q database.DBTX, ids []string) (map[string]string, error) {
	out := make(map[string]string, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
		select user_id::text, coalesce(personal_room_code, '')
		from collab.collab_profiles
		where user_id = any($1::uuid[])`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id, code string
		if err := rows.Scan(&id, &code); err != nil {
			return nil, err
		}
		out[id] = code
	}
	return out, rows.Err()
}

// EnsurePersonalRoomCode returns or assigns user_id's personal_room_code in
// collab.collab_profiles.
func EnsurePersonalRoomCode(ctx context.Context, q database.DBTX, uid pgtype.UUID) (string, error) {
	var code pgtype.Text
	err := q.QueryRow(ctx, `
		select personal_room_code from collab.collab_profiles where user_id = $1`, uid).Scan(&code)
	if err == nil && code.Valid && code.String != "" {
		return code.String, nil
	}
	if err != nil && !database.IsNoRows(err) {
		return "", err
	}
	for range 16 {
		candidate, err := database.NewPersonalRoomCode()
		if err != nil {
			return "", err
		}
		var saved pgtype.Text
		err = q.QueryRow(ctx, `
			insert into collab.collab_profiles (user_id, personal_room_code)
			values ($1, $2)
			on conflict (user_id) do update
			  set personal_room_code = coalesce(collab.collab_profiles.personal_room_code, excluded.personal_room_code),
			      updated_at = now()
			returning personal_room_code`, uid, candidate).Scan(&saved)
		if database.IsUniqueViolation(err) {
			continue
		}
		if err != nil {
			return "", err
		}
		return saved.String, nil
	}
	return "", errPersonalRoomCodeExhausted
}
