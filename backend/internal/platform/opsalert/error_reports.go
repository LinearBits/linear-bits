package opsalert

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// ErrorReportSample is the minimal report row returned by clienterror.
type ErrorReportSample struct {
	Fingerprint string
	App         string
}

// ErrorReportSource supplies recent client error reports owned by admin/clienterror.
type ErrorReportSource func(ctx context.Context, since time.Time) ([]ErrorReportSample, error)

type errorReportCounts interface {
	RecentErrors(context.Context) (browser, backend int, err error)
}

type triagedErrorReportCounts struct {
	pool   *pgxpool.Pool
	source ErrorReportSource
}

func (p triagedErrorReportCounts) RecentErrors(ctx context.Context) (browser, backend int, err error) {
	if p.source == nil {
		return 0, 0, nil
	}
	samples, err := p.source(ctx, time.Now().UTC().Add(-5*time.Minute))
	if err != nil {
		return 0, 0, err
	}
	if len(samples) == 0 {
		return 0, 0, nil
	}
	seen := make(map[string]struct{}, len(samples))
	fps := make([]string, 0, len(samples))
	for _, s := range samples {
		if _, dup := seen[s.Fingerprint]; !dup {
			seen[s.Fingerprint] = struct{}{}
			fps = append(fps, s.Fingerprint)
		}
	}
	statuses := make(map[string]string, len(fps))
	if p.pool != nil {
		rows, err := p.pool.Query(ctx, `
select fingerprint, status
from platform.client_error_triage
where fingerprint = any($1::text[])`, fps)
		if err != nil {
			return 0, 0, err
		}
		defer rows.Close()
		for rows.Next() {
			var fp, st string
			if err := rows.Scan(&fp, &st); err != nil {
				return 0, 0, err
			}
			statuses[fp] = st
		}
		if err := rows.Err(); err != nil {
			return 0, 0, err
		}
	}
	for _, s := range samples {
		st := statuses[s.Fingerprint]
		if st != "" && st != "open" {
			continue
		}
		if s.App == "backend" {
			backend++
		} else {
			browser++
		}
	}
	return browser, backend, nil
}

func (w *Worker) checkErrorReports(ctx context.Context) {
	if w.errorReports == nil || w.notifier == nil {
		return
	}
	queryCtx, cancel := context.WithTimeout(ctx, checkTimeout)
	browser, backend, err := w.errorReports.RecentErrors(queryCtx)
	cancel()
	if err != nil {
		slog.WarnContext(ctx, "opsalert: error report count failed", "error", err)
		return
	}
	for _, sample := range []struct {
		source string
		count  int
	}{{"browser", browser}, {"backend", backend}} {
		key := "errors." + sample.source + "_rate"
		if sample.count < 20 {
			w.recoverIfFired(ctx, key, key, sample.source+" errors below threshold", "Fewer than 20 open error reports in the last five minutes.")
			continue
		}
		w.fired[key] = true
		_, _ = w.notifier.Notify(ctx, Event{Key: key, Severity: SeverityCritical,
			Title: sample.source + " error spike", Message: fmt.Sprintf("%d open error reports in five minutes. Investigate /admin/errors.", sample.count)})
	}
}

func (w *Worker) checkErrorCollector(ctx context.Context) {
	if w.collectorDropped == nil || w.notifier == nil {
		return
	}
	total := w.collectorDropped()
	delta := total - w.lastCollectorDropped
	w.lastCollectorDropped = total
	const key = "errors.collector_dropped"
	if delta == 0 {
		// The drop count is per replica, like the 5xx count: a replica that just
		// booted reads zero and must not announce another replica's ongoing
		// drops as recovered, which also cleared that firing's debounce.
		if w.fired[key] {
			_, err := w.notifier.Recover(ctx, key, "Error collector recovered", "No error reports were dropped during this interval.")
			if err == nil || errors.Is(err, ErrSuppressed) {
				w.fired[key] = false
			}
		}
		return
	}
	w.fired[key] = true
	_, _ = w.notifier.Notify(ctx, Event{Key: key, Severity: SeverityCritical, Title: "Error reports are being dropped", Message: fmt.Sprintf("%d reports lost on this replica during this interval; inspect database health and collector capacity.", delta)})
}
