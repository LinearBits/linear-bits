package learning

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

func (h *Handler) handleGetEducatorLearners(w http.ResponseWriter, r *http.Request) {
	educator, ok := h.educatorProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.coachingStore(w)
	if !ok {
		return
	}
	learners, err := store.ListEducatorLearners(r.Context(), educator.ID, 200)
	if err != nil {
		h.writeCoachingError(w, r, err)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, coachingLearnersResponse{Learners: learners})
}

func (h *Handler) handleGetEducatorLearner(w http.ResponseWriter, r *http.Request) {
	educator, ok := h.educatorProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.coachingStore(w)
	if !ok {
		return
	}
	learnerID, valid := requiredLearningUUID(w, r.PathValue("learnerId"), "learnerId")
	if !valid {
		return
	}
	assignmentsCursor, err := decodeAssignmentPageCursor(r.URL.Query().Get("assignmentsCursor"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	notesCursor, err := decodeCoachingNotePageCursor(r.URL.Query().Get("coachingNotesCursor"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	limit := limitParam(r)
	var detail *EducatorLearnerDetail
	type educatorLearnerPageStore interface {
		GetEducatorLearnerPage(
			context.Context, string, string,
			*assignmentPageCursor, *coachingNotePageCursor, int,
		) (*EducatorLearnerDetail, *assignmentPageCursor, *coachingNotePageCursor, error)
	}
	if pageStore, ok := store.(educatorLearnerPageStore); ok {
		var assignmentsNext *assignmentPageCursor
		var notesNext *coachingNotePageCursor
		detail, assignmentsNext, notesNext, err = pageStore.GetEducatorLearnerPage(
			r.Context(), educator.ID, learnerID,
			assignmentsCursor, notesCursor, limit,
		)
		if detail != nil {
			if assignmentsNext != nil {
				detail.AssignmentsNextCursor = encodeCoachingCursor(assignmentsNext)
			}
			if notesNext != nil {
				detail.CoachingNotesNextCursor = encodeCoachingCursor(notesNext)
			}
		}
	} else {
		detail, err = store.GetEducatorLearner(r.Context(), educator.ID, learnerID)
		if err == nil && detail != nil &&
			(len(detail.Assignments) > limit || len(detail.CoachingNotes) > limit) {
			httputil.WriteErr(w, http.StatusNotImplemented, "coaching pagination required")
			return
		}
	}
	if err != nil {
		h.writeCoachingError(w, r, err)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, detail)
}

func decodeAssignmentInput(w http.ResponseWriter, r *http.Request, creating bool) (AssignmentInput, bool) {
	var body struct {
		LearnerID string     `json:"learnerId"`
		Title     string     `json:"title"`
		ItemIDs   []string   `json:"itemIds"`
		DueAt     *time.Time `json:"dueAt"`
		Status    string     `json:"status"`
	}
	if !decode(w, r, &body) {
		return AssignmentInput{}, false
	}
	input, err := normalizeAssignmentInput(AssignmentInput{
		LearnerID: body.LearnerID, Title: body.Title, ItemIDs: body.ItemIDs,
		DueAt: body.DueAt, Status: body.Status,
	}, creating)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return AssignmentInput{}, false
	}
	return input, true
}

func (h *Handler) handleCreateAssignment(w http.ResponseWriter, r *http.Request) {
	if !h.requireReleaseFeature(w, r, featureflags.Coaching) {
		return
	}
	educator, ok := h.educatorProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.coachingStore(w)
	if !ok {
		return
	}
	input, ok := decodeAssignmentInput(w, r, true)
	if !ok {
		return
	}
	if err := h.validateAssignmentCatalogItems(r.Context(), input.ItemIDs); err != nil {
		if errors.Is(err, ErrAssignmentItemUnpublished) {
			httputil.WriteErr(w, http.StatusBadRequest, err.Error())
			return
		}
		h.writeErr(w, r, err, http.StatusInternalServerError, "catalog check failed")
		return
	}
	assignment, err := store.CreateAssignment(r.Context(), educator.ID, input)
	if err != nil {
		h.writeCoachingError(w, r, err)
		return
	}
	httputil.WriteJSON(w, http.StatusCreated, assignment)
}

func (h *Handler) handleUpdateAssignment(w http.ResponseWriter, r *http.Request) {
	if !h.requireReleaseFeature(w, r, featureflags.Coaching) {
		return
	}
	educator, ok := h.educatorProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.coachingStore(w)
	if !ok {
		return
	}
	input, ok := decodeAssignmentInput(w, r, false)
	if !ok {
		return
	}
	if err := h.validateAssignmentCatalogItems(r.Context(), input.ItemIDs); err != nil {
		if errors.Is(err, ErrAssignmentItemUnpublished) {
			httputil.WriteErr(w, http.StatusBadRequest, err.Error())
			return
		}
		h.writeErr(w, r, err, http.StatusInternalServerError, "catalog check failed")
		return
	}
	assignmentID, valid := requiredLearningUUID(w, r.PathValue("id"), "id")
	if !valid {
		return
	}
	assignment, err := store.UpdateAssignment(r.Context(), educator.ID, assignmentID, input)
	if err != nil {
		h.writeCoachingError(w, r, err)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, assignment)
}

func (h *Handler) handleCreateCoachingNote(w http.ResponseWriter, r *http.Request) {
	if !h.requireReleaseFeature(w, r, featureflags.Coaching) {
		return
	}
	educator, ok := h.educatorProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.coachingStore(w)
	if !ok {
		return
	}
	var body struct {
		Body string `json:"body"`
	}
	if !decode(w, r, &body) {
		return
	}
	noteBody, err := normalizeCoachingNoteBody(body.Body)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	learnerID, valid := requiredLearningUUID(w, r.PathValue("learnerId"), "learnerId")
	if !valid {
		return
	}
	note, err := store.CreateCoachingNote(r.Context(), educator.ID, learnerID, noteBody)
	if err != nil {
		h.writeCoachingError(w, r, err)
		return
	}
	httputil.WriteJSON(w, http.StatusCreated, note)
}

func (h *Handler) handleUpdateCoachingNote(w http.ResponseWriter, r *http.Request) {
	if !h.requireReleaseFeature(w, r, featureflags.Coaching) {
		return
	}
	educator, ok := h.educatorProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.coachingStore(w)
	if !ok {
		return
	}
	var body struct {
		Body string `json:"body"`
	}
	if !decode(w, r, &body) {
		return
	}
	noteBody, err := normalizeCoachingNoteBody(body.Body)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	noteID, valid := requiredLearningUUID(w, r.PathValue("id"), "id")
	if !valid {
		return
	}
	note, err := store.UpdateCoachingNote(r.Context(), educator.ID, noteID, noteBody)
	if err != nil {
		h.writeCoachingError(w, r, err)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, note)
}

func (h *Handler) handleDeleteCoachingNote(w http.ResponseWriter, r *http.Request) {
	educator, ok := h.educatorProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.coachingStore(w)
	if !ok {
		return
	}
	noteID, valid := requiredLearningUUID(w, r.PathValue("id"), "id")
	if !valid {
		return
	}
	deleted, err := store.DeleteCoachingNote(r.Context(), educator.ID, noteID)
	if err != nil {
		h.writeCoachingError(w, r, err)
		return
	}
	if !deleted {
		httputil.WriteErr(w, http.StatusNotFound, ErrCoachingNoteNotFound.Error())
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]bool{"ok": true})
}
