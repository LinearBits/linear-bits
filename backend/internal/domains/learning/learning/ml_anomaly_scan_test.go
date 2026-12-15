package learning

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"syscall"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/shared/padml"
)

type scanStore struct {
	rows     []mlDailyMetrics
	from, to time.Time
	err      error
}

func (s *scanStore) MLDailyMetrics(_ context.Context, from, to time.Time) ([]mlDailyMetrics, error) {
	s.from, s.to = from, to
	return s.rows, s.err
}

type scanPad struct {
	answer   func(metric string, series []mlSeriesPoint) (json.RawMessage, error)
	asked    []string
	payloads []map[string]any
}

func (p *scanPad) PredictRaw(_ context.Context, module string, payload any) (json.RawMessage, error) {
	if module != "anomaly" {
		return nil, errors.New("unexpected module " + module)
	}
	body := payload.(map[string]any)
	metric := body["metric"].(string)
	p.asked = append(p.asked, metric)
	p.payloads = append(p.payloads, body)
	return p.answer(metric, body["series"].([]mlSeriesPoint))
}

// scanDays is n days of every metric at base, ending on last; client_errors
// has only its last five days (the rest swept), so it lacks history.
func scanDays(last time.Time, n int, base float64) []mlDailyMetrics {
	rows := make([]mlDailyMetrics, 0, n)
	for i := n - 1; i >= 0; i-- {
		day := last.AddDate(0, 0, -i)
		values := map[string]float64{}
		for _, metric := range mlAnomalyMetrics {
			values[metric] = base
		}
		if i >= 5 {
			values["client_errors"] = 0
		}
		rows = append(rows, mlDailyMetrics{Day: day.Format(time.DateOnly), Values: values})
	}
	return rows
}

func anomalyJSON(t *testing.T, anomalies []map[string]any, extra map[string]any) json.RawMessage {
	t.Helper()
	body := map[string]any{
		"points":      []map[string]any{{"date": "2026-11-01", "value": 1}},
		"anomalies":   anomalies,
		"level_shift": nil,
		"trend":       "flat",
	}
	for k, v := range extra {
		body[k] = v
	}
	raw, err := json.Marshal(body)
	if err != nil {
		t.Fatal(err)
	}
	return raw
}

func TestMLAnomalyScanReportsOnlyTheScannedDay(t *testing.T) {
	day := time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC)
	store := &scanStore{rows: scanDays(day, mlAnomalyDefaultDay, 40)}
	pad := &scanPad{answer: func(metric string, series []mlSeriesPoint) (json.RawMessage, error) {
		switch metric {
		case "signups":
			return anomalyJSON(t, []map[string]any{
				{"date": "2026-10-20", "value": 90, "expected": 40, "z": 5.1, "direction": "spike"},
				{"date": "2026-11-01", "value": 117, "expected": 42, "z": 6.7, "direction": "spike"},
			}, nil), nil
		case "attempts":
			// An older anomaly only: the day itself is fine.
			return anomalyJSON(t, []map[string]any{
				{"date": "2026-10-03", "value": 1, "expected": 40, "z": -4, "direction": "drop"},
			}, nil), nil
		default:
			return anomalyJSON(t, nil, nil), nil
		}
	}}
	s := &MLAnomalyScanner{store: store, pad: pad}

	scan, err := s.ScanDay(context.Background(), day.Add(13*time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	if !store.to.Equal(day) || !store.from.Equal(day.AddDate(0, 0, -(mlAnomalyDefaultDay-1))) {
		t.Fatalf("window %s..%s", store.from, store.to)
	}
	if scan.Scored != 5 || scan.Failed != 0 {
		t.Fatalf("scored %d failed %d (client_errors has too little history)", scan.Scored, scan.Failed)
	}
	for _, metric := range pad.asked {
		if metric == "client_errors" {
			t.Fatal("a metric with too little history was sent to the model")
		}
	}
	if len(scan.Findings) != 1 {
		t.Fatalf("findings = %+v", scan.Findings)
	}
	f := scan.Findings[0]
	if f.Metric != "signups" || f.Day != "2026-11-01" || f.Value != 117 || f.Expected != 42 || f.Z != 6.7 || f.Direction != "spike" {
		t.Fatalf("finding = %+v", f)
	}
	series := pad.payloads[0]["series"].([]mlSeriesPoint)
	if len(series) != mlAnomalyDefaultDay || series[len(series)-1].Date != "2026-11-01" {
		t.Fatalf("series ends %s with %d points", series[len(series)-1].Date, len(series))
	}
}

func TestMLAnomalyScanCountsUnpromotedAndFailedAnswersAsFailed(t *testing.T) {
	day := time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC)
	store := &scanStore{rows: scanDays(day, 30, 10)}
	pad := &scanPad{answer: func(metric string, _ []mlSeriesPoint) (json.RawMessage, error) {
		switch metric {
		case "signups":
			// A development pad serving an unpromoted artifact.
			return anomalyJSON(t, []map[string]any{
				{"date": "2026-11-01", "value": 117, "expected": 42, "z": 6.7, "direction": "spike"},
			}, map[string]any{"degraded": true, "degraded_reason": "unpromoted"}), nil
		case "attempts":
			return nil, &padml.StatusError{Path: "/predict/anomaly", Status: http.StatusConflict}
		case "submissions":
			return json.RawMessage(`{"not":"an anomaly answer"}`), nil
		default:
			return anomalyJSON(t, nil, nil), nil
		}
	}}
	s := &MLAnomalyScanner{store: store, pad: pad}

	scan, err := s.ScanDay(context.Background(), day)
	if err != nil {
		t.Fatal(err)
	}
	if scan.Scored != 2 || scan.Failed != 3 || len(scan.Findings) != 0 {
		t.Fatalf("scan = %+v", scan)
	}
}

func TestMLAnomalyScanSurfacesDatabaseErrors(t *testing.T) {
	s := &MLAnomalyScanner{store: &scanStore{err: errors.New("db down")}, pad: &scanPad{}}
	if _, err := s.ScanDay(context.Background(), time.Now()); err == nil {
		t.Fatal("a database failure must be an error, not an empty scan")
	}
	if NewMLAnomalyScanner(nil, nil) != nil || NewMLAnomalyScanner(&Repository{}, padml.New(padml.Config{})) != nil {
		t.Fatal("an unconfigured pad client must not yield a scanner")
	}
}

func TestMLAnomalyScanShortCircuitsWhenServiceRefusesConnection(t *testing.T) {
	day := time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC)
	store := &scanStore{rows: scanDays(day, 30, 10)}
	pad := &scanPad{answer: func(_ string, _ []mlSeriesPoint) (json.RawMessage, error) {
		return nil, syscall.ECONNREFUSED
	}}
	s := &MLAnomalyScanner{store: store, pad: pad}

	scan, err := s.ScanDay(context.Background(), day)
	if err != nil {
		t.Fatal(err)
	}
	if len(pad.asked) != 1 {
		t.Fatalf("asked = %v, want 1 call before short-circuiting", pad.asked)
	}
	if scan.Scored != 0 || scan.Failed != 5 {
		t.Fatalf("scan = %+v, want scored=0 failed=5", scan)
	}
}
