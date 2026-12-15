package learning

import (
	"net/http"

	"github.com/LinearBits/linear-bits/shared/padml"
)

func (h *Handler) handleGetCalibration(w http.ResponseWriter, r *http.Request) {
	privateNoStore(w)
	if _, ok := h.educatorProfile(w, r); !ok {
		return
	}
	writeMLUnavailable(w, mlFailureReason(padml.ErrCapabilityRetired))
}
