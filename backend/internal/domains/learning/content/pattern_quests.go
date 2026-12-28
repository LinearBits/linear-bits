package content

import (
	"context"
	"net/http"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

func (h *Handler) handleListPatternQuests(w http.ResponseWriter, r *http.Request) {
	quests, err := h.cache.loadPublicPatternQuests(r.Context(), func(ctx context.Context) ([]ContentPatternQuest, error) {
		if h.repo == nil {
			return nil, errContentStoreUnavailable
		}
		return h.repo.ListPatternQuests(ctx)
	})
	if err != nil {
		if requestWasCanceled(r, err) {
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	setBrowseNoStore(w)
	httputil.WriteJSON(w, http.StatusOK, quests)
}
