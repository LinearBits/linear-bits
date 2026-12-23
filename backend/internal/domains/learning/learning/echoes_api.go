package learning

import (
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

const maxEchoCodeLen = 20_000

// handleGetEchoes rejects GET: putting source code in the query string leaks into
// access logs and referrers. Clients must POST the payload.
func (h *Handler) handleGetEchoes(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Allow", http.MethodPost)
	httputil.WriteErr(w, http.StatusMethodNotAllowed, "use POST /api/learning/echoes")
}

func (h *Handler) handlePostEchoes(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.ownerProfile(w, r); !ok {
		return
	}
	var body struct {
		Code  string `json:"code"`
		Lang  string `json:"lang"`
		TopK  int    `json:"topK"`
		Limit int    `json:"limit"`
	}
	if !decode(w, r, &body) {
		return
	}
	code := strings.TrimSpace(body.Code)
	if code == "" || len(code) > maxEchoCodeLen {
		httputil.WriteErr(w, http.StatusBadRequest, "code is required")
		return
	}
	privateNoStore(w)
	httputil.WriteJSON(w, http.StatusOK, echoesUnavailableResponse{
		ContractVersion: LearningContractVersion,
		PolicyVersion:   "echoes-unavailable",
		Source:          "ml-unavailable",
		Hits:            []any{},
		Clusters:        []any{},
	})
}
