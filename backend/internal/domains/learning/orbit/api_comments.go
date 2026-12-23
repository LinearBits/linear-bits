package orbit

import (
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

func (h *Handler) handleListComments(w http.ResponseWriter, r *http.Request) {
	store, ok := h.store(w)
	if !ok {
		return
	}
	entityType, entityID, ok := h.entity(w, r)
	if !ok {
		return
	}
	before, beforeID, ok := commentsCursor(w, r)
	if !ok {
		return
	}
	limit := pageLimit(r)
	comments, err := store.ListComments(r.Context(), entityType, entityID, before, beforeID, limit)
	if err != nil {
		h.fail(w, r, err, "orbit read failed")
		return
	}
	viewer := h.viewer(r)
	shown := stampMine(publicComments(threadComments(entityType, comments)), viewer)
	maskProfileIDs(entityType, entityID, viewer, nil, shown)
	body := map[string]any{"comments": shown}
	if len(comments) == limit && limit > 0 {
		last := comments[len(comments)-1]
		body["nextBefore"] = last.CreatedAt
		body["nextBeforeId"] = last.ID
	}
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, body)
}

// handleListMyComments is the signed-in author's own comments across every
// entity — the read behind "My comments" on the learner's pad.
func (h *Handler) handleListMyComments(w http.ResponseWriter, r *http.Request) {
	store, ok := h.store(w)
	if !ok {
		return
	}
	p, ok := h.author(w, r)
	if !ok {
		return
	}
	before, beforeID, ok := commentsCursor(w, r)
	if !ok {
		return
	}
	limit := pageLimit(r)
	comments, err := store.ListCommentsByAuthor(r.Context(), p.ID, before, beforeID, limit)
	if err != nil {
		h.fail(w, r, err, "orbit read failed")
		return
	}
	body := map[string]any{
		"comments": stampMine(publicComments(comments), p),
	}
	if len(comments) == limit && limit > 0 {
		last := comments[len(comments)-1]
		body["nextBefore"] = last.CreatedAt
		body["nextBeforeId"] = last.ID
	}
	w.Header().Set("Cache-Control", "private, no-store")
	httputil.WriteJSON(w, http.StatusOK, body)
}

func (h *Handler) handlePostComment(w http.ResponseWriter, r *http.Request) {
	p, ok := h.author(w, r)
	if !ok {
		return
	}
	store, ok := h.store(w)
	if !ok {
		return
	}
	entityType, entityID, ok := h.entity(w, r)
	if !ok {
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxRequestBody)
	var in struct {
		Body     string `json:"body"`
		Reaction string `json:"reaction"`
	}
	if !decode(w, r, &in) {
		return
	}
	body, ok := normalizeBody(in.Body)
	if !ok {
		httputil.WriteErr(w, http.StatusBadRequest, "comment body is required")
		return
	}
	votes := OffersReactions(entityType)
	reaction := ""
	if strings.TrimSpace(in.Reaction) != "" {
		if !votes {
			httputil.WriteErr(w, http.StatusBadRequest, "this discussion takes comments only")
			return
		}
		if reaction, ok = normalizeReaction(in.Reaction); !ok {
			httputil.WriteErr(w, http.StatusBadRequest, "reaction must be one of "+strings.Join(ReactionOrder, ", "))
			return
		}
	}
	if !h.visible(w, r, store, entityType, entityID) {
		return
	}
	ctx := r.Context()
	since := h.clock().Add(-commentBudgetWindow)
	// An early refusal, so a spent budget does not still move the reaction; the
	// insert below is what enforces it.
	recent, err := store.RecentCommentCount(ctx, p.ID, since)
	if err != nil {
		h.fail(w, r, err, "comment write failed")
		return
	}
	if recent >= commentBudget {
		writeCommentBudgetSpent(w)
		return
	}
	vote := reaction != ""
	if !vote && votes {
		// No grade in the body: the remark still carries the author's current
		// shell, so the thread reads "Hard · …" without a second lookup.
		if reaction, err = store.MyReaction(ctx, entityType, entityID, p.ID); err != nil {
			h.fail(w, r, err, "orbit read failed")
			return
		}
	}
	comment, err := store.InsertCommentWithinBudget(ctx, entityType, entityID, p.ID, reaction, body, vote, since, commentBudget)
	if errors.Is(err, ErrCommentBudget) {
		writeCommentBudgetSpent(w)
		return
	}
	if err != nil {
		h.fail(w, r, err, "comment write failed")
		return
	}
	comment = publicComment(comment)
	comment.Mine = true
	counts := map[string]int{}
	if votes {
		if counts, err = store.Levels(ctx, entityType, entityID); err != nil {
			h.fail(w, r, err, "orbit read failed")
			return
		}
	}
	httputil.WriteJSON(w, http.StatusCreated, createCommentResponse{
		Comment: comment,
		Levels:  levels(counts),
		Mine:    optionalReaction(reaction),
	})
}

type createCommentResponse struct {
	Comment Comment      `json:"comment"`
	Levels  []LevelCount `json:"levels"`
	Mine    *string      `json:"mine"`
}

type commentResponse struct {
	Comment Comment `json:"comment"`
}

func writeCommentBudgetSpent(w http.ResponseWriter) {
	w.Header().Set("Retry-After", strconv.Itoa(int(commentBudgetWindow.Seconds())))
	httputil.WriteErr(w, http.StatusTooManyRequests, "too many comments — try again in a few minutes")
}

func (h *Handler) handleEditComment(w http.ResponseWriter, r *http.Request) {
	p, ok := h.author(w, r)
	if !ok {
		return
	}
	store, ok := h.store(w)
	if !ok {
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxRequestBody)
	var in struct {
		Body string `json:"body"`
	}
	if !decode(w, r, &in) {
		return
	}
	body, ok := normalizeBody(in.Body)
	if !ok {
		httputil.WriteErr(w, http.StatusBadRequest, "comment body is required")
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "comment id is required")
		return
	}
	comment, err := store.UpdateComment(r.Context(), id, p.ID, body)
	if errors.Is(err, ErrNotFound) {
		// Ownership is answered with 404, not 403: confirming that someone
		// else's comment exists by id is itself a leak.
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if err != nil {
		h.fail(w, r, err, "comment write failed")
		return
	}
	comment = publicComment(comment)
	comment.Mine = true
	httputil.WriteJSON(w, http.StatusOK, commentResponse{Comment: comment})
}

func (h *Handler) handleDeleteComment(w http.ResponseWriter, r *http.Request) {
	p, ok := h.author(w, r)
	if !ok {
		return
	}
	store, ok := h.store(w)
	if !ok {
		return
	}
	ctx := r.Context()
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "comment id is required")
		return
	}
	existing, err := store.GetComment(ctx, id)
	if errors.Is(err, ErrNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if err != nil {
		h.fail(w, r, err, "orbit read failed")
		return
	}
	own := existing.authorID != "" && existing.authorID == p.ID
	if !own && !canModerate(p) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	deleted, err := store.SoftDeleteComment(ctx, id, p.ID, own)
	if err != nil {
		h.fail(w, r, err, "comment write failed")
		return
	}
	if !deleted {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if !own {
		audit.Record(ctx, h.audit, p, r, "orbit.comment.delete", "orbit_comments", id,
			"removed a learner comment on "+existing.EntityType+" "+existing.EntityID)
	}
	w.WriteHeader(http.StatusNoContent)
}
