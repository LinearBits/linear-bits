package admin

import (
	"encoding/json"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/pgkit"
	"github.com/LinearBits/linear-bits/shared/telemetry"
)

func (h *Handler) registerAnalyticsIntegrationRoutes(mux httproute.Router) {
	admin := httproute.With(mux, httproute.Access(httproute.Staff))
	mux.HandleFunc("GET /api/analytics/config", h.handleGetPublicAnalyticsConfig)
	admin.HandleFunc("GET /api/admin/analytics/integrations", h.handleGetAnalyticsIntegrations)
	admin.HandleFunc("PUT /api/admin/analytics/integrations/{provider}", h.handleUpdateAnalyticsIntegration)
	admin.HandleFunc("POST /api/admin/analytics/alert-rules", h.handleCreateAnalyticsAlertRule)
	admin.HandleFunc("DELETE /api/admin/analytics/alert-rules/{id}", h.handleDeleteAnalyticsAlertRule)
}

func (h *Handler) handleGetPublicAnalyticsConfig(w http.ResponseWriter, r *http.Request) {
	configs := h.loadCachedIntegrations(r.Context())
	out := publicAnalyticsConfigResponse{
		Providers: make(map[string]publicAnalyticsProviderConfig, len(configs)),
		FetchedAt: time.Now().UTC().Format(time.RFC3339),
	}
	for k, cfg := range configs {
		out.Providers[k] = publicAnalyticsProviderConfig{
			Enabled:          cfg.Enabled,
			PublicIdentifier: cfg.PublicIdentifier,
			SampleRate:       cfg.SampleRate,
			ConsentRequired:  cfg.ConsentRequired,
			DebugMode:        cfg.DebugMode,
		}
	}
	w.Header().Set("Cache-Control", "public, max-age=30")
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (h *Handler) analyticsManager(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	return h.adminProfileWith(w, r, func(p *identitykit.Profile) bool {
		return p.CanAccessModule(identitykit.ModuleAnalytics, identitykit.GrantManage)
	})
}

func (h *Handler) analyticsReader(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	return h.adminProfileWith(w, r, func(p *identitykit.Profile) bool {
		return p.CanViewModule(identitykit.ModuleAnalytics)
	})
}

func (h *Handler) handleGetAnalyticsIntegrations(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.analyticsReader(w, r); !ok {
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "analytics unavailable")
		return
	}
	ctx := r.Context()
	out := analyticsIntegrationsResponse{
		Providers:  []analyticsIntegrationConfig{},
		AlertRules: []analyticsAlertRule{},
		RecentLogs: []analyticsTelemetryLogRow{},
	}

	rows, err := h.db.Pool().Query(ctx, `
select provider, display_name, enabled, public_identifier, sample_rate::float8,
       consent_required, debug_mode, notes,
       to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
from public.analytics_integration_configs
order by provider`)
	if err != nil {
		if isMissingRelationError(err) {
			httputil.WriteJSON(w, http.StatusOK, out)
			return
		}
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "failed to load analytics integrations")
		return
	}
	for rows.Next() {
		var row analyticsIntegrationConfig
		if err := rows.Scan(&row.Provider, &row.DisplayName, &row.Enabled, &row.PublicIdentifier,
			&row.SampleRate, &row.ConsentRequired, &row.DebugMode, &row.Notes, &row.UpdatedAt); err != nil {
			rows.Close()
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "failed to scan analytics integrations")
			return
		}
		out.Providers = append(out.Providers, analyticsIntegrationForDeployment(row))
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "failed to load analytics integrations")
		return
	}

	ruleRows, err := h.db.Pool().Query(ctx, `
select id::text, rule_key, title, metric_key, comparator, threshold::float8,
       window_hours, enabled, severity
from public.analytics_alert_rules
order by created_at desc, rule_key
limit $1`, maxAnalyticsAlertRules)
	if err != nil {
		if !isMissingRelationError(err) {
			httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "failed to load analytics alert rules")
			return
		}
	} else {
		for ruleRows.Next() {
			var rule analyticsAlertRule
			if err := ruleRows.Scan(&rule.ID, &rule.RuleKey, &rule.Title, &rule.MetricKey,
				&rule.Comparator, &rule.Threshold, &rule.WindowHours, &rule.Enabled, &rule.Severity); err != nil {
				ruleRows.Close()
				httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "failed to scan analytics alert rules")
				return
			}
			out.AlertRules = append(out.AlertRules, rule)
		}
		ruleRows.Close()
		if err := ruleRows.Err(); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "failed to load analytics alert rules")
			return
		}
		// Coalesce enabled rules into at most one query per source table instead
		// of issuing up to maxAnalyticsAlertRules sequential full-window scans.
		h.measureAlertRules(ctx, out.AlertRules)
	}

	if err := h.db.Pool().QueryRow(ctx, `
select
  count(*)::int,
  count(*) filter (where outcome = 'failure')::int,
  count(*) filter (where outcome = 'denied')::int
from public.analytics_telemetry_logs
where created_at >= now() - interval '24 hours'`).Scan(&out.Summary.TotalLogs24h, &out.Summary.FailureLogs24h, &out.Summary.DeniedLogs24h); err != nil && !isMissingRelationError(err) {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "failed to load analytics summary")
		return
	}

	qCategory := strings.TrimSpace(r.URL.Query().Get("category"))
	if qCategory == "all" {
		qCategory = ""
	}
	qOutcome := strings.TrimSpace(r.URL.Query().Get("outcome"))
	if qOutcome == "all" {
		qOutcome = ""
	}
	// A byte cut split a multi-byte character; Postgres refused the invalid
	// UTF-8 and the swallowed error read as "no logs match".
	qSearch := clipSearchTerm(r.URL.Query().Get("q"), 80)
	limit := 50
	if rawLimit := strings.TrimSpace(r.URL.Query().Get("limit")); rawLimit != "" {
		if parsed, convErr := strconv.Atoi(rawLimit); convErr == nil {
			if parsed < 1 {
				parsed = 1
			} else if parsed > 200 {
				parsed = 200
			}
			limit = parsed
		}
	}

	qPattern := ""
	if qSearch != "" {
		qPattern = likeContains(qSearch)
	}
	logRows, err := h.db.Pool().Query(ctx, `
select id, category, event_name, outcome, plan_id, feature_key, meter_key, metadata,
       to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
from public.analytics_telemetry_logs
where ($1 = '' or category = $1)
  and ($2 = '' or outcome = $2)
  and ($3 = '' or event_name ilike $3 escape '\'
       or feature_key ilike $3 escape '\'
       or meter_key ilike $3 escape '\'
       or plan_id ilike $3 escape '\')
order by created_at desc, id desc
limit $4`, qCategory, qOutcome, qPattern, limit)
	if err != nil {
		if !isMissingRelationError(err) {
			httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "failed to load analytics telemetry logs")
			return
		}
	} else {
		for logRows.Next() {
			var row analyticsTelemetryLogRow
			if err := logRows.Scan(&row.ID, &row.Category, &row.EventName, &row.Outcome,
				&row.PlanID, &row.FeatureKey, &row.MeterKey, &row.Metadata, &row.CreatedAt); err != nil {
				logRows.Close()
				httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "failed to scan analytics telemetry logs")
				return
			}
			out.RecentLogs = append(out.RecentLogs, row)
		}
		logRows.Close()
		if err := logRows.Err(); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "failed to load analytics telemetry logs")
			return
		}
	}

	httputil.WriteJSON(w, http.StatusOK, out)
}

