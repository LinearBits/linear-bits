package admin

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/pgkit"
	"github.com/LinearBits/linear-bits/shared/telemetry"
)

func (h *Handler) registerAnalyticsIntegrationRoutes(mux httproute.Router) {
	admin := httproute.With(mux, httproute.Access(httproute.Staff))
	httproute.With(mux, httproute.Access(httproute.Public)).HandleFunc("GET /api/analytics/config", h.handleGetPublicAnalyticsConfig)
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
	ctx := r.Context()
	out := analyticsIntegrationsResponse{
		Providers:  []analyticsIntegrationConfig{},
		AlertRules: []analyticsAlertRule{},
		RecentLogs: []analyticsTelemetryLogRow{},
	}

	providers, missing, err := h.listAnalyticsIntegrations(ctx)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "failed to load analytics integrations")
		return
	}
	if missing {
		httputil.WriteJSON(w, http.StatusOK, out)
		return
	}
	out.Providers = providers

	rules, rulesMissing, err := h.listAnalyticsAlertRules(ctx)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "failed to load analytics alert rules")
		return
	}
	if !rulesMissing {
		out.AlertRules = rules
		// Coalesce enabled rules into at most one query per source table instead
		// of issuing up to maxAnalyticsAlertRules sequential full-window scans.
		h.measureAlertRules(ctx, out.AlertRules)
	}

	summary, err := h.loadAnalyticsTelemetrySummary(ctx)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "failed to load analytics summary")
		return
	}
	out.Summary = summary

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
	recentLogs, err := h.listAnalyticsTelemetryLogs(ctx, qCategory, qOutcome, qPattern, limit)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "failed to load analytics telemetry logs")
		return
	}
	out.RecentLogs = recentLogs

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

// normalize trims the input and returns what is wrong with it, or "".
func (in *updateAnalyticsIntegrationInput) normalize() string {
	in.PublicIdentifier = strings.TrimSpace(in.PublicIdentifier)
	in.Notes = strings.TrimSpace(in.Notes)
	if utf8.RuneCountInString(in.PublicIdentifier) > 120 {
		return "public_identifier must be at most 120 characters"
	}
	if utf8.RuneCountInString(in.Notes) > 500 {
		return "notes must be at most 500 characters"
	}
	if in.SampleRate < 0 || in.SampleRate > 1 {
		return "sample_rate must be between 0 and 1"
	}
	return ""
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
	var in updateAnalyticsIntegrationInput
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&in); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid integration payload")
		return
	}
	if err := dec.Decode(new(any)); err != io.EOF {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid integration payload")
		return
	}
	if fault := in.normalize(); fault != "" {
		httputil.WriteErr(w, http.StatusBadRequest, fault)
		return
	}

	updated, afterJSON, err := h.updateAnalyticsIntegrationTx(
		r.Context(), actor, audit.RequestMetaFromRequest(r), provider, in,
	)
	if errors.Is(err, errAnalyticsIntegrationNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, "unknown analytics provider")
		return
	}
	if errors.Is(err, errAnalyticsAuditFailed) {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "audit failed")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "failed to update integration config")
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

// normalize trims the input and returns what is wrong with it, or "".
func (in *createAlertRuleInput) normalize() string {
	in.RuleKey = strings.TrimSpace(in.RuleKey)
	in.Title = strings.TrimSpace(in.Title)
	in.MetricKey = strings.TrimSpace(in.MetricKey)
	if !alertRuleKeyPattern.MatchString(in.RuleKey) || !alertRuleKeyPattern.MatchString(in.MetricKey) {
		return "rule_key and metric_key must match " + alertRuleKeyPattern.String()
	}
	if n := utf8.RuneCountInString(in.Title); n == 0 || n > 140 {
		return "title must be 1 to 140 characters"
	}
	switch in.Comparator {
	case "lt", "lte", "gt", "gte":
	default:
		return "comparator must be lt, lte, gt or gte"
	}
	switch in.Severity {
	case "info", "warn", "critical":
	default:
		return "severity must be info, warn or critical"
	}
	if in.WindowHours < 1 || in.WindowHours > 720 {
		return "window_hours must be 1 to 720"
	}
	return ""
}

func (h *Handler) handleCreateAnalyticsAlertRule(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.analyticsManager(w, r)
	if !ok {
		return
	}
	var in createAlertRuleInput
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&in); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid alert rule")
		return
	}
	if err := dec.Decode(new(any)); err != io.EOF {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid alert rule")
		return
	}
	if fault := in.normalize(); fault != "" {
		httputil.WriteErr(w, http.StatusBadRequest, fault)
		return
	}

	rule, err := h.upsertAnalyticsAlertRuleTx(r.Context(), actor, audit.RequestMetaFromRequest(r), in)
	if errors.Is(err, errAnalyticsAuditFailed) {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "audit failed")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "failed to save alert rule")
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
	err := h.deleteAnalyticsAlertRuleTx(r.Context(), actor, audit.RequestMetaFromRequest(r), id)
	if errors.Is(err, errAnalyticsAlertRuleNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, "alert rule not found")
		return
	}
	if errors.Is(err, errAnalyticsAuditFailed) {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "audit failed")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "failed to delete alert rule")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
