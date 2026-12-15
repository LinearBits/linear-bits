package opsalert

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"math"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// The daily metric anomaly check.
//
// Once a UTC day, shortly after midnight, the worker asks the trained anomaly
// model (linearml-pad, through AnomalySource) about yesterday's six platform
// series — signups, attempts, submissions, active learners, client errors and
// feedback — and pages once per metric the model flags on that day:
//
//	Signups spiked: 117 vs 42 expected (z 6.7) on 2026-11-01. …
//
// Each metric has one alert key (ml.anomaly.<metric>), so the System → Alerts
// list shows one row per metric whose acknowledgement goes stale when a later
// day flags it again, like every other key. The scan for day D only ever runs
// on day D+1, so "this key fired since today's midnight" is exactly "day D was
// already paged": a rerun after a deploy, a retry, or a second replica stays
// quiet. Replicas also take an advisory lock around the scan, so two of them
// never score and page the same day at once.
//
// A metric counts only when a promoted model answered for it (AnomalySource's
// contract). When none did — the service is off, the model is untrained, or it
// was busy — the scan retries every anomalyRetryAfter for the rest of the day.

// MetricAnomaly is one metric the model flagged on the scanned day.
type MetricAnomaly struct {
	Metric    string
	Day       string // YYYY-MM-DD
	Value     float64
	Expected  float64
	Z         float64
	Direction string // "spike" or "drop"
}

// AnomalyScan is one day's answer.
type AnomalyScan struct {
	// Scored is how many metrics a promoted model answered for; Failed how
	// many it could not. A metric with too little history is neither.
	Scored   int
	Failed   int
	Findings []MetricAnomaly
}

// AnomalySource scores the platform's daily series ending on day (UTC).
type AnomalySource interface {
	ScanDay(ctx context.Context, day time.Time) (AnomalyScan, error)
}

const (
	// anomalyGrace waits past midnight so yesterday's last writes have landed.
	anomalyGrace = 30 * time.Minute
	// anomalyRetryAfter spaces the retries of a scan the model did not answer.
	anomalyRetryAfter = time.Hour
	// anomalyLockedRetry re-checks soon after another replica held the scan:
	// by then its pages are in the ledger and this replica's rerun is quiet.
	anomalyLockedRetry = 10 * time.Minute
	// anomalyScanBudget bounds one scan (six model calls) inside a tick.
	anomalyScanBudget = 45 * time.Second
	anomalyKeyPrefix  = "ml.anomaly."
)

// AnomalyKey is a metric's alert key.
func AnomalyKey(metric string) string { return anomalyKeyPrefix + strings.TrimSpace(metric) }

var anomalyMetricLabels = map[string]string{
	"signups":         "Signups",
	"attempts":        "Attempts",
	"submissions":     "Code submissions",
	"active_learners": "Active learners",
	"client_errors":   "Client errors",
	"feedback":        "Feedback reports",
}

// anomalyEvent words one finding. The stored row keeps the key and the
// message only, so the message carries the whole story.
func anomalyEvent(a MetricAnomaly) Event {
	label := anomalyMetricLabels[a.Metric]
	if label == "" {
		label = strings.ReplaceAll(a.Metric, "_", " ")
		if label != "" {
			label = strings.ToUpper(label[:1]) + label[1:]
		}
	}
	verb := "spiked"
	if a.Direction == "drop" {
		verb = "dropped"
	}
	return Event{
		Key:      AnomalyKey(a.Metric),
		Severity: SeverityWarning,
		Title:    label + " " + verb,
		Message: fmt.Sprintf("%s %s: %s vs %s expected (z %.1f) on %s. "+
			"Flagged by the anomaly model, so check the cause before acting; the series is in Admin → ML Lab → Anomalies.",
			label, verb, anomalyNumber(a.Value), anomalyNumber(a.Expected), a.Z, a.Day),
	}
}

// anomalyNumber prints a count as a count and a fractional expectation with
// one decimal only when it is small enough for the decimal to matter.
func anomalyNumber(v float64) string {
	if math.Abs(v) >= 10 || math.Abs(v-math.Round(v)) < 0.05 {
		return fmt.Sprintf("%.0f", math.Round(v))
	}
	return fmt.Sprintf("%.1f", v)
}

// SetAnomalySource enables the daily anomaly check. Call before Run.
func (w *Worker) SetAnomalySource(source AnomalySource) {
	if w == nil {
		return
	}
	w.anomalies = source
}

// scanLocker runs fn while holding a cross-replica lock; ran is false when
// another replica holds it.
type scanLocker interface {
	TryRun(ctx context.Context, fn func(context.Context)) (ran bool, err error)
}

type pgAdvisoryLock struct{ pool *pgxpool.Pool }

func (l pgAdvisoryLock) TryRun(ctx context.Context, fn func(context.Context)) (bool, error) {
	// Only taking the lock is bounded here; fn carries its own scan budget.
	lockCtx, cancel := context.WithTimeout(ctx, checkTimeout)
	defer cancel()
	return database.TryWithAdvisoryLock(lockCtx, l.pool, "opsalert:ml-anomaly-scan", func() { fn(ctx) })
}

// checkAnomalies runs the day's scan once it is due.
func (w *Worker) checkAnomalies(ctx context.Context) {
	if w.anomalies == nil {
		return
	}
	now := w.now().UTC()
	today := now.Truncate(24 * time.Hour)
	if now.Sub(today) < anomalyGrace {
		return
	}
	day := today.AddDate(0, 0, -1)
	if w.anomalyDone == day.Format(time.DateOnly) || now.Before(w.anomalyRetryAt) {
		return
	}
	scan := func(ctx context.Context) { w.scanAnomalies(ctx, now, today, day) }
	if w.anomalyLock == nil {
		scan(ctx)
		return
	}
	ran, err := w.anomalyLock.TryRun(ctx, scan)
	switch {
	case err != nil:
		slog.Warn("opsalert: anomaly scan lock failed", "error", err)
		w.anomalyRetryAt = now.Add(anomalyRetryAfter)
	case !ran:
		w.anomalyRetryAt = now.Add(anomalyLockedRetry)
	}
}

func (w *Worker) scanAnomalies(ctx context.Context, now, today, day time.Time) {
	sctx, cancel := context.WithTimeout(ctx, anomalyScanBudget)
	result, err := w.anomalies.ScanDay(sctx, day)
	cancel()
	if err != nil {
		slog.Warn("opsalert: anomaly scan failed", "day", day.Format(time.DateOnly), "error", err)
		w.anomalyRetryAt = now.Add(anomalyRetryAfter)
		return
	}
	dayKey := day.Format(time.DateOnly)
	undelivered := 0
	for _, finding := range result.Findings {
		if finding.Day != dayKey || strings.TrimSpace(finding.Metric) == "" {
			continue
		}
		key := AnomalyKey(finding.Metric)
		if w.notifier.FiredWithin(ctx, key, now.Sub(today)) {
			continue
		}
		if _, err := w.notifier.Notify(ctx, anomalyEvent(finding)); err != nil &&
			!errors.Is(err, ErrSuppressed) && !errors.Is(err, ErrDebounced) {
			undelivered++
		}
	}
	// Every metric answered (or had too little history to ask about) and every
	// page went out: the day is done. Otherwise retry later; what was paged
	// already stays quiet.
	if result.Failed == 0 && undelivered == 0 {
		w.anomalyDone = dayKey
		return
	}
	w.anomalyRetryAt = now.Add(anomalyRetryAfter)
}