type updateAnalyticsIntegrationInput struct {
	Enabled          bool    `json:"enabled"`
	PublicIdentifier string  `json:"public_identifier"`
	SampleRate       float64 `json:"sample_rate"`
	ConsentRequired  bool    `json:"consent_required"`
	DebugMode        bool    `json:"debug_mode"`
	Notes            string  `json:"notes"`
}

func (in *updateAnalyticsIntegrationInput) normalizeAndValid() bool {
	in.PublicIdentifier = strings.TrimSpace(in.PublicIdentifier)
	in.Notes = strings.TrimSpace(in.Notes)
	if len(in.PublicIdentifier) > 120 || len(in.Notes) > 500 {
		return false
	}
	if in.SampleRate < 0 || in.SampleRate > 1 {
		return false
	}
	return true
}

func (h *Handler) handleUpdateAnalyticsIntegration(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.analyticsManager(w, r)
	if !ok {
		return
	}
	provider := strings.TrimSpace(r.PathValue("provider"))
	if !validIntegrationProviders[provider] {
		httputil.WriteErr(w, http.StatusBadRequest, "unknown analytics provider")
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "analytics unavailable")
		return
	}
	var in updateAnalyticsIntegrationInput
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&in); err != nil || !in.normalizeAndValid() {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid integration payload")
		return
	}
	if err := dec.Decode(new(any)); err != io.EOF {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid integration payload")
		return
	}

	tx, err := h.db.Pool().Begin(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "failed to update integration config")
		return
	}
	defer tx.Rollback(r.Context()) //nolint:errcheck
	var updated analyticsIntegrationConfig
	err = tx.QueryRow(r.Context(), `
update public.analytics_integration_configs
set enabled = $2,
    public_identifier = $3,
    sample_rate = $4,
    consent_required = $5,
    debug_mode = $6,
    notes = $7,
    updated_at = now(),
    updated_by = $8::uuid
where provider = $1
returning provider, display_name, enabled, public_identifier, sample_rate::float8,
          consent_required, debug_mode, notes,
          to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`,
		provider, in.Enabled, in.PublicIdentifier, in.SampleRate, in.ConsentRequired, in.DebugMode, in.Notes, actor.ID,
	).Scan(&updated.Provider, &updated.DisplayName, &updated.Enabled, &updated.PublicIdentifier,
		&updated.SampleRate, &updated.ConsentRequired, &updated.DebugMode, &updated.Notes, &updated.UpdatedAt)
	if database.IsNoRows(err) {
		httputil.WriteErr(w, http.StatusNotFound, "unknown analytics provider")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "failed to update integration config")
		return
	}
	afterJSON, _ := json.Marshal(updated)
	if err := insertAudit(r.Context(), tx, actor, r, auditEntry{
		Action:   auditConfig,
		Resource: "analytics_integrations",
		RecordID: provider,
		Summary:  "updated analytics integration " + provider,
		After:    afterJSON,
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "audit failed")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "failed to update integration config")
		return
	}
	h.invalidateIntegrationCache()
	telemetry.AnalyticsEvent(r.Context(), "integration_config_updated", provider, "ok", "enabled", updated.Enabled, "sample_rate", updated.SampleRate)
	h.recordTelemetryLog("analytics", "integration_config_updated", "ok", "", "", provider, afterJSON)
	httputil.WriteJSON(w, http.StatusOK, analyticsIntegrationForDeployment(updated))
}

