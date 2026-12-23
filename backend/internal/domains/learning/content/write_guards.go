package content

import (
	"errors"
	"log/slog"
	"net/http"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

// errContentStale refuses an update whose expectedUpdatedAt names an older copy
// than the stored row: another editor saved it after this client loaded it.
var errContentStale = errors.New("content changed after it was loaded")

// errContentIDTaken refuses a create whose id already exists.
var errContentIDTaken = errors.New("content id already exists")

// errContentHasLiveChildren refuses a course/topic hard delete while anything
// under it is still live. The delete cascades every topic, item, revision and
// learner progress row beneath it, and the audit row keeps only the parent.
var errContentHasLiveChildren = errors.New("content still has live children")

// writeCreateConflict answers a create the store refused because its id is
// taken, or because a concurrent write reached the same rows during the
// create's repeatable-read transaction. It returns false for any other error.
func writeCreateConflict(w http.ResponseWriter, err error) bool {
	switch {
	case errors.Is(err, errContentIDTaken):
		httputil.WriteErr(w, http.StatusConflict, "an item with this id already exists")
	case serializationFailure(err):
		httputil.WriteErr(w, http.StatusConflict, "a concurrent edit conflicted with this create; reload and try again")
	default:
		return false
	}
	return true
}

type contentStaleResponse struct {
	Error   string `json:"error"`
	Current any    `json:"current"`
}

// writeContentStale answers an update refused by its expectedUpdatedAt with
// 409 and the stored copy, so the editor can offer reload or keep-mine.
func writeContentStale(w http.ResponseWriter, noun string, current any) {
	httputil.WriteJSON(w, http.StatusConflict, contentStaleResponse{
		Error:   "this " + noun + " changed after it was loaded; reload it or keep your version",
		Current: current,
	})
}

// logUnversionedContentWrite records an update from a client that sent no
// expectedUpdatedAt. It is accepted so older consoles keep saving, but it is
// the write that can still overwrite a concurrent save.
func logUnversionedContentWrite(resource, id string) {
	slog.Warn("content: update without expectedUpdatedAt", "resource", resource, "id", id)
}
