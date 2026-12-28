package content

import (
	"errors"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

// ---- Items ----

func (h *Handler) handleCreateItem(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	var body ItemInput
	if !decodeJSON(w, r, &body) {
		return
	}
	body.ID = sanitizeID(body.ID)
	body.CourseID = sanitizeID(body.CourseID)
	if body.ID == "" || body.CourseID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "id and courseId required")
		return
	}
	if body.TopicID == nil || sanitizeID(*body.TopicID) == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "topicId required")
		return
	}
	if writeBadRequest(w, normalizeItemInput(&body, body.ID)) {
		return
	}
	if body.CreateProblem && (body.Kind == nil || *body.Kind != "problem" || body.ProblemID == nil || *body.ProblemID != body.ID) {
		httputil.WriteErr(w, http.StatusBadRequest, "createProblem requires a problem item with a matching problemId")
		return
	}
	if body.CreateProblem {
		access, err := resolveNewProblemAccess(body.Access, optionalDifficultyValue(body.Difficulty))
		if err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, err.Error())
			return
		}
		body.Access = access
	} else if strings.TrimSpace(body.Access) != "" {
		httputil.WriteErr(w, http.StatusBadRequest, "access is set only when createProblem creates the problem")
		return
	}
	if h.conflictIfExists(w, r, "item", body.ID) {
		return
	}
	var it *ContentItem
	var err error
	if body.CreateProblem {
		it, err = h.repo.CreateItemWithProblem(r.Context(), body)
	} else {
		it, err = h.repo.UpsertItem(r.Context(), body)
	}
	if err != nil {
		if errors.Is(err, errItemPlacement) {
			httputil.WriteErr(w, http.StatusBadRequest, err.Error())
			return
		}
		if foreignKeyViolation(err) {
			httputil.WriteErr(w, http.StatusBadRequest, "referenced course, topic, or problem does not exist")
			return
		}
		if writeCreateConflict(w, err) {
			return
		}
		if uniqueViolation(err) {
			httputil.WriteErr(w, http.StatusConflict, "an item or problem with this id already exists")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "create failed")
		return
	}
	if body.CreateProblem {
		h.invalidatePaywalls()
		h.recordContentAudit(actor, r, "create", "problems", it.ID, it.Title)
	}
	h.recordContentAudit(actor, r, "create", "items", it.ID, it.Title)
	httputil.WriteJSON(w, http.StatusOK, it)
}

func (h *Handler) handleUpdateItem(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	var body ItemInput
	if !decodeJSON(w, r, &body) {
		return
	}
	if body.CourseID != "" {
		body.CourseID = sanitizeID(body.CourseID)
	}
	if writeBadRequest(w, normalizeItemInput(&body, id)) {
		return
	}
	if body.ExpectedUpdatedAt == nil {
		logUnversionedContentWrite("items", id)
	}
	it, err := h.repo.UpdateItem(r.Context(), id, body)
	if err != nil {
		if errors.Is(err, errContentStale) {
			current, _ := h.repo.AdminContentItemByID(r.Context(), id)
			writeContentStale(w, "item", current)
			return
		}
		if errors.Is(err, errItemPlacement) {
			httputil.WriteErr(w, http.StatusBadRequest, err.Error())
			return
		}
		if foreignKeyViolation(err) {
			httputil.WriteErr(w, http.StatusBadRequest, "referenced course, topic, or problem does not exist")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update failed")
		return
	}
	if it == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if it.Kind == "problem" && body.Difficulty != nil {
		h.invalidatePaywalls()
	}
	h.recordContentAudit(actor, r, "update", "items", it.ID, it.Title)
	httputil.WriteJSON(w, http.StatusOK, it)
}

func (h *Handler) handleDeleteItem(w http.ResponseWriter, r *http.Request) {
	actor, allowed := h.deleteAdminProfile(w, r)
	if !allowed {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	ok, err := h.deleteContentWithAudit(actor, r, "items", id, h.repo.DeleteItem)
	if errors.Is(err, errItemHasLearnerRows) {
		httputil.WriteErr(w, http.StatusConflict, "archive this item instead: learners have progress under its id")
		return
	}
	if writeNotFoundIf(w, ok, err) {
		return
	}
	writeOK(w)
}

func (h *Handler) handleArchiveItem(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	ok, err := h.repo.ArchiveItem(r.Context(), id)
	if writeNotFoundIf(w, ok, err) {
		return
	}
	h.recordContentAudit(actor, r, "archive", "items", id, "")
	writeOK(w)
}

func (h *Handler) handleUnarchiveItem(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	ok, err := h.repo.UnarchiveItem(r.Context(), id)
	if writeNotFoundIf(w, ok, err) {
		return
	}
	h.recordContentAudit(actor, r, "unarchive", "items", id, "")
	writeOK(w)
}

func (h *Handler) handleReorderItem(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	var body ReorderItemInput
	if !decodeJSON(w, r, &body) {
		return
	}
	if body.Delta != -1 && body.Delta != 1 {
		httputil.WriteErr(w, http.StatusBadRequest, "delta must be -1 or 1")
		return
	}
	it, err := h.repo.ReorderItem(r.Context(), id, body.Delta)
	if errors.Is(err, errItemNoTopic) {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "reorder failed")
		return
	}
	if it == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	h.recordContentAudit(actor, r, "reorder", "items", it.ID, it.Title)
	httputil.WriteJSON(w, http.StatusOK, it)
}

// ---- Problems ----

func (h *Handler) handleCreateProblem(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	var body ProblemInput
	if !decodeJSON(w, r, &body) {
		return
	}
	body.ID = sanitizeID(body.ID)
	body.Title = sanitizeTitle(body.Title, body.ID)
	if body.ID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "id required")
		return
	}
	if writeBadRequest(w, normalizeProblemInput(&body, body.ID)) {
		return
	}
	access, err := resolveNewProblemAccess(body.Access, optionalDifficultyValue(body.Difficulty))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	body.Access = access
	if h.conflictIfExists(w, r, "problem", body.ID) {
		return
	}
	p, err := h.repo.UpsertProblem(r.Context(), body)
	if writeCreateConflict(w, err) {
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "create failed")
		return
	}
	h.invalidatePaywalls()
	h.recordContentAudit(actor, r, "create", "problems", p.ID, p.Title)
	httputil.WriteJSON(w, http.StatusOK, p)
}

