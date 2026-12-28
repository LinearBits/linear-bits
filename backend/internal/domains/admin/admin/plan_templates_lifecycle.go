package admin

import (
	"errors"
	"fmt"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

func validatePublishablePlanTemplate(t *adminPlanTemplate) error {
	if t == nil {
		return errors.New("plan template not found")
	}
	if t.ArchivedAt != nil {
		return errors.New("restore the plan template before publishing")
	}
	if t.Stats.ItemCount == 0 {
		return errors.New("add at least one item before publishing")
	}
	if len(t.UnresolvedItemIDs) > 0 {
		return fmt.Errorf("resolve or remove unpublished items before publishing: %s", strings.Join(t.UnresolvedItemIDs, ", "))
	}
	return nil
}

func (h *Handler) handlePublishAdminPlanTemplate(w http.ResponseWriter, r *http.Request) {
	h.handlePlanTemplateLifecycle(w, r, "publish")
}

func (h *Handler) handleArchiveAdminPlanTemplate(w http.ResponseWriter, r *http.Request) {
	h.handlePlanTemplateLifecycle(w, r, "archive")
}

func (h *Handler) handleRestoreAdminPlanTemplate(w http.ResponseWriter, r *http.Request) {
	h.handlePlanTemplateLifecycle(w, r, "restore")
}

func (h *Handler) handlePlanTemplateLifecycle(w http.ResponseWriter, r *http.Request, operation string) {
	actor, ok := h.planTemplateWriter(w, r)
	if !ok {
		return
	}
	var in planTemplateVersionInput
	if !decodePlanTemplateJSON(w, r, &in) {
		return
	}
	id := r.PathValue("id")
	result, changed, err := h.applyPlanTemplateLifecycle(r.Context(), actor, r, id, operation, in.ExpectedVersion)
	if errors.Is(err, errPlanTemplateNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, err.Error())
		return
	}
	if errors.Is(err, errPlanTemplateVersionRequired) || errors.Is(err, errPlanTemplateBadOperation) {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if errors.Is(err, errPlanTemplateVersionMismatch) || errors.Is(err, errPlanTemplateFreeSetNoArchive) {
		httputil.WriteErr(w, http.StatusConflict, err.Error())
		return
	}
	if err != nil {
		var conflictErr *planTemplateConflictError
		if errors.As(err, &conflictErr) {
			httputil.WriteErr(w, http.StatusConflict, conflictErr.Error())
			return
		}
		var stepErr *planTemplateStepError
		if errors.As(err, &stepErr) {
			httputil.LogAndWriteErrForRequest(w, r, stepErr.err, http.StatusInternalServerError, stepErr.msg)
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, operation+" plan template failed")
		return
	}
	if changed {
		h.invalidatePlanTemplateCaches()
	}
	httputil.WriteJSON(w, http.StatusOK, result)
}

// planTemplateLifecycleSummary names a lifecycle change in the past tense. A
// suffix rule ("d") read "Publishd" for the publish case.
func planTemplateLifecycleSummary(operation, id string) string {
	verb := map[string]string{"publish": "Published", "archive": "Archived", "restore": "Restored"}[operation]
	if verb == "" {
		verb = "Changed"
	}
	return verb + " study-plan template " + id
}

func (h *Handler) handleDeleteAdminPlanTemplate(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.planTemplateWriter(w, r)
	if !ok {
		return
	}
	var in planTemplateVersionInput
	if !decodePlanTemplateJSON(w, r, &in) {
		return
	}
	id := r.PathValue("id")
	err := h.deleteAdminPlanTemplate(r.Context(), actor, r, id, in.ExpectedVersion)
	if errors.Is(err, errPlanTemplateNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, err.Error())
		return
	}
	if errors.Is(err, errPlanTemplateVersionRequired) {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if errors.Is(err, errPlanTemplateVersionMismatch) ||
		errors.Is(err, errPlanTemplateFreeSetNoDelete) ||
		errors.Is(err, errPlanTemplateArchiveFirst) ||
		errors.Is(err, errPlanTemplateHasLearnerPlans) {
		httputil.WriteErr(w, http.StatusConflict, err.Error())
		return
	}
	if err != nil {
		var stepErr *planTemplateStepError
		if errors.As(err, &stepErr) {
			httputil.LogAndWriteErrForRequest(w, r, stepErr.err, http.StatusInternalServerError, stepErr.msg)
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "delete plan template failed")
		return
	}
	h.invalidatePlanTemplateCaches()
	w.WriteHeader(http.StatusNoContent)
}

func validatePlanTemplateOrder(in planTemplateOrderInput) error {
	if len(in.Items) == 0 {
		return errors.New("items is required")
	}
	seen := make(map[string]bool, len(in.Items))
	for _, item := range in.Items {
		if !planTemplateIDPattern.MatchString(item.ID) || item.Version <= 0 {
			return errors.New("every order item needs a valid id and version")
		}
		if seen[item.ID] {
			return fmt.Errorf("duplicate plan template %q", item.ID)
		}
		seen[item.ID] = true
	}
	return nil
}

func (h *Handler) handleReorderAdminPlanTemplates(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.planTemplateWriter(w, r)
	if !ok {
		return
	}
	var in planTemplateOrderInput
	if !decodePlanTemplateJSON(w, r, &in) {
		return
	}
	if err := validatePlanTemplateOrder(in); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := h.reorderAdminPlanTemplates(r.Context(), actor, r, in); err != nil {
		if errors.Is(err, errPlanTemplateOrderChanged) {
			httputil.WriteErr(w, http.StatusConflict, err.Error())
			return
		}
		var stepErr *planTemplateStepError
		if errors.As(err, &stepErr) {
			httputil.LogAndWriteErrForRequest(w, r, stepErr.err, http.StatusInternalServerError, stepErr.msg)
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "reorder plan templates failed")
		return
	}
	h.invalidatePlanTemplateCaches()
	result, err := h.listAdminPlanTemplates(r.Context(), "", "all")
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "read reordered plan templates failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, planTemplatesListResponse{Rows: result, Total: len(result)})
}
