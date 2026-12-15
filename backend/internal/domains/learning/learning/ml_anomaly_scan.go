package learning

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"math"
	"syscall"
	"time"

	"github.com/LinearBits/linear-bits/shared/padml"
)

// The ops alert worker's daily anomaly scan (internal/platform/opsalert, wired in
// internal/app). It reads the same six daily series the owner anomalies route
// charts (handleMLStaffAnomalies), so a page and the ML Lab chart can never
// disagree about what was scored, and asks the anomaly model about the last
// day only.
//
// A result counts only when a promoted artifact produced it: the pad answers
// 409 until one exists, and a development pad that serves an unpromoted
// artifact flags its answer `degraded` (linearml_core.promotion
// mark_unpromoted_result). Either way the metric is reported as failed, not
// scored, so the worker retries instead of reading silence as "all clear".

// MLAnomalyFinding is one metric the anomaly model flagged on the scanned day.
type MLAnomalyFinding struct {
	Metric    string
	Day       string
	Value     float64
	Expected  float64
	Z         float64
	Direction string // "spike" or "drop"
}

// MLAnomalyScan is one day's scan over every metric.
type MLAnomalyScan struct {
	// Scored is how many metrics a promoted anomaly model answered for.
	Scored int
	// Failed is how many it could not answer for (service off, untrained,
	// busy, degraded). A metric with too little history is neither.
	Failed   int
	Findings []MLAnomalyFinding
}

type mlAnomalyPredictor interface {
	PredictRaw(ctx context.Context, module string, payload any) (json.RawMessage, error)
}

type mlDailyMetricsReader interface {
	MLDailyMetrics(ctx context.Context, from, to time.Time) ([]mlDailyMetrics, error)
}

// MLAnomalyScanner runs the anomaly model over the platform's daily series.
type MLAnomalyScanner struct {
	store      mlDailyMetricsReader
	pad        mlAnomalyPredictor
	callBudget time.Duration
}

// mlAnomalyCallBudget bounds one metric's model call; six of them run in turn.
const mlAnomalyCallBudget = 10 * time.Second

// NewMLAnomalyScanner returns nil when the pad client is not configured, so
// the worker never schedules a scan that can only fail.
func NewMLAnomalyScanner(repo *Repository, pad *padml.Client) *MLAnomalyScanner {
	if repo == nil || pad == nil || !pad.Available() {
		return nil
	}
	return &MLAnomalyScanner{store: repo, pad: pad, callBudget: mlAnomalyCallBudget}
}

// ScanDay scores each metric's series over the mlAnomalyDefaultDay days that
// end on day (a UTC date, which should be complete: yesterday) and returns the
// anomalies the model flagged on day itself. An error is a database failure;
// model failures are counted in Failed.
func (s *MLAnomalyScanner) ScanDay(ctx context.Context, day time.Time) (MLAnomalyScan, error) {
	day = day.UTC().Truncate(24 * time.Hour)
	rows, err := s.store.MLDailyMetrics(ctx, day.AddDate(0, 0, -(mlAnomalyDefaultDay-1)), day)
	if err != nil {
		return MLAnomalyScan{}, err
	}
	dayKey := day.Format(time.DateOnly)
	var scan MLAnomalyScan
	serviceUnavailable := false
	for _, metric := range mlAnomalyMetrics {
		series := mlAnomalySeries(rows, metric)
		if len(series) < mlAnomalyMinPoints || series[len(series)-1].Date != dayKey {
			continue
		}
		if serviceUnavailable {
			scan.Failed++
			continue
		}
		raw, err := s.predict(ctx, metric, series)
		if err != nil {
			logMLFailure(ctx, "learning ml: anomaly scan unavailable", err, "metric", metric)
			scan.Failed++
			if errors.Is(err, syscall.ECONNREFUSED) || errors.Is(err, padml.ErrNotConfigured) || errors.Is(err, padml.ErrOverloaded) {
				serviceUnavailable = true
			}
			continue
		}
		finding, flagged, valid := anomalyOnDay(raw, dayKey)
		if !valid {
			slog.WarnContext(ctx, "learning ml: anomaly scan answer not from a promoted model", "metric", metric)
			scan.Failed++
			continue
		}
		scan.Scored++
		if flagged {
			finding.Metric = metric
			scan.Findings = append(scan.Findings, finding)
		}
	}
	return scan, nil
}

func (s *MLAnomalyScanner) predict(ctx context.Context, metric string, series []mlSeriesPoint) (json.RawMessage, error) {
	budget := s.callBudget
	if budget <= 0 {
		budget = mlAnomalyCallBudget
	}
	ctx, cancel := context.WithTimeout(ctx, budget)
	defer cancel()
	return s.pad.PredictRaw(ctx, "anomaly", map[string]any{"series": series, "metric": metric})
}

// anomalyOnDay reads an anomaly answer: valid is false for a degraded
// (unpromoted) or malformed one; flagged reports an anomaly dated day.
func anomalyOnDay(raw json.RawMessage, day string) (finding MLAnomalyFinding, flagged, valid bool) {
	var body struct {
		Degraded  bool `json:"degraded"`
		Anomalies []struct {
			Date      string  `json:"date"`
			Value     float64 `json:"value"`
			Expected  float64 `json:"expected"`
			Z         float64 `json:"z"`
			Direction string  `json:"direction"`
		} `json:"anomalies"`
		Points json.RawMessage `json:"points"`
	}
	if err := json.Unmarshal(raw, &body); err != nil || body.Degraded || len(body.Points) == 0 {
		return MLAnomalyFinding{}, false, false
	}
	for _, a := range body.Anomalies {
		if a.Date != day || !finite(a.Value) || !finite(a.Expected) || !finite(a.Z) {
			continue
		}
		direction := a.Direction
		if direction != "spike" && direction != "drop" {
			direction = "spike"
			if a.Value < a.Expected {
				direction = "drop"
			}
		}
		return MLAnomalyFinding{Day: day, Value: a.Value, Expected: a.Expected, Z: a.Z, Direction: direction}, true, true
	}
	return MLAnomalyFinding{}, false, true
}

func finite(v float64) bool { return !math.IsNaN(v) && !math.IsInf(v, 0) }
