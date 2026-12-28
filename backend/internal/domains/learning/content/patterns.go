package content

import (
	"context"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

func (h *Handler) handleListPatterns(w http.ResponseWriter, r *http.Request) {
	cards, err := h.cache.loadPublicPatternCards(r.Context(), func(ctx context.Context) ([]PatternCard, error) {
		if h.repo == nil {
			return nil, errContentStoreUnavailable
		}
		return h.repo.ListPatternCards(ctx, false)
	})
	if err != nil {
		if requestWasCanceled(r, err) {
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if cards == nil {
		cards = []PatternCard{}
	}
	setBrowseNoStore(w)
	httputil.WriteJSON(w, http.StatusOK, cards)
}

func (h *Handler) handleAdminListPatterns(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.viewerProfile(w, r); !ok {
		return
	}
	cards, err := h.repo.ListPatternCards(r.Context(), true)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if cards == nil {
		cards = []PatternCard{}
	}
	setBrowseNoStore(w)
	httputil.WriteJSON(w, http.StatusOK, cards)
}

func (h *Handler) handleCreatePattern(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	var body PatternCardInput
	if !decodeJSON(w, r, &body) {
		return
	}
	body.ID = sanitizeID(body.ID)
	body.Title = sanitizeTitle(body.Title, body.ID)
	body.Idea = strings.TrimSpace(body.Idea)
	if body.ID == "" || body.Idea == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "id and idea required")
		return
	}
	if h.conflictIfExists(w, r, "pattern", body.ID) {
		return
	}
	c, err := h.repo.UpsertPatternCard(r.Context(), body)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "create failed")
		return
	}
	h.recordContentAudit(actor, r, "create", "pattern_cards", c.ID, c.Title)
	httputil.WriteJSON(w, http.StatusOK, c)
}

func (h *Handler) handleUpdatePattern(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	var body PatternCardInput
	if !decodeJSON(w, r, &body) {
		return
	}
	if body.Title != "" {
		body.Title = sanitizeTitle(body.Title, id)
	}
	if body.Idea != "" {
		body.Idea = strings.TrimSpace(body.Idea)
	}
	c, err := h.repo.UpdatePatternCard(r.Context(), id, body)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update failed")
		return
	}
	if c == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	h.recordContentAudit(actor, r, "update", "pattern_cards", c.ID, c.Title)
	httputil.WriteJSON(w, http.StatusOK, c)
}

func (h *Handler) handleDeletePattern(w http.ResponseWriter, r *http.Request) {
	actor, allowed := h.deleteAdminProfile(w, r)
	if !allowed {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	ok, err := h.deleteContentWithAudit(actor, r, "pattern_cards", id, h.repo.DeletePatternCard)
	if writeNotFoundIf(w, ok, err) {
		return
	}
	writeOK(w)
}

func (h *Handler) handleArchivePattern(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	ok, err := h.repo.ArchivePatternCard(r.Context(), id)
	if writeNotFoundIf(w, ok, err) {
		return
	}
	h.recordContentAudit(actor, r, "archive", "pattern_cards", id, "")
	writeOK(w)
}

func (h *Handler) handleUnarchivePattern(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	ok, err := h.repo.UnarchivePatternCard(r.Context(), id)
	if writeNotFoundIf(w, ok, err) {
		return
	}
	h.recordContentAudit(actor, r, "unarchive", "pattern_cards", id, "")
	writeOK(w)
}
