package admin

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// ---- background jobs -------------------------------------------------------

type systemSeedRow struct {
	Name            string     `json:"name"`
	Status          string     `json:"status"`
	RowCount        int64      `json:"row_count"`
	ChecksumCurrent bool       `json:"checksum_current"`
	LastRunAt       *time.Time `json:"last_run_at"`
}

type systemReportRun struct {
	ID             int64      `json:"id"`
	Kind           string     `json:"kind"`
	ScheduledDate  *string    `json:"scheduled_date"`
	Status         string     `json:"status"`
	RecipientCount int        `json:"recipient_count"`
	DeliveredCount int        `json:"delivered_count"`
	LastError      string     `json:"last_error"`
	CreatedAt      time.Time  `json:"created_at"`
	CompletedAt    *time.Time `json:"completed_at"`
}

type systemOutboxBacklog struct {
	Available       bool       `json:"available"`
	Pending         int64      `json:"pending"`
	Retrying        int64      `json:"retrying"`
	DeadLettered7d  int64      `json:"dead_lettered_7d"`
	Delivered24h    int64      `json:"delivered_24h"`
	OldestPendingAt *time.Time `json:"oldest_pending_at"`
	LastError       string     `json:"last_error"`
}

func (h *Handler) handleSystemJobs(w http.ResponseWriter, r *http.Request) {
	if !h.systemReady(w, r) {
		return
	}
	ctx := r.Context()
	pool := h.db.Pool()

	// Same inspection the overview's Health "Migrations up to date" uses.
	mig, migErr := database.InspectMigrations(ctx, pool)
	if migErr != nil {
		slog.Warn("admin: system jobs migration inspect failed", "error", migErr)
		mig.LatestVersion = database.LatestMigration()
	}
	migrations := map[string]any{
		"available":      migErr == nil,
		"appliedVersion": mig.AppliedVersion,
		"latestVersion":  mig.LatestVersion,
		"appliedCount":   mig.AppliedCount,
		"totalCount":     mig.TotalCount,
		"pendingCount":   len(mig.Pending),
		"driftedCount":   len(mig.Drifted),
		"upToDate":       migErr == nil && len(mig.Pending) == 0 && len(mig.Drifted) == 0,
	}

	seeds := []systemSeedRow{}
	states, seedErr := database.InspectSeeds(ctx, pool)
	if seedErr != nil {
		slog.Warn("admin: system jobs seed inspect failed", "error", seedErr)
	}
	for _, s := range states {
		row := systemSeedRow{Name: s.Name, Status: s.Status, RowCount: s.RowCount, ChecksumCurrent: s.ChecksumCurrent}
		if !s.LastRunAt.IsZero() {
			at := s.LastRunAt.UTC()
			row.LastRunAt = &at
		}
		seeds = append(seeds, row)
	}
	sort.Slice(seeds, func(i, j int) bool { return seeds[i].Name < seeds[j].Name })

	problemStats := map[string]any{"available": false}
	if t, err := h.firstExistingTable(ctx, "public.problem_stats_refresh"); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "jobs lookup failed")
		return
	} else if t != "" {
		var watermark, refreshed *time.Time
		err := pool.QueryRow(ctx, `select nullif(watermark, '-infinity'::timestamptz), refreshed_at
  from public.problem_stats_refresh limit 1`).Scan(&watermark, &refreshed)
		if err != nil && !database.IsNoRows(err) {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "problem stats lookup failed")
			return
		}
		problemStats = map[string]any{"available": true, "watermark": watermark, "refreshed_at": refreshed}
	}

	reports := map[string]any{"available": false, "runs": []systemReportRun{}, "deliveries": map[string]int64{}}
	if t, err := h.firstExistingTable(ctx, "public.admin_platform_report_runs"); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "jobs lookup failed")
		return
	} else if t != "" {
		runs, deliveries, err := h.systemReportState(ctx)
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "report runs lookup failed")
			return
		}
		reports = map[string]any{"available": true, "runs": runs, "deliveries": deliveries}
	}

	mailBacklog, err := h.systemOutboxState(ctx, "kernel.notification_email_outbox", true)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "mail backlog lookup failed")
		return
	}
	calendlyBacklog, err := h.systemOutboxState(ctx, "crm_ops.calendly_booking_outbox", false)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "calendly backlog lookup failed")
		return
	}

	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"generatedAt":     time.Now().UTC(),
		"migrations":      migrations,
		"seeds":           seeds,
		"problemStats":    problemStats,
		"platformReports": reports,
		"mailOutbox":      mailBacklog,
		"calendlyOutbox":  calendlyBacklog,
	})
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

// ---- ops alerts ------------------------------------------------------------

