package learning

import (
	"context"
	"fmt"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// visibleEnrollmentResumes blanks resume pointers to items the viewer may not
// open, folding a catalog outage into "locked".
func (h *Handler) visibleEnrollmentResumes(ctx context.Context, owner *identitykit.Profile, rows []EnrollmentDTO) []EnrollmentDTO {
	ids := enrollmentResumeIDs(rows, nil)
	return blankLockedResumes(rows, nil, h.itemLockVerdicts(ctx, owner, ids))
}

// visibleEnrollmentResumesChecked is visibleEnrollmentResumes for the sync
// endpoints: a catalog outage is an error (answer 503) rather than a 200 whose
// every "Continue" pointer is blank, which the client applies as the record.
// knownLocked carries verdicts the caller already resolved.
func (h *Handler) visibleEnrollmentResumesChecked(
	ctx context.Context,
	owner *identitykit.Profile,
	rows []EnrollmentDTO,
	knownLocked map[string]bool,
) ([]EnrollmentDTO, error) {
	ids := enrollmentResumeIDs(rows, knownLocked)
	extraLocked, err := h.itemLockVerdictsChecked(ctx, owner, ids)
	if err != nil {
		return nil, fmt.Errorf("%w: %w", errProblemGateUnavailable, err)
	}
	return blankLockedResumes(rows, knownLocked, extraLocked), nil
}

func enrollmentResumeIDs(rows []EnrollmentDTO, knownLocked map[string]bool) []string {
	ids := make([]string, 0, len(rows))
	for _, row := range rows {
		if row.LastItemID == "" {
			continue
		}
		if _, known := knownLocked[row.LastItemID]; known {
			continue
		}
		ids = append(ids, row.LastItemID)
	}
	return ids
}

// blankLockedResumes clears every resume pointer that is locked, or that has
// no verdict at all.
func blankLockedResumes(rows []EnrollmentDTO, knownLocked, extraLocked map[string]bool) []EnrollmentDTO {
	visible := append([]EnrollmentDTO{}, rows...)
	for i := range visible {
		itemID := visible[i].LastItemID
		if itemID == "" {
			continue
		}
		locked, ok := knownLocked[itemID]
		if !ok {
			locked, ok = extraLocked[itemID]
		}
		if !ok || locked {
			visible[i].LastItemID = ""
		}
	}
	return visible
}

func (h *Handler) handleGetEnrollments(w http.ResponseWriter, r *http.Request) {
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	list, err := h.repo.ListEnrollments(r.Context(), ownerProfile.ID, getCap(r, maxEnrollments))
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	visible, err := h.visibleEnrollmentResumesChecked(r.Context(), ownerProfile, list, nil)
	if err != nil {
		h.writeReadErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, enrollmentsResponse{Enrollments: visible})
}

func (h *Handler) handlePutEnrollments(w http.ResponseWriter, r *http.Request) {
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	owner := ownerProfile.ID
	var body struct {
		Enrollments []EnrollmentDTO `json:"enrollments"`
	}
	if !decode(w, r, &body) {
		return
	}
	if len(body.Enrollments) > maxEnrollments {
		httputil.WriteErr(w, http.StatusBadRequest, "too many enrollments")
		return
	}
	for i := range body.Enrollments {
		enrollment := &body.Enrollments[i]
		courseID, valid := requiredLearningID(w, enrollment.CourseID, "courseId")
		if !valid {
			return
		}
		enrollment.CourseID = itemalias.CanonicalCourse(courseID)
		enrollment.LastItemID = canonicalItemID(enrollment.LastItemID)
		if len(enrollment.LastItemID) > maxLearningID || strings.ContainsRune(enrollment.LastItemID, 0) {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid lastItemId")
			return
		}
	}
	lastItemIDs := make([]string, 0, len(body.Enrollments))
	for _, enrollment := range body.Enrollments {
		if enrollment.LastItemID != "" {
			lastItemIDs = append(lastItemIDs, enrollment.LastItemID)
		}
	}
	// A catalog outage is not a paywall: blanking every pointer stored nothing
	// new and still answered 200.
	locked, err := h.itemLockVerdictsChecked(r.Context(), ownerProfile, lastItemIDs)
	if err != nil {
		h.writeReadErr(w, r, fmt.Errorf("%w: %w", errProblemGateUnavailable, err), http.StatusServiceUnavailable, "catalog unavailable")
		return
	}
	for i := range body.Enrollments {
		if locked[body.Enrollments[i].LastItemID] {
			body.Enrollments[i].LastItemID = ""
		}
	}
	merged, err := h.repo.UpsertEnrollments(r.Context(), owner, stripEnrollmentCompletion(body.Enrollments))
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	knownVerdicts := make(map[string]bool, len(lastItemIDs))
	for _, id := range lastItemIDs {
		knownVerdicts[id] = locked[id]
	}
	visible, err := h.visibleEnrollmentResumesChecked(r.Context(), ownerProfile, merged, knownVerdicts)
	if err != nil {
		h.writeReadErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, enrollmentsResponse{Enrollments: visible})
}

func (h *Handler) handleCompleteEnrollment(w http.ResponseWriter, r *http.Request) {
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.typeAlongRepo(w)
	if !ok {
		return
	}
	courseID, valid := requiredLearningID(w, r.PathValue("courseId"), "courseId")
	if !valid {
		return
	}
	enrollment, cleared, err := store.CompleteCourseIfEligible(r.Context(), ownerProfile.ID, itemalias.CanonicalCourse(courseID))
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "complete failed")
		return
	}
	if !cleared || enrollment == nil {
		httputil.WriteErr(w, http.StatusConflict, "course not yet complete")
		return
	}
	h.publishCourseCompleted(r.Context(), ownerProfile.ID, enrollment.CourseID)
	visible := h.visibleEnrollmentResumes(r.Context(), ownerProfile, []EnrollmentDTO{*enrollment})[0]
	httputil.WriteJSON(w, http.StatusOK, enrollmentResponse{Enrollment: visible})
}

// courseEvidenceStore serves the per-item course verdict (course_evidence.go).
type courseEvidenceStore interface {
	CourseEvidence(ctx context.Context, ownerID, courseID string) (CourseEvidence, error)
}

// handleGetCourseEvidence answers GET /api/enrollments/{courseId}/evidence: the
// server's verdict on every required item of the course, from the one rule
// completion, the course-clear badge and track credentials share. Clients
// render it instead of re-deriving completion.
func (h *Handler) handleGetCourseEvidence(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	store, ok := storeOrUnavailable[courseEvidenceStore](h, w, "course evidence unavailable")
	if !ok {
		return
	}
	courseID, valid := requiredLearningID(w, r.PathValue("courseId"), "courseId")
	if !valid {
		return
	}
	evidence, err := store.CourseEvidence(r.Context(), owner, itemalias.CanonicalCourse(courseID))
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, evidence)
}
