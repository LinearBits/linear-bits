package youtubestudio

import (
	"context"
	"encoding/json"
	"errors"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
)

type memberCreativeDocumentDB struct{ db *database.DB }

func (s memberCreativeDocumentDB) List(ctx context.Context, owner, kind string) ([]memberCreativeDocument, error) {
	uid, err := database.ParseUUID(owner)
	if err != nil {
		return nil, err
	}
	// Capped, not refused, like the YouTube scripts list.
	rows, err := s.db.Pool().Query(ctx, `
		SELECT document_id, document, revision
		FROM public.member_video_creatives_documents
		WHERE owner_profile_id = $1 AND kind = $2
		ORDER BY updated_at DESC LIMIT $3`, uid, kind, maxMemberCreativeDocuments)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := make([]memberCreativeDocument, 0)
	total := 0
	for rows.Next() {
		var item memberCreativeDocument
		if err := rows.Scan(&item.ID, &item.Document, &item.Revision); err != nil {
			return nil, err
		}
		// Newest first, within the same response budget as the scripts list.
		if total += len(item.Document); total > maxMemberStudioListBytes {
			break
		}
		result = append(result, item)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return result, nil
}

func (s memberCreativeDocumentDB) Put(ctx context.Context, owner, kind, id string, document json.RawMessage, revision int64) (int64, error) {
	uid, err := database.ParseUUID(owner)
	if err != nil {
		return 0, err
	}
	// jsonb refuses a NUL (22P05); one in pasted text failed every save.
	if document, err = database.JSONBSafe(document); err != nil {
		return 0, err
	}
	var next int64
	if revision == 0 {
		key := "member_video_creatives_documents:" + strings.ToLower(owner) + ":" + kind
		err = insertUnderOwnerCap(ctx, s.db, key, func(tx pgx.Tx) error {
			err := tx.QueryRow(ctx, `
				INSERT INTO public.member_video_creatives_documents (owner_profile_id, kind, document_id, document)
				SELECT $1, $2, $3, $4::jsonb
				WHERE (SELECT count(*) FROM public.member_video_creatives_documents
				       WHERE owner_profile_id = $1 AND kind = $2) < $5
				ON CONFLICT DO NOTHING RETURNING revision`, uid, kind, id, document, maxMemberCreativeDocuments).Scan(&next)
			if errors.Is(err, pgx.ErrNoRows) {
				return capOrConflict(ctx, tx, `SELECT EXISTS (SELECT 1 FROM public.member_video_creatives_documents
					WHERE owner_profile_id = $1 AND kind = $2 AND document_id = $3)`, uid, kind, id)
			}
			return err
		})
	} else {
		err = s.db.Pool().QueryRow(ctx, `
			UPDATE public.member_video_creatives_documents
			SET document = $5::jsonb, revision = revision + 1, updated_at = now()
			WHERE owner_profile_id = $1 AND kind = $2 AND document_id = $3 AND revision = $4
			RETURNING revision`, uid, kind, id, revision, document).Scan(&next)
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, errMemberScriptConflict
	}
	return next, err
}

func (s memberCreativeDocumentDB) Delete(ctx context.Context, owner, kind, id string, revision int64) error {
	uid, err := database.ParseUUID(owner)
	if err != nil {
		return err
	}
	tag, err := s.db.Pool().Exec(ctx, `
		DELETE FROM public.member_video_creatives_documents
		WHERE owner_profile_id = $1 AND kind = $2 AND document_id = $3 AND revision = $4`, uid, kind, id, revision)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return errMemberScriptConflict
	}
	return nil
}
