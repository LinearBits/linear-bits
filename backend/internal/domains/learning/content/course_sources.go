package content

import (
	"net/http"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

// AdminCourseSource is one course and where it came from: built in when PackID
// is nil, otherwise installed by that extension pack's catalog.
type AdminCourseSource struct {
	ID          string  `json:"id"`
	Title       string  `json:"title"`
	PackID      *string `json:"packId,omitempty"`
	Archived    bool    `json:"archived"`
	Topics      int     `json:"topics"`
	Lessons     int     `json:"lessons"`
	Problems    int     `json:"problems"`
	Checkpoints int     `json:"checkpoints"`
}

type AdminCourseSources struct {
	// CatalogDigest is the SHA-256 of the pack catalog last applied, or empty.
	CatalogDigest string              `json:"catalogDigest"`
	Courses       []AdminCourseSource `json:"courses"`
}

func (h *Handler) handleAdminCourses(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.viewerProfile(w, r); !ok {
		return
	}
	sources, err := h.repo.AdminCourseSources(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, sources)
}
