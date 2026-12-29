package youtubestudio

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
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
		return data.Slug == id && strings.TrimSpace(data.Title) != "" && utf8.RuneCountInString(data.Title) <= 200
	}
	return data.ID == id && strings.TrimSpace(data.Name) != "" && utf8.RuneCountInString(data.Name) <= 200 && strings.HasPrefix(data.URL, "https://")
}

func (h *Handler) memberCreativeStorage(_ http.ResponseWriter) memberCreativeDocumentStore {
	if h.memberCreativeStore != nil {
		return h.memberCreativeStore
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
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "studio documents unavailable")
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
	if err != nil {
		writeStudioDecodeError(w, err, "invalid document payload")
		return
	}
	if json.Unmarshal(body, &input) != nil || input.Revision < 0 || (input.ID != "" && input.ID != id) {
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
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "document could not be saved")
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
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "document could not be deleted")
	} else {
		w.WriteHeader(http.StatusNoContent)
	}
}

func (h *Handler) registerMemberCreativeDocumentRoutes(mux httproute.Router) {
	user := httproute.With(mux, httproute.Access(httproute.User))
	user.HandleFunc("GET /api/studio/youtube/documents/{kind}", h.handleMemberCreativeDocuments)
	user.HandleFunc("PUT /api/studio/youtube/documents/{kind}/{id}", h.handleMemberCreativeDocument)
	user.HandleFunc("DELETE /api/studio/youtube/documents/{kind}/{id}", h.handleMemberCreativeDocument)
}