type createAlertRuleInput struct {
	RuleKey     string  `json:"rule_key"`
	Title       string  `json:"title"`
	MetricKey   string  `json:"metric_key"`
	Comparator  string  `json:"comparator"`
	Threshold   float64 `json:"threshold"`
	WindowHours int     `json:"window_hours"`
	Severity    string  `json:"severity"`
	Enabled     bool    `json:"enabled"`
}

func (in *createAlertRuleInput) normalizeAndValid() bool {
	in.RuleKey = strings.TrimSpace(in.RuleKey)
	in.Title = strings.TrimSpace(in.Title)
	in.MetricKey = strings.TrimSpace(in.MetricKey)
	if !alertRuleKeyPattern.MatchString(in.RuleKey) || !alertRuleKeyPattern.MatchString(in.MetricKey) {
		return false
	}
	if len(in.Title) == 0 || len(in.Title) > 140 {
		return false
	}
	switch in.Comparator {
	case "lt", "lte", "gt", "gte":
	default:
		return false
	}
	switch in.Severity {
	case "info", "warn", "critical":
	default:
		return false
	}
	if in.WindowHours < 1 || in.WindowHours > 720 {
		return false
	}
	return true
}

func (h *Handler) handleCreateAnalyticsAlertRule(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.analyticsManager(w, r)
	if !ok {
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "analytics unavailable")
		return
	}
	var in createAlertRuleInput
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&in); err != nil || !in.normalizeAndValid() {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid alert rule")
		return
	}
	if err := dec.Decode(new(any)); err != io.EOF {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid alert rule")
		return
	}

	tx, err := h.db.Pool().Begin(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "failed to save alert rule")
		return
	}
	defer tx.Rollback(r.Context()) //nolint:errcheck
	var rule analyticsAlertRule
	err = tx.QueryRow(r.Context(), `
insert into public.analytics_alert_rules (
  rule_key, title, metric_key, comparator, threshold, window_hours, enabled, severity
) values ($1, $2, $3, $4, $5, $6, $7, $8)
on conflict (rule_key) do update set
  title = excluded.title,
  metric_key = excluded.metric_key,
  comparator = excluded.comparator,
  threshold = excluded.threshold,
  window_hours = excluded.window_hours,
  enabled = excluded.enabled,
  severity = excluded.severity,
  updated_at = now()
returning id::text, rule_key, title, metric_key, comparator, threshold::float8, window_hours, enabled, severity`,
		in.RuleKey, in.Title, in.MetricKey, in.Comparator, in.Threshold, in.WindowHours, in.Enabled, in.Severity,
	).Scan(&rule.ID, &rule.RuleKey, &rule.Title, &rule.MetricKey, &rule.Comparator, &rule.Threshold, &rule.WindowHours, &rule.Enabled, &rule.Severity)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "failed to save alert rule")
		return
	}
	afterJSON, _ := json.Marshal(rule)
	if err := insertAudit(r.Context(), tx, actor, r, auditEntry{
		Action:   auditCreate,
		Resource: "analytics_alert_rules",
		RecordID: rule.ID,
		Summary:  "saved telemetry alert rule " + rule.RuleKey,
		After:    afterJSON,
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "audit failed")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "failed to save alert rule")
		return
	}
	if rule.Enabled {
		rules := []analyticsAlertRule{rule}
		h.measureAlertRules(r.Context(), rules)
		rule = rules[0]
	}
	httputil.WriteJSON(w, http.StatusOK, rule)
}

func (h *Handler) handleDeleteAnalyticsAlertRule(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.analyticsManager(w, r)
	if !ok {
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if !pgkit.IsCanonicalUUID(id) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid alert rule id")
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "analytics unavailable")
		return
	}
	tx, err := h.db.Pool().Begin(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "failed to delete alert rule")
		return
	}
	defer tx.Rollback(r.Context()) //nolint:errcheck
	tag, err := tx.Exec(r.Context(), `delete from public.analytics_alert_rules where id = $1::uuid`, id)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "failed to delete alert rule")
		return
	}
	if tag.RowsAffected() == 0 {
		httputil.WriteErr(w, http.StatusNotFound, "alert rule not found")
		return
	}
	if err := insertAudit(r.Context(), tx, actor, r, auditEntry{
		Action:   auditDelete,
		Resource: "analytics_alert_rules",
		RecordID: id,
		Summary:  "deleted telemetry alert rule " + id,
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "audit failed")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "failed to delete alert rule")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
