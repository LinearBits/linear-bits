package admin

import (
	"net/http"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// staffViewWindow is how long one recorded read of a block stands for the
// same operator's later reads of it: a support session, not every reload.
const staffViewWindow = 30 * time.Minute

// The blocks of a person's record the Accounts module reads.
const (
	staffViewLearning = "learning"
	staffViewActivity = "activity"
	staffViewSessions = "sessions"
)

var staffViewSummaries = map[string]string{
	staffViewLearning: "Viewed the learning record of ",
	staffViewActivity: "Viewed the account activity of ",
	staffViewSessions: "Viewed the sign-in sessions of ",
}

// auditStaffView writes the view audit row for a staff read of one person's
// data (audit.InsertViewOnce) and reports whether the read may be answered.
// Like the console exports, a read whose row cannot be written is refused.
func (h *Handler) auditStaffView(w http.ResponseWriter, r *http.Request, actor *identitykit.Profile, subjectID, block string) bool {
	if _, err := audit.InsertViewOnce(r.Context(), h.db.Pool(), actor, audit.RequestMetaFromRequest(r),
		"profiles", subjectID, block, staffViewSummaries[block]+subjectID, staffViewWindow); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "audit failed; the "+block+" read was not returned")
		return false
	}
	return true
}

// writeStaffView is auditStaffView, then the response.
func (h *Handler) writeStaffView(w http.ResponseWriter, r *http.Request, actor *identitykit.Profile, subjectID, block string, body any) {
	if h.auditStaffView(w, r, actor, subjectID, block) {
		httputil.WriteJSON(w, http.StatusOK, body)
	}
}
