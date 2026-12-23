package youtubestudio

import (
	"context"
	"encoding/json"
	"errors"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
)

type memberYouTubeDB struct{ db *database.DB }

func (s memberYouTubeDB) List(ctx context.Context, owner string) ([]memberYouTubeRecord, error) {
	uid, err := database.ParseUUID(owner)
	if err != nil {
		return nil, err
	}
	// Capped, not refused: an account already past the cap (rows from before
	// creates were serialised) still loads its newest scripts.
	rows, err := s.db.Pool().Query(ctx, `
		SELECT document, revision
		FROM public.member_youtube_scripts
		WHERE owner_profile_id = $1
		ORDER BY updated_at DESC
		LIMIT $2`, uid, maxMemberScripts)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := make([]memberYouTubeRecord, 0)
	total := 0
	for rows.Next() {
		var item memberYouTubeRecord
		if err := rows.Scan(&item.Script, &item.Revision); err != nil {
			return nil, err
		}
		if total += len(item.Script); total > maxMemberStudioListBytes {
			break
		}
		result = append(result, item)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return result, nil
}

// insertUnderOwnerCap runs a capped insert while holding a transaction-scoped
// advisory lock on key. The insert's count(*) cap only sees committed rows, so
// creates racing at cap-1 each passed it and the account went past the cap;
// serialising them per owner makes the cap hold.
func insertUnderOwnerCap(ctx context.Context, db *database.DB, key string, insert func(pgx.Tx) error) error {
	return pgx.BeginFunc(ctx, db.Pool(), func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, key); err != nil {
			return err
		}
		return insert(tx)
	})
}

// capOrConflict tells why a capped insert wrote nothing: the id exists (a
// conflict with another session) or the owner is at the cap.
func capOrConflict(ctx context.Context, tx pgx.Tx, existsSQL string, args ...any) error {
	var exists bool
	if err := tx.QueryRow(ctx, existsSQL, args...).Scan(&exists); err != nil {
		return err
	}
	if exists {
		return errMemberScriptConflict
	}
	return errMemberScriptLimit
}

func (s memberYouTubeDB) Put(ctx context.Context, owner, id string, script json.RawMessage, revision int64) (int64, error) {
	uid, err := database.ParseUUID(owner)
	if err != nil {
		return 0, err
	}
	// A pasted transcript can carry a NUL, which jsonb refuses (22P05): every
	// autosave of that script failed as "storage unavailable".
	if script, err = database.JSONBSafe(script); err != nil {
		return 0, err
	}
	var next int64
	if revision == 0 {
		err = insertUnderOwnerCap(ctx, s.db, "member_youtube_scripts:"+strings.ToLower(owner), func(tx pgx.Tx) error {
			err := tx.QueryRow(ctx, `
				INSERT INTO public.member_youtube_scripts (owner_profile_id, script_id, document)
				SELECT $1, $2, $3::jsonb
				WHERE (SELECT count(*) FROM public.member_youtube_scripts WHERE owner_profile_id = $1) < $4
				ON CONFLICT DO NOTHING
				RETURNING revision`, uid, id, script, maxMemberScripts).Scan(&next)
			if errors.Is(err, pgx.ErrNoRows) {
				return capOrConflict(ctx, tx, `SELECT EXISTS (SELECT 1 FROM public.member_youtube_scripts
					WHERE owner_profile_id = $1 AND script_id = $2)`, uid, id)
			}
			return err
		})
	} else {
		err = s.db.Pool().QueryRow(ctx, `
			UPDATE public.member_youtube_scripts
			SET document = $4::jsonb, revision = revision + 1, updated_at = now()
			WHERE owner_profile_id = $1 AND script_id = $2 AND revision = $3
			RETURNING revision`, uid, id, revision, script).Scan(&next)
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, errMemberScriptConflict
	}
	return next, err
}

func (s memberYouTubeDB) Delete(ctx context.Context, owner, id string, revision int64) error {
	uid, err := database.ParseUUID(owner)
	if err != nil {
		return err
	}
	tag, err := s.db.Pool().Exec(ctx, `
		DELETE FROM public.member_youtube_scripts
		WHERE owner_profile_id = $1 AND script_id = $2 AND revision = $3`, uid, id, revision)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return errMemberScriptConflict
	}
	return nil
}
