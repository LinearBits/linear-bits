package youtubestudio

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
)

const maxMemberCreativeDocuments = 500

type memberCreativeDocument struct {
	ID       string          `json:"id"`
	Document json.RawMessage `json:"document"`
	Revision int64           `json:"revision"`
}

type memberCreativeDocumentStore interface {
	List(context.Context, string, string) ([]memberCreativeDocument, error)
	Put(context.Context, string, string, string, json.RawMessage, int64) (int64, error)
	Delete(context.Context, string, string, string, int64) error
}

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

func validMemberCreativeDocument(kind, id string, raw json.RawMessage) bool {
	limit := 32 << 10
	if kind == "article" {
		limit = 1 << 20
	}
	if !memberScriptID.MatchString(id) || len(raw) == 0 || len(raw) > limit {
		return false
	}
	var data struct {
		ID    string `json:"id"`
		Slug  string `json:"slug"`
		Title string `json:"title"`
		Name  string `json:"name"`
		URL   string `json:"url"`
	}
	if json.Unmarshal(raw, &data) != nil {
		return false
	}
	if kind == "article" {
		return data.Slug == id && strings.TrimSpace(data.Title) != "" && len(data.Title) <= 200
	}
	return data.ID == id && strings.TrimSpace(data.Name) != "" && len(data.Name) <= 200 && strings.HasPrefix(data.URL, "https://")
}

func (h *Handler) memberCreativeStorage(w http.ResponseWriter) memberCreativeDocumentStore {
	if h.memberCreativeStore != nil {
		return h.memberCreativeStore
	}
	if h.db == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "studio storage unavailable")
		return nil
	}
	return memberCreativeDocumentDB{db: h.db}
}

func (h *Handler) handleMemberCreativeDocuments(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.memberStudioDocumentActor(w, r)
	if !ok {
		return
	}
	kind := r.PathValue("kind")
	if kind != "article" && kind != "resource" {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid document kind")
		return
	}
	store := h.memberCreativeStorage(w)
	if store == nil {
		return
	}
	items, err := store.List(r.Context(), actor.ID, kind)
	if err != nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "studio documents unavailable")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, items)
}

func (h *Handler) handleMemberCreativeDocument(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.memberStudioDocumentActor(w, r)
	if !ok {
		return
	}
	kind, id := r.PathValue("kind"), r.PathValue("id")
	if (kind != "article" && kind != "resource") || !memberScriptID.MatchString(id) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid document path")
		return
	}
	store := h.memberCreativeStorage(w)
	if store == nil {
		return
	}
	var input memberCreativeDocument
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, (1<<20)+4096))
	if err != nil || json.Unmarshal(body, &input) != nil || input.Revision < 0 || (input.ID != "" && input.ID != id) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid document payload")
		return
	}
	if r.Method == http.MethodPut {
		if !validMemberCreativeDocument(kind, id, input.Document) {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid document")
			return
		}
		next, err := store.Put(r.Context(), actor.ID, kind, id, input.Document, input.Revision)
		if errors.Is(err, errMemberScriptConflict) {
			httputil.WriteErr(w, http.StatusConflict, "document changed in another session")
			return
		}
		if errors.Is(err, errMemberScriptLimit) {
			httputil.WriteErr(w, http.StatusUnprocessableEntity,
				fmt.Sprintf("document limit reached: an account keeps at most %d of each kind; delete one to add another", maxMemberCreativeDocuments))
			return
		}
		if err != nil {
			httputil.WriteErr(w, http.StatusServiceUnavailable, "document could not be saved")
			return
		}
		httputil.WriteJSON(w, http.StatusOK, memberCreativeDocument{ID: id, Document: input.Document, Revision: next})
		return
	}
	if len(input.Document) > 0 || input.Revision < 1 {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid delete request")
		return
	}
	if err := store.Delete(r.Context(), actor.ID, kind, id, input.Revision); errors.Is(err, errMemberScriptConflict) {
		httputil.WriteErr(w, http.StatusConflict, "document changed in another session")
	} else if err != nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "document could not be deleted")
	} else {
		w.WriteHeader(http.StatusNoContent)
	}
}

func (h *Handler) registerMemberCreativeDocumentRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/studio/youtube/documents/{kind}", h.handleMemberCreativeDocuments)
	mux.HandleFunc("PUT /api/studio/youtube/documents/{kind}/{id}", h.handleMemberCreativeDocument)
	mux.HandleFunc("DELETE /api/studio/youtube/documents/{kind}/{id}", h.handleMemberCreativeDocument)
}
