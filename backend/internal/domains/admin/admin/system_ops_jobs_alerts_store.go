package admin

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/internal/platform/opsalert"
	"github.com/LinearBits/linear-bits/shared/aispend"
)

var errSystemAlertNotFound = errors.New("alert not found")

type systemOpsStepError struct {
	msg string
	err error
}

func (e *systemOpsStepError) Error() string { return e.msg + ": " + e.err.Error() }
func (e *systemOpsStepError) Unwrap() error { return e.err }

func (h *Handler) queryProblemStatsState(ctx context.Context) (systemProblemStatsState, error) {
	var watermark, refreshed *time.Time
	err := h.db.Pool().QueryRow(ctx, `select nullif(watermark, '-infinity'::timestamptz), refreshed_at
  from public.problem_stats_refresh limit 1`).Scan(&watermark, &refreshed)
	if err != nil && !database.IsNoRows(err) {
		return systemProblemStatsState{}, err
	}
	return systemProblemStatsState{Available: true, Watermark: watermark, RefreshedAt: refreshed}, nil
}

func (h *Handler) systemReportState(ctx context.Context) ([]systemReportRun, map[string]int64, error) {
	pool := h.db.Pool()
	rows, err := pool.Query(ctx, `select id, kind, to_char(scheduled_date, 'YYYY-MM-DD'), status,
  recipient_count, delivered_count, last_error, created_at, completed_at
  from public.admin_platform_report_runs order by created_at desc, id desc limit 10`)
	if err != nil {
		return nil, nil, err
	}
	runs := []systemReportRun{}
	for rows.Next() {
		var run systemReportRun
		if err := rows.Scan(&run.ID, &run.Kind, &run.ScheduledDate, &run.Status, &run.RecipientCount,
			&run.DeliveredCount, &run.LastError, &run.CreatedAt, &run.CompletedAt); err != nil {
			rows.Close()
			return nil, nil, err
		}
		run.LastError = clipSystemText(run.LastError, systemErrorRunes)
		runs = append(runs, run)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, nil, err
	}
	deliveries := map[string]int64{}
	t, err := h.firstExistingTable(ctx, "public.admin_platform_report_deliveries")
	if err != nil || t == "" {
		return runs, deliveries, err
	}
	drows, err := pool.Query(ctx, `select status, count(*) from public.admin_platform_report_deliveries
  where created_at >= now() - interval '30 days' group by status`)
	if err != nil {
		return nil, nil, err
	}
	defer drows.Close()
	for drows.Next() {
		var s string
		var n int64
		if err := drows.Scan(&s, &n); err != nil {
			return nil, nil, err
		}
		deliveries[s] = n
	}
	return runs, deliveries, drows.Err()
}

func (h *Handler) systemMailOutboxBacklog(ctx context.Context) (systemOutboxBacklog, error) {
	b, err := notificationemail.QueryOutboxBacklog(ctx, h.db.Pool())
	return systemOutboxBacklog{
		Available: b.Available, Pending: b.Pending, Retrying: b.Retrying,
		DeadLettered7d: b.DeadLettered7d, Delivered24h: b.Delivered24h,
		OldestPendingAt: b.OldestPendingAt, LastError: clipSystemText(b.LastError, systemErrorRunes),
	}, err
}

func (h *Handler) systemCalendlyOutboxBacklog(ctx context.Context) (systemOutboxBacklog, error) {
	if h.h1.Calendly == nil {
		return systemOutboxBacklog{}, nil
	}
	b, err := h.h1.Calendly.OutboxBacklog(ctx)
	return systemOutboxBacklog{
		Available: b.Available, Pending: b.Pending, Retrying: b.Retrying,
		DeadLettered7d: b.DeadLettered7d, Delivered24h: b.Delivered24h,
		OldestPendingAt: b.OldestPendingAt, LastError: clipSystemText(b.LastError, systemErrorRunes),
	}, err
}

func (h *Handler) alertAckColumnsExist(ctx context.Context) (bool, error) {
	return opsalert.AlertAckColumnsExist(ctx, h.db.Pool())
}