type systemAlertRow struct {
	Key         string    `json:"key"`
	LastFiredAt time.Time `json:"last_fired_at"`
	LastMessage string    `json:"last_message"`
	FireCount   int       `json:"fire_count"`
	UpdatedAt   time.Time `json:"updated_at"`
	// AcknowledgedAt/By are null until an operator acknowledges the key, and
	// null on a database that has not run migration 308 yet.
	AcknowledgedAt *time.Time `json:"acknowledgedAt"`
	AcknowledgedBy *string    `json:"acknowledgedBy"`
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

func (h *Handler) handleSystemAlerts(w http.ResponseWriter, r *http.Request) {
	if !h.systemReady(w, r) {
		return
	}
	ctx := r.Context()
	search := strings.TrimSpace(r.URL.Query().Get("q"))
	unackedOnly := r.URL.Query().Get("unacknowledged") == "1"
	start, end := parsePagination(r)
	t, err := h.firstExistingTable(ctx, "public.ops_alert_events")
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "alerts lookup failed")
		return
	}
	if t == "" {
		writeSystemUnavailable(w, nil)
		return
	}
	hasAck, err := h.alertAckColumnsExist(ctx)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "alerts lookup failed")
		return
	}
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
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "alerts count failed")
		return
	}
	args = append(args, end-start, start)
	n := len(args)
	rows, err := h.db.Pool().Query(ctx, `select key, last_fired_at, last_message, fire_count, updated_at, `+ackCols+`
  from public.ops_alert_events where `+where+`
  order by last_fired_at desc, key limit $`+strconv.Itoa(n-1)+` offset $`+strconv.Itoa(n), args...)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "alerts list failed")
		return
	}
	defer rows.Close()
	out := []systemAlertRow{}
	for rows.Next() {
		var row systemAlertRow
		if err := rows.Scan(&row.Key, &row.LastFiredAt, &row.LastMessage, &row.FireCount, &row.UpdatedAt,
			&row.AcknowledgedAt, &row.AcknowledgedBy); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "alerts list failed")
			return
		}
		row.LastMessage = clipSystemText(row.LastMessage, systemMessageRunes)
		out = append(out, row)
	}
	if err := rows.Err(); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "alerts list failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, systemAlertsResponse(out, total, hasAck))
}

// systemAlertsResponse is the alerts list body. `acknowledgements` reports
// whether migration 308's columns exist, so the console can grey its
// "Unacknowledged only" toggle on a database that cannot honour the filter.
func systemAlertsResponse(rows []systemAlertRow, total int, hasAck bool) map[string]any {
	return map[string]any{"rows": rows, "total": total, "available": true, "acknowledgements": hasAck}
}

// handleAcknowledgeSystemAlert stamps the alert key with the acting owner.
// Owner-only like every System route; 404 for a key the ledger never fired.
// The row is locked, stamped and audited in one transaction so an unwritable
// audit row leaves the alert unacknowledged.
func (h *Handler) handleAcknowledgeSystemAlert(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	key := strings.TrimSpace(r.PathValue("key"))
	if key == "" || len(key) > 200 {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid alert key")
		return
	}
	ctx := r.Context()
	hasAck, err := h.alertAckColumnsExist(ctx)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "alerts lookup failed")
		return
	}
	if !hasAck {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "alert acknowledgement needs migration 308")
		return
	}
	actorID, err := database.ParseUUID(actor.ID)
	if err != nil {
		httputil.WriteErr(w, http.StatusForbidden, "owner profile id invalid")
		return
	}
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "alert acknowledge failed")
		return
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	var before systemAlertRow
	err = tx.QueryRow(ctx, `
select key, last_fired_at, last_message, fire_count, updated_at, acknowledged_at, acknowledged_by::text
  from public.ops_alert_events where key = $1 for update`, key).
		Scan(&before.Key, &before.LastFiredAt, &before.LastMessage, &before.FireCount, &before.UpdatedAt,
			&before.AcknowledgedAt, &before.AcknowledgedBy)
	if database.IsNoRows(err) {
		httputil.WriteErr(w, http.StatusNotFound, "alert not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "alert acknowledge failed")
		return
	}
	var row systemAlertRow
	if err := tx.QueryRow(ctx, `
update public.ops_alert_events
   set acknowledged_at = now(), acknowledged_by = $2
 where key = $1
returning key, last_fired_at, last_message, fire_count, updated_at, acknowledged_at, acknowledged_by::text`,
		key, actorID).Scan(&row.Key, &row.LastFiredAt, &row.LastMessage, &row.FireCount, &row.UpdatedAt,
		&row.AcknowledgedAt, &row.AcknowledgedBy); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "alert acknowledge failed")
		return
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
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError,
			"audit write failed; the alert was not acknowledged", "key", key)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "alert acknowledge failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"row": row})
}

