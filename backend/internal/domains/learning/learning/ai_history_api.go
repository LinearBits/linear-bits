package learning

import (
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"

	content "github.com/LinearBits/linear-bits/internal/platform/contentmodel"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

type learningAIHistoryEntry struct {
	ID            string               `json:"id"`
	ItemID        string               `json:"itemId"`
	Mode          string               `json:"mode"`
	HintLevel     int                  `json:"hintLevel,omitempty"`
	Text          string               `json:"text"`
	Citations     []LearningAICitation `json:"citations"`
	PolicyVersion string               `json:"policyVersion"`
	Provider      string               `json:"provider"`
	CreatedAt     time.Time            `json:"createdAt"`
}

func (h *Handler) authorizedLearningAIItem(
	w http.ResponseWriter,
	r *http.Request,
	owner *identitykit.Profile,
	itemID string,
) (*content.ContentItem, bool) {
	if h.aiGrounding == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "grounding unavailable")
		return nil, false
	}
	item, err := h.aiGrounding.PublicContentItemByID(r.Context(), itemID)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "grounding unavailable")
		return nil, false
	}
	if !learningAIItemPublic(item) {
		httputil.WriteErr(w, http.StatusPaymentRequired, "upgrade required")
		return nil, false
	}
	if h.aiItemGate == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "grounding unavailable")
		return nil, false
	}
	if h.aiItemGate.ItemLockedForProfile(r.Context(), owner, item) {
		httputil.WriteErr(w, http.StatusPaymentRequired, "upgrade required")
		return nil, false
	}
	return item, true
}

func (h *Handler) handleLearningAIHistory(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	owner, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	itemID := canonicalItemID(r.URL.Query().Get("itemId"))
	if itemID == "" || len(itemID) > 200 || strings.ContainsRune(itemID, 0) {
		httputil.WriteErr(w, http.StatusBadRequest, "itemId is required")
		return
	}
	limit := 20
	if raw := r.URL.Query().Get("limit"); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed < 1 || parsed > 50 {
			httputil.WriteErr(w, http.StatusBadRequest, "limit must be between 1 and 50")
			return
		}
		limit = parsed
	}
	item, ok := h.authorizedLearningAIItem(w, r, owner, itemID)
	if !ok {
		return
	}
	store, ok := h.repo.(learningAIHistoryStore)
	if !ok {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "saved guidance unavailable")
		return
	}
	grounding, cacheable, err := h.learningAIGroundingForItem(r.Context(), item)
	if err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "saved guidance unavailable")
		return
	}
	if !cacheable {
		httputil.WriteJSON(w, http.StatusOK, struct {
			Entries []learningAIHistoryEntry `json:"entries"`
		}{Entries: []learningAIHistoryEntry{}})
		return
	}
	contentHash := learningAIContentHash([]LearningAICitation{grounding})
	stored, err := store.ListLearningAIHistory(
		r.Context(), owner.ID, itemID, contentHash, LearningAIPolicyVersion, learningAIPolicyHash(), limit,
	)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "saved guidance unavailable")
		return
	}
	entries := make([]learningAIHistoryEntry, 0, len(stored))
	for _, reply := range stored {
		if strings.TrimSpace(reply.Text) == "" || learningAILeaksSolution(
			LearningAIRequest{Mode: reply.Mode, ItemID: itemID}, reply.Text,
		) {
			continue
		}
		entries = append(entries, learningAIHistoryEntry{
			ID: reply.ID, ItemID: reply.ItemID, Mode: reply.Mode, HintLevel: reply.HintLevel,
			Text: reply.Text, Citations: []LearningAICitation{{ID: item.ID, Title: item.Title}},
			PolicyVersion: reply.PolicyVersion, Provider: reply.Provider,
			CreatedAt: reply.UpdatedAt,
		})
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		Entries []learningAIHistoryEntry `json:"entries"`
	}{Entries: entries})
}

func (h *Handler) handleDeleteLearningAIHistory(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	parsed, err := uuid.Parse(strings.TrimSpace(r.PathValue("id")))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid saved guidance id")
		return
	}
	// uuid.Parse also takes urn:uuid: and {…} spellings that Postgres's uuid
	// input rejects; the store gets the canonical form.
	id := parsed.String()
	store, ok := h.repo.(learningAIHistoryStore)
	if !ok {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "saved guidance unavailable")
		return
	}
	if err := store.DeleteLearningAIHistory(r.Context(), owner.ID, id); err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "saved guidance unavailable")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) handleClearLearningAIHistory(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.repo.(learningAIHistoryStore)
	if !ok {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "saved guidance unavailable")
		return
	}
	if err := store.ClearLearningAIHistory(r.Context(), owner.ID); err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "saved guidance unavailable")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
