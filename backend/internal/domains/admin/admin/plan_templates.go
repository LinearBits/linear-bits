package admin

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

func (h *Handler) registerPlanTemplateRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/plan-templates", h.handleListAdminPlanTemplates)
	mux.HandleFunc("POST /api/admin/plan-templates", h.handleCreateAdminPlanTemplate)
	mux.HandleFunc("PUT /api/admin/plan-templates/order", h.handleReorderAdminPlanTemplates)
	mux.HandleFunc("GET /api/admin/plan-templates/{id}", h.handleGetAdminPlanTemplate)
	mux.HandleFunc("PUT /api/admin/plan-templates/{id}", h.handleUpdateAdminPlanTemplate)
	mux.HandleFunc("DELETE /api/admin/plan-templates/{id}", h.handleDeleteAdminPlanTemplate)
	mux.HandleFunc("POST /api/admin/plan-templates/{id}/publish", h.handlePublishAdminPlanTemplate)
	mux.HandleFunc("POST /api/admin/plan-templates/{id}/archive", h.handleArchiveAdminPlanTemplate)
	mux.HandleFunc("POST /api/admin/plan-templates/{id}/restore", h.handleRestoreAdminPlanTemplate)
}

func (h *Handler) planTemplateAdmin(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	return h.planTemplateActor(w, r, permPlanTemplateRead)
}

func (h *Handler) planTemplateWriter(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	return h.planTemplateActor(w, r, permPlanTemplateWrite)
}

func (h *Handler) planTemplateActor(
	w http.ResponseWriter, r *http.Request, perm func(*identitykit.Profile) bool,
) (*identitykit.Profile, bool) {
	actor, ok := h.adminProfileWith(w, r, perm)
	if !ok {
		return nil, false
	}
	if !h.hasDatabasePool() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return nil, false
	}
	w.Header().Set("Cache-Control", "no-store")
	return actor, true
}

func decodePlanTemplateJSON(w http.ResponseWriter, r *http.Request, dst any) bool {
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(dst); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return false
	}
	return true
}

func (h *Handler) invalidatePlanTemplateCaches() {
	if h.freeAccess != nil {
		h.freeAccess.InvalidateList()
	}
	if h.catalogCache != nil {
		h.catalogCache.InvalidateCatalogCache()
	}
	if h.planTemplates != nil {
		h.planTemplates.InvalidatePlanTemplates()
	}
}

func (h *Handler) handleListAdminPlanTemplates(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.planTemplateAdmin(w, r); !ok {
		return
	}
	rows, err := h.listAdminPlanTemplates(r.Context(), r.URL.Query().Get("q"), r.URL.Query().Get("status"))
	if err != nil {
		if strings.Contains(err.Error(), "status must") {
			httputil.WriteErr(w, http.StatusBadRequest, err.Error())
			return
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "list plan templates failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, planTemplatesListResponse{Rows: rows, Total: len(rows)})
}

func (h *Handler) handleGetAdminPlanTemplate(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.planTemplateAdmin(w, r); !ok {
		return
	}
	row, err := h.loadAdminPlanTemplate(r.Context(), nil, r.PathValue("id"))
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "get plan template failed")
		return
	}
	if row == nil {
		httputil.WriteErr(w, http.StatusNotFound, "plan template not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, row)
}

func (h *Handler) handleCreateAdminPlanTemplate(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.planTemplateWriter(w, r)
	if !ok {
		return
	}
	var in planTemplateInput
	if !decodePlanTemplateJSON(w, r, &in) {
		return
	}
	if err := validatePlanTemplateInput(&in, true); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	created, err := h.createAdminPlanTemplate(r.Context(), actor, r, in)
	if errors.Is(err, errPlanTemplateIDExists) {
		httputil.WriteErr(w, http.StatusConflict, err.Error())
		return
	}
	if err != nil {
		var stepErr *planTemplateStepError
		if errors.As(err, &stepErr) {
			httputil.LogAndWriteErr(w, stepErr.err, http.StatusInternalServerError, stepErr.msg)
			return
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "create plan template failed")
		return
	}
	h.invalidatePlanTemplateCaches()
	httputil.WriteJSON(w, http.StatusCreated, created)
}

func requirePlanTemplateVersion(w http.ResponseWriter, actual, expected int64) bool {
	if expected <= 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "expectedVersion is required")
		return false
	}
	if actual != expected {
		httputil.WriteErr(w, http.StatusConflict, "plan template changed; reload and try again")
		return false
	}
	return true
}

func (h *Handler) handleUpdateAdminPlanTemplate(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.planTemplateWriter(w, r)
	if !ok {
		return
	}
	var in planTemplateInput
	if !decodePlanTemplateJSON(w, r, &in) {
		return
	}
	if err := validatePlanTemplateInput(&in, false); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	id := r.PathValue("id")
	after, err := h.updateAdminPlanTemplate(r.Context(), actor, r, id, in)
	if errors.Is(err, errPlanTemplateNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, err.Error())
		return
	}
	if errors.Is(err, errPlanTemplateVersionRequired) {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if errors.Is(err, errPlanTemplateVersionMismatch) || errors.Is(err, errPlanTemplateArchived) || errors.Is(err, errPlanTemplateFreeSetFixed) {
		httputil.WriteErr(w, http.StatusConflict, err.Error())
		return
	}
	if err != nil {
		var publishErr *planTemplatePublishConflictError
		if errors.As(err, &publishErr) {
			httputil.WriteErr(w, http.StatusConflict, publishErr.Error())
			return
		}
		var stepErr *planTemplateStepError
		if errors.As(err, &stepErr) {
			httputil.LogAndWriteErr(w, stepErr.err, http.StatusInternalServerError, stepErr.msg)
			return
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update plan template failed")
		return
	}
	h.invalidatePlanTemplateCaches()
	httputil.WriteJSON(w, http.StatusOK, after)
}
