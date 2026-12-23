package admin

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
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

// systemOutboxState reads a leased outbox's backlog. Both outboxes share the
// delivered_at / dead_lettered_at / attempts shape; only the mail outbox has
// suppressed_at, which also ends a row.
func (h *Handler) systemOutboxState(ctx context.Context, table string, hasSuppressed bool) (systemOutboxBacklog, error) {
	out := systemOutboxBacklog{}
	t, err := h.firstExistingTable(ctx, table)
	if err != nil || t == "" {
		return out, err
	}
	open := "delivered_at is null and dead_lettered_at is null"
	if hasSuppressed {
		open += " and suppressed_at is null"
	}
	var lastError *string
	err = h.db.Pool().QueryRow(ctx, `select
  count(*) filter (where `+open+` and attempts = 0),
  count(*) filter (where `+open+` and attempts > 0),
  count(*) filter (where dead_lettered_at >= now() - interval '7 days'),
  count(*) filter (where delivered_at >= now() - interval '24 hours'),
  min(created_at) filter (where `+open+`),
  (select last_error from `+t+` where coalesce(last_error, '') <> '' order by updated_at desc limit 1)
  from `+t).Scan(&out.Pending, &out.Retrying, &out.DeadLettered7d, &out.Delivered24h, &out.OldestPendingAt, &lastError)
	if err != nil {
		return out, err
	}
	out.Available = true
	if lastError != nil {
		out.LastError = clipSystemText(*lastError, systemErrorRunes)
	}
	return out, nil
}

// alertAckColumnsExist reports whether migration 308 has added the
// acknowledgement columns, so the list can read them without failing on a
// database that is still one release behind.
func (h *Handler) alertAckColumnsExist(ctx context.Context) (bool, error) {
	var ok bool
	err := h.db.Pool().QueryRow(ctx, `select exists (
  select 1 from information_schema.columns
  where table_schema = 'public' and table_name = 'ops_alert_events' and column_name = 'acknowledged_at')`).Scan(&ok)
	return ok, err
}

func (h *Handler) querySystemAlerts(
	ctx context.Context,
	search string,
	hasAck, unackedOnly bool,
	start, end int,
) ([]systemAlertRow, int, error) {
	where := "true"
	args := []any{}
	if search != "" {
		args = append(args, likeContains(search))
		where = "(key ilike $1 or last_message ilike $1)"
	}
	// An acknowledgement older than the last firing is stale: the condition
	// came back, so the key counts as unacknowledged again.
	ackCols := "null::timestamptz, null::text"
	if hasAck {
		ackCols = "acknowledged_at, acknowledged_by::text"
		if unackedOnly {
			where += " and (acknowledged_at is null or acknowledged_at < last_fired_at)"
		}
	}
	var total int
	if err := h.db.Pool().QueryRow(ctx, `select count(*) from public.ops_alert_events where `+where, args...).Scan(&total); err != nil {
		return nil, 0, &systemOpsStepError{msg: "alerts count failed", err: err}
	}
	args = append(args, end-start, start)
	n := len(args)
	rows, err := h.db.Pool().Query(ctx, `select key, last_fired_at, last_message, fire_count, updated_at, `+ackCols+`
  from public.ops_alert_events where `+where+`
  order by last_fired_at desc, key limit $`+strconv.Itoa(n-1)+` offset $`+strconv.Itoa(n), args...)
	if err != nil {
		return nil, 0, &systemOpsStepError{msg: "alerts list failed", err: err}
	}
	defer rows.Close()
	out := []systemAlertRow{}
	for rows.Next() {
		var row systemAlertRow
		if err := rows.Scan(&row.Key, &row.LastFiredAt, &row.LastMessage, &row.FireCount, &row.UpdatedAt,
			&row.AcknowledgedAt, &row.AcknowledgedBy); err != nil {
			return nil, 0, &systemOpsStepError{msg: "alerts list failed", err: err}
		}
		row.LastMessage = clipSystemText(row.LastMessage, systemMessageRunes)
		out = append(out, row)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, &systemOpsStepError{msg: "alerts list failed", err: err}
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

	var before systemAlertRow
	err = tx.QueryRow(ctx, `
select key, last_fired_at, last_message, fire_count, updated_at, acknowledged_at, acknowledged_by::text
  from public.ops_alert_events where key = $1 for update`, key).
		Scan(&before.Key, &before.LastFiredAt, &before.LastMessage, &before.FireCount, &before.UpdatedAt,
			&before.AcknowledgedAt, &before.AcknowledgedBy)
	if database.IsNoRows(err) {
		return systemAlertRow{}, errSystemAlertNotFound
	}
	if err != nil {
		return systemAlertRow{}, &systemOpsStepError{msg: "alert acknowledge failed", err: err}
	}
	var row systemAlertRow
	if err := tx.QueryRow(ctx, `
update public.ops_alert_events
   set acknowledged_at = now(), acknowledged_by = $2
 where key = $1
returning key, last_fired_at, last_message, fire_count, updated_at, acknowledged_at, acknowledged_by::text`,
		key, actorID).Scan(&row.Key, &row.LastFiredAt, &row.LastMessage, &row.FireCount, &row.UpdatedAt,
		&row.AcknowledgedAt, &row.AcknowledgedBy); err != nil {
		return systemAlertRow{}, &systemOpsStepError{msg: "alert acknowledge failed", err: err}
	}
	row.LastMessage = clipSystemText(row.LastMessage, systemMessageRunes)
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
	rows, err := h.db.Pool().Query(ctx, `select
  to_char((occurred_at at time zone 'utc')::date, 'YYYY-MM-DD') as day,
  coalesce(nullif(btrim(source), ''), 'unattributed') as source,
  model, kind, count(*)::bigint,
  coalesce(sum(prompt_tokens), 0)::bigint, coalesce(sum(completion_tokens), 0)::bigint,
  coalesce(sum(cost_cents), 0)::float8
  from public.ai_usage_ledger
  where occurred_at >= (((now() at time zone 'utc')::date - ($1::int - 1))::timestamp at time zone 'utc')
  group by 1, 2, 3, 4
  order by 1 desc, 8 desc
  limit $2`, days, systemAISpendRows)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []systemSpendRow{}
	for rows.Next() {
		var row systemSpendRow
		if err := rows.Scan(&row.Day, &row.Source, &row.Model, &row.Kind, &row.Calls,
			&row.PromptTokens, &row.CompletionTokens, &row.CostCents); err != nil {
			return nil, err
		}
		out = append(out, row)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return out, nil
}