func (h *Handler) querySystemAlerts(
	ctx context.Context,
	search string,
	hasAck, unackedOnly bool,
	start, end int,
) ([]systemAlertRow, int, error) {
	like := ""
	if search != "" {
		like = likeContains(search)
	}
	rows, total, isCount, err := opsalert.ListAlertEvents(ctx, h.db.Pool(), like, hasAck, unackedOnly, start, end-start)
	if err != nil {
		if isCount {
			return nil, 0, &systemOpsStepError{msg: "alerts count failed", err: err}
		}
		return nil, 0, &systemOpsStepError{msg: "alerts list failed", err: err}
	}
	out := make([]systemAlertRow, len(rows))
	for i, r := range rows {
		out[i] = systemAlertRow{
			Key: r.Key, LastFiredAt: r.LastFiredAt,
			LastMessage: clipSystemText(r.LastMessage, systemMessageRunes),
			FireCount:   r.FireCount, UpdatedAt: r.UpdatedAt,
			AcknowledgedAt: r.AcknowledgedAt, AcknowledgedBy: r.AcknowledgedBy,
		}
	}
	return out, total, nil
}

func (h *Handler) acknowledgeSystemAlert(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	key string,
	actorID any,
) (systemAlertRow, error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return systemAlertRow{}, &systemOpsStepError{msg: "alert acknowledge failed", err: err}
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	before, found, err := opsalert.LockAlertEventForUpdate(ctx, tx, key)
	if err != nil {
		return systemAlertRow{}, &systemOpsStepError{msg: "alert acknowledge failed", err: err}
	}
	if !found {
		return systemAlertRow{}, errSystemAlertNotFound
	}
	after, err := opsalert.AcknowledgeAlertEventTx(ctx, tx, key, actorID)
	if err != nil {
		return systemAlertRow{}, &systemOpsStepError{msg: "alert acknowledge failed", err: err}
	}
	row := systemAlertRow{
		Key: after.Key, LastFiredAt: after.LastFiredAt,
		LastMessage: clipSystemText(after.LastMessage, systemMessageRunes),
		FireCount:   after.FireCount, UpdatedAt: after.UpdatedAt,
		AcknowledgedAt: after.AcknowledgedAt, AcknowledgedBy: after.AcknowledgedBy,
	}
	beforeJSON, _ := json.Marshal(map[string]any{
		"acknowledgedAt": before.AcknowledgedAt, "acknowledgedBy": before.AcknowledgedBy, "lastFiredAt": before.LastFiredAt,
	})
	afterJSON, _ := json.Marshal(map[string]any{
		"acknowledgedAt": row.AcknowledgedAt, "acknowledgedBy": row.AcknowledgedBy, "lastFiredAt": row.LastFiredAt,
	})
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: auditUpdate, Resource: "ops_alert_events", RecordID: key,
		Summary: "Acknowledged alert " + key, Before: beforeJSON, After: afterJSON,
	}); err != nil {
		return systemAlertRow{}, &systemOpsStepError{msg: "audit write failed; the alert was not acknowledged", err: err}
	}
	if err := tx.Commit(ctx); err != nil {
		return systemAlertRow{}, &systemOpsStepError{msg: "alert acknowledge failed", err: err}
	}
	return row, nil
}

func (h *Handler) querySystemAISpend(ctx context.Context, days int) ([]systemSpendRow, error) {
	rows, err := aispend.QueryDailySpend(ctx, h.db.Pool(), days, systemAISpendRows)
	if err != nil {
		return nil, err
	}
	out := make([]systemSpendRow, len(rows))
	for i, r := range rows {
		out[i] = systemSpendRow{
			Day: r.Day, Source: r.Source, Model: r.Model, Kind: r.Kind, Calls: r.Calls,
			PromptTokens: r.PromptTokens, CompletionTokens: r.CompletionTokens, CostCents: r.CostCents,
		}
	}
	return out, nil
}
