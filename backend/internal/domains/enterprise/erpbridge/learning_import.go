package erpbridge

import (
	"errors"
	"net/http"
	"strings"

	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const maxLearnImportCourses = 100

type importLearnCoursesInput struct {
	TenantID  string   `json:"tenantId"`
	CompanyID string   `json:"companyId"`
	CourseIDs []string `json:"courseIds"`
}

// handleImportLearnCourses adds Linear Learn courses to an ERP company's
// training catalog (POST /api/erp/training/learn-courses). The course details
// come from Pad's own catalog, not the client, and the ERP runtime acts as the
// member's account in that workspace, which must hold training_courses:create.
func (h *Handler) handleImportLearnCourses(w http.ResponseWriter, r *http.Request) {
	if !h.requireRuntime(w, r) {
		return
	}
	p, ok := h.requireVerifiedMember(w, r)
	if !ok {
		return
	}
	var input importLearnCoursesInput
	if !decodeStrictJSON(w, r, 32<<10, &input, "invalid Learn course import") {
		return
	}
	ids := make([]string, 0, len(input.CourseIDs))
	seen := map[string]bool{}
	for _, id := range input.CourseIDs {
		id = strings.TrimSpace(id)
		if id == "" || seen[id] {
			continue
		}
		seen[id] = true
		ids = append(ids, id)
	}
	if strings.TrimSpace(input.TenantID) == "" || strings.TrimSpace(input.CompanyID) == "" || len(ids) == 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "tenantId, companyId and courseIds are required")
		return
	}
	if len(ids) > maxLearnImportCourses {
		httputil.WriteErr(w, http.StatusBadRequest, "import at most 100 courses at a time")
		return
	}
	if h.learnCatalog == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "Linear Learn catalog unavailable")
		return
	}
	catalog, err := h.learnCatalog(r.Context(), ids)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "failed to read the Linear Learn catalog")
		return
	}
	byID := make(map[string]erp.LearnCatalogCourse, len(catalog))
	for _, c := range catalog {
		byID[c.ID] = c
	}
	courses := make([]erp.LearnCatalogCourse, 0, len(ids))
	missing := make([]string, 0)
	for _, id := range ids {
		if c, ok := byID[id]; ok {
			courses = append(courses, c)
		} else {
			missing = append(missing, id)
		}
	}
	if len(courses) == 0 {
		httputil.WriteErr(w, http.StatusNotFound, "no such Linear Learn course")
		return
	}
	res, err := h.runtime.ImportLearnCourses(r.Context(), erp.ImportLearnCoursesRequest{
		ProfileID: p.ID,
		Email:     p.Email,
		TenantID:  input.TenantID,
		CompanyID: input.CompanyID,
		Courses:   courses,
	})
	if err != nil {
		var clientErr *erp.ClientError
		if errors.As(err, &clientErr) && clientErr.Status >= 400 && clientErr.Status < 500 {
			httputil.WriteErr(w, clientErr.Status, clientErr.Message)
			return
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "failed to import Linear Learn courses")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, importLearnCoursesResponse{
		Courses: res.Courses,
		Missing: missing,
	})
}
