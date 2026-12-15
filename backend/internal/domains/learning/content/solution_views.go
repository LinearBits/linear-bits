package content

import (
	"context"
	"net/http"

	"github.com/LinearBits/linear-bits/internal/platform/contentmodel"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// SolutionViewRecorder notes that a signed-in learner was served a problem's
// reference solutions, so a later verified pass is marked assisted. The store
// answers it when internal/app composes the content repository with
// learning's ledger (contentStore).
type SolutionViewRecorder interface {
	RecordSolutionView(ctx context.Context, profileID, problemID, itemID string) error
}

// ProblemSolutionsResponse is GET /api/content/problems/{id}/solutions.
type ProblemSolutionsResponse struct {
	ProblemID            string                         `json:"problemId"`
	Solutions            []contentmodel.ContentSolution `json:"solutions"`
	ProSolutionLanguages []string                       `json:"proSolutionLanguages,omitempty"`
	Locked               bool                           `json:"locked,omitempty"`
	Unlock               entitlementkit.UnlockHint      `json:"unlock,omitempty"`
	// Recorded is true when the view was stamped on the learner's progress:
	// a verified pass on a run challenge issued after it counts as assisted.
	Recorded bool `json:"recorded"`
}

// handleContentProblemSolutions serves a problem's reference solutions under
// the same paywall as the problem page, and records the view for a signed-in
// learner before answering. A view that cannot be recorded is not served:
// otherwise peek-then-submit would still verify as an unassisted solve.
func (h *Handler) handleContentProblemSolutions(w http.ResponseWriter, r *http.Request) {
	setPersonalizedContentCacheHeaders(w)
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	p, refs, err := h.gatedContentProblem(r, id, false)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if p == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	out := ProblemSolutionsResponse{
		ProblemID: p.ID, Solutions: p.Solutions, ProSolutionLanguages: p.ProSolutionLanguages,
		Locked: p.Locked, Unlock: p.Unlock,
	}
	if out.Solutions == nil {
		out.Solutions = []contentmodel.ContentSolution{}
	}
	if viewer := h.profileOrNil(r); viewer != nil && len(out.Solutions) > 0 {
		views, ok := h.repo.(SolutionViewRecorder)
		if !ok {
			httputil.WriteErr(w, http.StatusServiceUnavailable, "solution views unavailable")
			return
		}
		problemID := refs.canonicalID
		if problemID == "" {
			problemID = p.ID
		}
		if err := views.RecordSolutionView(r.Context(), viewer.ID, problemID, refs.itemID); err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "solution views unavailable")
			return
		}
		out.Recorded = true
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}
