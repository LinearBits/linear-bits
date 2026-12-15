package opsalert

import (
	"context"
	"errors"
	"fmt"
	"log/slog"

	"github.com/jackc/pgx/v5/pgxpool"
)

type errorReportCounts interface {
	RecentErrors(context.Context) (browser, backend int, err error)
}

type pgErrorReportCounts struct{ pool *pgxpool.Pool }

func (p pgErrorReportCounts) RecentErrors(ctx context.Context) (browser, backend int, err error) {
	err = p.pool.QueryRow(ctx, `select
 count(*) filter (where r.app <> 'backend')::int,
 count(*) filter (where r.app = 'backend')::int
 from public.client_error_reports r
 left join public.client_error_triage t on t.fingerprint = r.fingerprint
 where r.received_at > now() - interval '5 minutes'
 and coalesce(t.status, 'open') = 'open'`).Scan(&browser, &backend)
	return
}

func (w *Worker) checkErrorReports(ctx context.Context) {
	if w.errorReports == nil || w.notifier == nil {
		return
	}
	queryCtx, cancel := context.WithTimeout(ctx, checkTimeout)
	browser, backend, err := w.errorReports.RecentErrors(queryCtx)
	cancel()
	if err != nil {
		slog.Warn("opsalert: error report count failed", "error", err)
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

func (w *Worker) SetErrorCollectorHealth(dropped func() uint64) { w.collectorDropped = dropped }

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
