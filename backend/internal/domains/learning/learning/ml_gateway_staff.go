package learning

import (
	"bytes"
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/padml"
	"github.com/LinearBits/linear-bits/shared/safe"
)

// --- staff routes ------------------------------------------------------------

// handleMLStaffModels answers GET /api/learning/ml/staff/models.
func (h *Handler) handleMLStaffModels(w http.ResponseWriter, r *http.Request) {
	privateNoStore(w)
	if _, ok := h.mlStaffProfile(w, r); !ok {
		return
	}
	client := h.padMLRaw()
	if client == nil {
		writeMLUnavailable(w, "pad ML service not configured")
		return
	}
	ctx, cancel := withMLBudget(r.Context(), mlStaffBudget, false)
	defer cancel()
	models, err := client.Models(ctx)
	if err != nil {
		logMLFailure(r.Context(), "learning ml: models inventory unavailable", err)
		writeMLUnavailable(w, mlFailureReason(err))
		return
	}
	httputil.WriteJSON(w, http.StatusOK, mlModelsResponse{Available: true, Models: models})
}

// handleMLStaffPredict answers POST /api/learning/ml/staff/predict/{module}: a
// raw pass-through for the admin console's model playground.
func (h *Handler) handleMLStaffPredict(w http.ResponseWriter, r *http.Request) {
	privateNoStore(w)
	if _, ok := h.mlStaffProfile(w, r); !ok {
		return
	}
	module := r.PathValue("module")
	if !mlStaffModules[module] {
		httputil.WriteErr(w, http.StatusNotFound, "unknown capability")
		return
	}
	if !padml.SupportsCapability(module) {
		writeMLUnavailable(w, mlFailureReason(padml.ErrCapabilityRetired))
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxMLStaffBody)
	var payload json.RawMessage
	if !decode(w, r, &payload) {
		return
	}
	if trimmed := bytes.TrimSpace(payload); len(trimmed) == 0 || trimmed[0] != '{' {
		httputil.WriteErr(w, http.StatusBadRequest, "payload must be a JSON object")
		return
	}
	client := h.padMLRaw()
	if client == nil {
		writeMLUnavailable(w, "pad ML service not configured")
		return
	}
	result, err := h.callPadML(r.Context(), client, module, payload, mlStaffBudget, false)
	if err != nil {
		logMLFailure(r.Context(), "learning ml: staff predict unavailable", err, "module", module)
		writeMLUnavailable(w, mlFailureReason(err))
		return
	}
	writeMLResult(w, module, result)
}

func mlQueryInt(r *http.Request, key string, fallback, lo, hi int) int {
	raw := strings.TrimSpace(r.URL.Query().Get(key))
	if raw == "" {
		return fallback
	}
	value, err := strconv.Atoi(raw)
	if err != nil {
		return fallback
	}
	return min(max(value, lo), hi)
}

type mlSeriesPoint struct {
	Date  string  `json:"date"`
	Value float64 `json:"value"`
}

// mlAnomalySeries is one metric's series as the anomaly model reads it. The
// owner route and the ops alert scan (ml_anomaly_scan.go) both build it here.
func mlAnomalySeries(rows []mlDailyMetrics, metric string) []mlSeriesPoint {
	series := make([]mlSeriesPoint, 0, len(rows))
	for _, row := range rows {
		value := finiteOrZero(row.Values[metric])
		// Days before a series' first non-zero day are not data: client error
		// reports are swept after CLIENT_ERROR_RETENTION_DAYS (7 by default),
		// and a series can predate the feature. Scored as zeros they read as
		// a level shift and a run of spikes. The trainer trims them the same
		// way (anomaly/train.py _series).
		if len(series) == 0 && value == 0 {
			continue
		}
		series = append(series, mlSeriesPoint{Date: row.Day, Value: value})
	}
	return series
}

// handleMLStaffAnomalies answers GET /api/learning/ml/staff/anomalies?days=90.
// The window ends yesterday (UTC): today's partial count would read as a drop.
func (h *Handler) handleMLStaffAnomalies(w http.ResponseWriter, r *http.Request) {
	privateNoStore(w)
	if _, ok := h.mlOwnerProfile(w, r); !ok {
		return
	}
	days := mlQueryInt(r, "days", mlAnomalyDefaultDay, mlAnomalyMinDays, mlAnomalyMaxDays)
	client := h.padMLRaw()
	if client == nil {
		writeMLUnavailable(w, "pad ML service not configured")
		return
	}
	store, ok := h.mlStore()
	if !ok {
		writeMLUnavailable(w, "platform metrics unavailable")
		return
	}
	today := time.Now().UTC().Truncate(24 * time.Hour)
	to := today.AddDate(0, 0, -1)
	from := today.AddDate(0, 0, -days)
	rows, err := store.MLDailyMetrics(r.Context(), from, to)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "platform metrics unavailable")
		return
	}

	ctx, cancel := withMLBudget(r.Context(), mlStaffBudget, false)
	defer cancel()
	type anomalySlot struct {
		metric      string
		raw         json.RawMessage
		unavailable string
	}
	slots := make([]anomalySlot, len(mlAnomalyMetrics))
	eg, _ := safe.NewErrGroup(ctx)
	eg.SetLimit(len(mlAnomalyMetrics))
	for i, metric := range mlAnomalyMetrics {
		slots[i].metric = metric
		series := mlAnomalySeries(rows, metric)
		if len(series) < mlAnomalyMinPoints {
			slots[i].unavailable = "not enough history"
			continue
		}
		idx, name, s := i, metric, series
		eg.Go("learning.ml.anomaly."+name, func(gctx context.Context) error {
			raw, err := client.PredictRaw(gctx, "anomaly", map[string]any{"series": s, "metric": name})
			if err != nil {
				slog.WarnContext(gctx, "learning ml: anomaly unavailable", "metric", name, "error", err)
				slots[idx].unavailable = mlFailureReason(err)
				return nil
			}
			slots[idx].raw = raw
			return nil
		})
	}
	_ = eg.Wait()
	metrics := make([]map[string]any, 0, len(mlAnomalyMetrics))
	unavailable := make([]map[string]any, 0)
	for _, slot := range slots {
		if slot.unavailable != "" {
			unavailable = append(unavailable, map[string]any{"metric": slot.metric, "reason": slot.unavailable})
			continue
		}
		metrics = append(metrics, map[string]any{"metric": slot.metric, "result": slot.raw})
	}
	if len(metrics) == 0 {
		reason := "model unavailable"
		if len(unavailable) > 0 {
			reason, _ = unavailable[0]["reason"].(string)
		}
		writeMLUnavailable(w, reason)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, mlAnomaliesResponse{
		Available:   true,
		Days:        days,
		From:        from.Format(time.DateOnly),
		To:          to.Format(time.DateOnly),
		Metrics:     metrics,
		Unavailable: unavailable,
	})
}