// ---- AI spend --------------------------------------------------------------

// parseSystemSpendDays reads ?days, defaulting to 30 and clamping to 1..90.
func parseSystemSpendDays(raw string) int {
	n, err := strconv.Atoi(strings.TrimSpace(raw))
	if err != nil || n <= 0 {
		return 30
	}
	if n > systemAISpendMax {
		return systemAISpendMax
	}
	return n
}

type systemSpendRow struct {
	Day              string  `json:"day"`
	Source           string  `json:"source"`
	Model            string  `json:"model"`
	Kind             string  `json:"kind"`
	Calls            int64   `json:"calls"`
	PromptTokens     int64   `json:"prompt_tokens"`
	CompletionTokens int64   `json:"completion_tokens"`
	CostCents        float64 `json:"cost_cents"`
}

type systemSpendTotal struct {
	Key              string  `json:"key"`
	Calls            int64   `json:"calls"`
	PromptTokens     int64   `json:"prompt_tokens"`
	CompletionTokens int64   `json:"completion_tokens"`
	CostCents        float64 `json:"cost_cents"`
}

type systemSpendSummary struct {
	Total    systemSpendTotal   `json:"total"`
	BySource []systemSpendTotal `json:"by_source"`
	ByModel  []systemSpendTotal `json:"by_model"`
	ByDay    []systemSpendTotal `json:"by_day"`
}

// summarizeSystemSpend folds the day×source×model rows into totals per
// feature, per model and per day. Totals sort by cost, days newest first.
func summarizeSystemSpend(rows []systemSpendRow) systemSpendSummary {
	fold := func(keyOf func(systemSpendRow) string) map[string]*systemSpendTotal {
		m := map[string]*systemSpendTotal{}
		for _, row := range rows {
			k := keyOf(row)
			t := m[k]
			if t == nil {
				t = &systemSpendTotal{Key: k}
				m[k] = t
			}
			t.Calls += row.Calls
			t.PromptTokens += row.PromptTokens
			t.CompletionTokens += row.CompletionTokens
			t.CostCents += row.CostCents
		}
		return m
	}
	flatten := func(m map[string]*systemSpendTotal) []systemSpendTotal {
		out := make([]systemSpendTotal, 0, len(m))
		for _, t := range m {
			out = append(out, *t)
		}
		return out
	}
	byCost := func(out []systemSpendTotal) []systemSpendTotal {
		sort.Slice(out, func(i, j int) bool {
			if out[i].CostCents != out[j].CostCents {
				return out[i].CostCents > out[j].CostCents
			}
			return out[i].Key < out[j].Key
		})
		return out
	}
	var total systemSpendTotal
	total.Key = "total"
	for _, row := range rows {
		total.Calls += row.Calls
		total.PromptTokens += row.PromptTokens
		total.CompletionTokens += row.CompletionTokens
		total.CostCents += row.CostCents
	}
	days := flatten(fold(func(r systemSpendRow) string { return r.Day }))
	sort.Slice(days, func(i, j int) bool { return days[i].Key > days[j].Key })
	return systemSpendSummary{
		Total:    total,
		BySource: byCost(flatten(fold(func(r systemSpendRow) string { return r.Source }))),
		ByModel:  byCost(flatten(fold(func(r systemSpendRow) string { return r.Model }))),
		ByDay:    days,
	}
}

func (h *Handler) handleSystemAISpend(w http.ResponseWriter, r *http.Request) {
	if !h.systemReady(w, r) {
		return
	}
	ctx := r.Context()
	days := parseSystemSpendDays(r.URL.Query().Get("days"))
	t, err := h.firstExistingTable(ctx, "public.ai_usage_ledger")
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "ai spend lookup failed")
		return
	}
	if t == "" {
		writeSystemUnavailable(w, map[string]any{"days": days, "summary": summarizeSystemSpend(nil)})
		return
	}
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
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "ai spend query failed")
		return
	}
	defer rows.Close()
	out := []systemSpendRow{}
	for rows.Next() {
		var row systemSpendRow
		if err := rows.Scan(&row.Day, &row.Source, &row.Model, &row.Kind, &row.Calls,
			&row.PromptTokens, &row.CompletionTokens, &row.CostCents); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "ai spend query failed")
			return
		}
		out = append(out, row)
	}
	if err := rows.Err(); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "ai spend query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"rows": out, "total": len(out), "available": true, "days": days,
		"summary": summarizeSystemSpend(out),
	})
}
