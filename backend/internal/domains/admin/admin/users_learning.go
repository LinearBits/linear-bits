package admin

// The Accounts module's per-learner support view: what one member has done,
// what they are enrolled in, what mail they get and what their meters say,
// read from the learning tables that nothing in the console surfaced before.
// Every block is independent — a table that does not exist on this database
// (an older environment, a feature never enabled) reports `available: false`
// and the rest of the view still answers.
//
// Read-only (the usage block may create zero-balance meter rows, exactly as
// the learner's own /api/billing/usage read does). Nothing here returns an
// unsubscribe token, a mail body, an identity subject or a credential JWS.

import (
	"errors"
	"net/http"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

func (h *Handler) handleUserLearning(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageUsers)
	if !ok {
		return
	}
	id := r.PathValue("id")
	uid, err := database.ParseUUID(id)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	view, err := h.buildUserLearningView(r.Context(), actor, id, uid)
	if errors.Is(err, errUserLearningNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, "user not found")
		return
	}
	if err != nil {
		var blockErr *userLearningBlockError
		if errors.As(err, &blockErr) {
			httputil.LogAndWriteErrForRequest(w, r, blockErr.err, http.StatusInternalServerError, "learning "+blockErr.block+" failed")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "user lookup failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	h.writeStaffView(w, r, actor, database.PgUUIDString(uid), staffViewLearning, view)
}
