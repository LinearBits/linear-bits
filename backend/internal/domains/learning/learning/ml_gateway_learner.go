package learning

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"

	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/padml"
)

// --- learner routes ----------------------------------------------------------

// handleMLInsight answers POST /api/learning/ml/insights/{module}.
func (h *Handler) handleMLInsight(w http.ResponseWriter, r *http.Request) {
	privateNoStore(w)
	owner, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	module := r.PathValue("module")
	keys, known := mlInsightModules[module]
	if !known && !retiredMLInsights[module] {
		httputil.WriteErr(w, http.StatusNotFound, "unknown model")
		return
	}
	body, ok := decodeMLObject(w, r, maxMLInsightBody)
	if !ok {
		return
	}
	if !known {
		writeMLUnavailable(w, mlFailureReason(padml.ErrCapabilityRetired))
		return
	}
	client := h.padMLRaw()
	if client == nil {
		writeMLUnavailable(w, "pad ML service not configured")
		return
	}
	var store mlGatewayStore
	if module == "study_time" {
		if store, ok = h.mlStore(); !ok {
			writeMLUnavailable(w, "learning evidence unavailable")
			return
		}
	}
	if !h.mlGatewayMeter.consumeUpTo(owner.ID, maxMLGatewayRequestsPerProfileDay) {
		writeMLUnavailable(w, "daily model budget reached")
		return
	}
	payload, err := buildMLInsightPayload(r.Context(), store, owner.ID, module, body, keys)
	if err != nil {
		slog.WarnContext(r.Context(), "learning ml: evidence read failed", "module", module, "error", err)
		writeMLUnavailable(w, "learning evidence unavailable")
		return
	}
	result, err := h.callPadML(r.Context(), client, module, payload, mlInsightBudget, true)
	if err != nil {
		logMLFailure(r.Context(), "learning ml: insight unavailable", err, "module", module)
		writeMLUnavailable(w, mlFailureReason(err))
		return
	}
	writeMLResult(w, module, result)
}

func buildMLInsightPayload(
	ctx context.Context, store mlGatewayStore, ownerID, module string,
	body map[string]json.RawMessage, keys []string,
) (map[string]any, error) {
	payload := allowMLKeys(body, keys)
	if module != "study_time" {
		return payload, nil
	}
	if offset, ok := jsonInt(body["tz_offset_minutes"]); ok {
		payload["tz_offset_minutes"] = clampInt(offset, -14*60, 14*60)
	} else {
		delete(payload, "tz_offset_minutes")
	}
	timestamps, err := store.MLStudyTimestamps(ctx, ownerID, mlStudyTimestamps)
	if err != nil {
		return nil, err
	}
	if timestamps == nil {
		timestamps = []string{}
	}
	payload["timestamps"] = timestamps
	return payload, nil
}

// handleMLTool answers POST /api/learning/ml/tools/{module}.
func (h *Handler) handleMLTool(w http.ResponseWriter, r *http.Request) {
	privateNoStore(w)
	owner, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	module := r.PathValue("module")
	keys, known := mlToolModules[module]
	if !known {
		httputil.WriteErr(w, http.StatusNotFound, "unknown model")
		return
	}
	body, ok := decodeMLObject(w, r, maxMLToolBody)
	if !ok {
		return
	}
	filtered := allowMLKeys(body, keys)
	if h.handleLLMOrDeterministicMLTool(w, r, owner, module, filtered) {
		return
	}
	writeMLUnavailable(w, mlFailureReason(padml.ErrCapabilityRetired))
}
