package learning

import (
	"net/http"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// FsrsParamsPolicyVersion identifies the built-in FSRS scheduling defaults.
// Every learner is scheduled with the library defaults: no per-learner weights
// are fitted or stored, so the endpoint below always answers w: null.
const FsrsParamsPolicyVersion = "fsrs-defaults-v1"

func (h *Handler) handleGetFsrsParams(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.owner(w, r); !ok {
		return
	}
	if !h.requireReleaseFeature(w, r, featureflags.Memorization) {
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"contractVersion": LearningContractVersion,
		"policyVersion":   FsrsParamsPolicyVersion,
		"w":               nil,
		"scope":           "default",
		"source":          "local-defaults",
	})
}
