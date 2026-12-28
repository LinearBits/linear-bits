package content

import (
	"errors"
	"net/http"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

func validateBrowseCategoryMode(w http.ResponseWriter, body BrowseCategoryInput) bool {
	if body.ItemMode != nil && *body.ItemMode != "problems" && *body.ItemMode != "curriculum" {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid item mode")
		return false
	}
	if body.CurriculumContract != nil &&
		*body.CurriculumContract != "teach-practice-assess" &&
		*body.CurriculumContract != "lesson-only" {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid curriculum contract")
		return false
	}
	return true
}

// normalizeBrowseTrackCategoryIDs trims, drops blanks, and dedupes the
// membership list; nil stays nil ("leave memberships unchanged").
func normalizeBrowseTrackCategoryIDs(body *BrowseTrackInput) {
	if body.CategoryIDs == nil {
		return
	}
	ids := make([]string, 0, len(body.CategoryIDs))
	for _, id := range body.CategoryIDs {
		ids = append(ids, sanitizeID(id))
	}
	body.CategoryIDs = dedupeNonEmptyIDs(ids)
}

// normalizeBrowseCategorySources trims source ids and drops blank courses (the
// store skipped those anyway). A course listed twice is refused: it is the
// table's primary key, so the store answered it with a 500.
func normalizeBrowseCategorySources(body *BrowseCategoryInput) error {
	if body.Sources == nil {
		return nil
	}
	sources := make([]BrowseCategorySource, 0, len(body.Sources))
	seen := make(map[string]struct{}, len(body.Sources))
	for _, src := range body.Sources {
		courseID := sanitizeID(src.CourseID)
		if courseID == "" {
			continue
		}
		if _, dup := seen[courseID]; dup {
			return errors.New("sources may list each courseId once")
		}
		seen[courseID] = struct{}{}
		var topicIDs []string
		if len(src.TopicIDs) > 0 {
			ids := make([]string, 0, len(src.TopicIDs))
			for _, id := range src.TopicIDs {
				ids = append(ids, sanitizeID(id))
			}
			if topicIDs = dedupeNonEmptyIDs(ids); len(topicIDs) == 0 {
				topicIDs = nil
			}
		}
		sources = append(sources, BrowseCategorySource{CourseID: courseID, TopicIDs: topicIDs})
	}
	body.Sources = sources
	return nil
}

// writeBrowseTrackErr answers a track write naming a category that does not
// exist as the client error it is.
func writeBrowseTrackErr(w http.ResponseWriter, err error, msg string) {
	if foreignKeyViolation(err) {
		httputil.WriteErr(w, http.StatusBadRequest, "categoryIds reference an unknown category")
		return
	}
	httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, msg)
}

func (h *Handler) handleCreateBrowseTrack(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	var body BrowseTrackInput
	if !decodeJSON(w, r, &body) {
		return
	}
	body.ID = sanitizeID(body.ID)
	body.Title = sanitizeTitle(body.Title, body.ID)
	if body.ID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "id required")
		return
	}
	normalizeBrowseTrackCategoryIDs(&body)
	if h.conflictIfExists(w, r, "browse_track", body.ID) {
		return
	}
	t, err := h.repo.UpsertBrowseTrack(r.Context(), body)
	if err != nil {
		writeBrowseTrackErr(w, err, "create failed")
		return
	}
	h.recordContentAudit(actor, r, "create", "browse_tracks", t.ID, t.Title)
	httputil.WriteJSON(w, http.StatusOK, t)
}

func (h *Handler) handleUpdateBrowseTrack(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	var body BrowseTrackInput
	if !decodeJSON(w, r, &body) {
		return
	}
	if body.Title != "" {
		body.Title = sanitizeTitle(body.Title, id)
	}
	normalizeBrowseTrackCategoryIDs(&body)
	t, err := h.repo.UpdateBrowseTrack(r.Context(), id, body)
	if err != nil {
		writeBrowseTrackErr(w, err, "update failed")
		return
	}
	if t == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	h.recordContentAudit(actor, r, "update", "browse_tracks", t.ID, t.Title)
	httputil.WriteJSON(w, http.StatusOK, t)
}

func (h *Handler) handleDeleteBrowseTrack(w http.ResponseWriter, r *http.Request) {
	actor, allowed := h.deleteAdminProfile(w, r)
	if !allowed {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	ok, err := h.deleteContentWithAudit(actor, r, "browse_tracks", id, h.repo.DeleteBrowseTrack)
	if writeNotFoundIf(w, ok, err) {
		return
	}
	writeOK(w)
}

func (h *Handler) handleCreateBrowseCategory(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	var body BrowseCategoryInput
	if !decodeJSON(w, r, &body) {
		return
	}
	if !validateBrowseCategoryMode(w, body) {
		return
	}
	if writeBadRequest(w, normalizeBrowseCategorySources(&body)) {
		return
	}
	body.ID = sanitizeID(body.ID)
	body.Title = sanitizeTitle(body.Title, body.ID)
	if body.ID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "id required")
		return
	}
	if h.conflictIfExists(w, r, "browse_category", body.ID) {
		return
	}
	c, err := h.repo.UpsertBrowseCategory(r.Context(), body)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "create failed")
		return
	}
	h.recordContentAudit(actor, r, "create", "browse_categories", c.ID, c.Title)
	httputil.WriteJSON(w, http.StatusOK, c)
}

func (h *Handler) handleUpdateBrowseCategory(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	var body BrowseCategoryInput
	if !decodeJSON(w, r, &body) {
		return
	}
	if !validateBrowseCategoryMode(w, body) {
		return
	}
	if writeBadRequest(w, normalizeBrowseCategorySources(&body)) {
		return
	}
	if body.Title != "" {
		body.Title = sanitizeTitle(body.Title, id)
	}
	c, err := h.repo.UpdateBrowseCategory(r.Context(), id, body)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update failed")
		return
	}
	if c == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	h.recordContentAudit(actor, r, "update", "browse_categories", c.ID, c.Title)
	httputil.WriteJSON(w, http.StatusOK, c)
}

func (h *Handler) handleDeleteBrowseCategory(w http.ResponseWriter, r *http.Request) {
	actor, allowed := h.deleteAdminProfile(w, r)
	if !allowed {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	ok, err := h.deleteContentWithAudit(actor, r, "browse_categories", id, h.repo.DeleteBrowseCategory)
	if writeNotFoundIf(w, ok, err) {
		return
	}
	writeOK(w)
}

func (h *Handler) handleArchiveBrowseCategory(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	ok, err := h.repo.ArchiveBrowseCategory(r.Context(), id)
	if writeNotFoundIf(w, ok, err) {
		return
	}
	h.recordContentAudit(actor, r, "archive", "browse_categories", id, "")
	writeOK(w)
}

func (h *Handler) handleUnarchiveBrowseCategory(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	ok, err := h.repo.UnarchiveBrowseCategory(r.Context(), id)
	if writeNotFoundIf(w, ok, err) {
		return
	}
	h.recordContentAudit(actor, r, "unarchive", "browse_categories", id, "")
	writeOK(w)
}
