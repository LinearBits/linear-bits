package admin

import (
	"errors"
	"log/slog"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/opsalert"
	"github.com/LinearBits/linear-bits/shared/aispend"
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
	migrations := systemMigrationsState{
		Available:      migErr == nil,
		AppliedVersion: mig.AppliedVersion,
		LatestVersion:  mig.LatestVersion,
		AppliedCount:   mig.AppliedCount,
		TotalCount:     mig.TotalCount,
		PendingCount:   len(mig.Pending),
		DriftedCount:   len(mig.Drifted),
		UpToDate:       migErr == nil && len(mig.Pending) == 0 && len(mig.Drifted) == 0,
	}

	seeds := []systemSeedRow{}
	states, seedErr := h.db.InspectSeeds(ctx)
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

	problemStats := systemProblemStatsState{Available: false}
	if t, err := h.firstExistingTable(ctx, "public.problem_stats_refresh"); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "jobs lookup failed")
		return
	} else if t != "" {
		state, err := h.queryProblemStatsState(ctx)
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "problem stats lookup failed")
			return
		}
		problemStats = state
	}

	reports := systemPlatformReportsState{Available: false, Runs: []systemReportRun{}, Deliveries: map[string]int64{}}
	if t, err := h.firstExistingTable(ctx, "public.admin_platform_report_runs"); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "jobs lookup failed")
		return
	} else if t != "" {
		runs, deliveries, err := h.systemReportState(ctx)
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "report runs lookup failed")
			return
		}
		reports = systemPlatformReportsState{Available: true, Runs: runs, Deliveries: deliveries}
	}

	mailBacklog, err := h.systemMailOutboxBacklog(ctx)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "mail backlog lookup failed")
		return
	}
	calendlyBacklog, err := h.systemCalendlyOutboxBacklog(ctx)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "calendly backlog lookup failed")
		return
	}

	httputil.WriteJSON(w, http.StatusOK, systemJobsResponse{
		GeneratedAt:     time.Now().UTC(),
		Migrations:      migrations,
		Seeds:           seeds,
		ProblemStats:    problemStats,
		PlatformReports: reports,
		MailOutbox:      mailBacklog,
		CalendlyOutbox:  calendlyBacklog,
	})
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

func (h *Handler) handleSystemAlerts(w http.ResponseWriter, r *http.Request) {
	if !h.systemReady(w, r) {
		return
	}
	ctx := r.Context()
	search := strings.TrimSpace(r.URL.Query().Get("q"))
	unackedOnly := r.URL.Query().Get("unacknowledged") == "1"
	start, end := parsePagination(r)
	hasAlerts, err := opsalert.HasAlertEventsTable(ctx, h.db.Pool())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "alerts lookup failed")
		return
	}
	if !hasAlerts {
		writeSystemUnavailable(w, nil)
		return
	}
	hasAck, err := h.alertAckColumnsExist(ctx)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "alerts lookup failed")
		return
	}
	out, total, err := h.querySystemAlerts(ctx, search, hasAck, unackedOnly, start, end)
	if err != nil {
		var stepErr *systemOpsStepError
		if errors.As(err, &stepErr) {
			httputil.LogAndWriteErr(w, stepErr.err, http.StatusInternalServerError, stepErr.msg)
			return
		}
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
	row, err := h.acknowledgeSystemAlert(ctx, actor, r, key, actorID)
	if errors.Is(err, errSystemAlertNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, err.Error())
		return
	}
	if err != nil {
		var stepErr *systemOpsStepError
		if errors.As(err, &stepErr) {
			if strings.HasPrefix(stepErr.msg, "audit write failed") {
				httputil.LogAndWriteErr(w, stepErr.err, http.StatusInternalServerError, stepErr.msg, "key", key)
				return
			}
			httputil.LogAndWriteErr(w, stepErr.err, http.StatusInternalServerError, stepErr.msg)
			return
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "alert acknowledge failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, systemAlertRowResponse{Row: row})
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
	hasLedger, err := aispend.HasUsageLedger(ctx, h.db.Pool())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "ai spend lookup failed")
		return
	}
	if !hasLedger {
		writeSystemUnavailable(w, map[string]any{"days": days, "summary": summarizeSystemSpend(nil)})
		return
	}
	out, err := h.querySystemAISpend(ctx, days)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "ai spend query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, systemSpendListResponse{
		Rows: out, Total: len(out), Available: true, Days: days,
		Summary: summarizeSystemSpend(out),
	})
}