func (h *Handler) handleUpdateProblem(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	var body ProblemInput
	if !decodeJSON(w, r, &body) {
		return
	}
	if writeBadRequest(w, normalizeProblemInput(&body, id)) {
		return
	}
	if body.ExpectedUpdatedAt == nil {
		logUnversionedContentWrite("problems", id)
	}
	p, err := h.repo.UpdateProblem(r.Context(), id, body)
	if errors.Is(err, errContentStale) {
		current, _ := h.repo.AdminContentProblemByID(r.Context(), id)
		writeContentStale(w, "problem", current)
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update failed")
		return
	}
	if p == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if body.Difficulty != nil {
		h.invalidatePaywalls()
	}
	h.recordContentAudit(actor, r, "update", "problems", p.ID, p.Title)
	httputil.WriteJSON(w, http.StatusOK, p)
}

func (h *Handler) handleDeleteProblem(w http.ResponseWriter, r *http.Request) {
	actor, allowed := h.deleteAdminProfile(w, r)
	if !allowed {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	ok, err := h.deleteContentWithAudit(actor, r, "problems", id, h.repo.DeleteProblem)
	if writeNotFoundIf(w, ok, err) {
		return
	}
	writeOK(w)
}

func (h *Handler) handleArchiveProblem(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	ok, err := h.repo.ArchiveProblem(r.Context(), id)
	if writeNotFoundIf(w, ok, err) {
		return
	}
	h.recordContentAudit(actor, r, "archive", "problems", id, "")
	writeOK(w)
}

func (h *Handler) handleUnarchiveProblem(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	ok, err := h.repo.UnarchiveProblem(r.Context(), id)
	if writeNotFoundIf(w, ok, err) {
		return
	}
	h.recordContentAudit(actor, r, "unarchive", "problems", id, "")
	writeOK(w)
}

// ---- Questions ----

func (h *Handler) handleCreateQuestion(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	var body QuestionInput
	if !decodeJSON(w, r, &body) {
		return
	}
	body.ID = sanitizeID(body.ID)
	if writeBadRequest(w, normalizeQuestionInput(&body, body.ID)) {
		return
	}
	if body.ID == "" || body.Prompt == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "id and prompt required")
		return
	}
	if body.ProblemID == nil || sanitizeID(*body.ProblemID) == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "problemId required")
		return
	}
	if len(body.Choices) == 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "choices required")
		return
	}
	if h.conflictIfExists(w, r, "question", body.ID) {
		return
	}
	q, err := h.repo.UpsertQuestion(r.Context(), body)
	if foreignKeyViolation(err) {
		httputil.WriteErr(w, http.StatusBadRequest, "problemId does not exist")
		return
	}
	if err != nil {
		if errors.Is(err, errQuizChoiceIDConflict) {
			httputil.WriteErr(w, http.StatusConflict, "choice id belongs to another question")
			return
		}
		if writeCreateConflict(w, err) {
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "create failed")
		return
	}
	h.recordContentAudit(actor, r, "create", "quiz_questions", q.ID, q.Prompt)
	httputil.WriteJSON(w, http.StatusOK, q)
}

func (h *Handler) handleUpdateQuestion(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	var body QuestionInput
	if !decodeJSON(w, r, &body) {
		return
	}
	if writeBadRequest(w, normalizeQuestionInput(&body, id)) {
		return
	}
	// Empty prompt after trim means "leave unchanged" (COALESCE via nullableStr).
	q, err := h.repo.UpdateQuestion(r.Context(), id, body)
	if foreignKeyViolation(err) {
		httputil.WriteErr(w, http.StatusBadRequest, "problemId does not exist")
		return
	}
	if err != nil {
		if errors.Is(err, errQuizChoiceIDConflict) {
			httputil.WriteErr(w, http.StatusConflict, "choice id belongs to another question")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update failed")
		return
	}
	if q == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	h.recordContentAudit(actor, r, "update", "quiz_questions", q.ID, q.Prompt)
	httputil.WriteJSON(w, http.StatusOK, q)
}

func (h *Handler) handleDeleteQuestion(w http.ResponseWriter, r *http.Request) {
	actor, allowed := h.deleteAdminProfile(w, r)
	if !allowed {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	ok, err := h.deleteContentWithAudit(actor, r, "quiz_questions", id, h.repo.DeleteQuestion)
	if writeNotFoundIf(w, ok, err) {
		return
	}
	writeOK(w)
}

func (h *Handler) handleArchiveQuestion(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	ok, err := h.repo.ArchiveQuestion(r.Context(), id)
	if writeNotFoundIf(w, ok, err) {
		return
	}
	h.recordContentAudit(actor, r, "archive", "quiz_questions", id, "")
	writeOK(w)
}

func (h *Handler) handleUnarchiveQuestion(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	ok, err := h.repo.UnarchiveQuestion(r.Context(), id)
	if writeNotFoundIf(w, ok, err) {
		return
	}
	h.recordContentAudit(actor, r, "unarchive", "quiz_questions", id, "")
	writeOK(w)
}
