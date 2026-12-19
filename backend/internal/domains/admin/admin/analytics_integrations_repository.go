package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"regexp"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/shared/pgkit"
	"github.com/LinearBits/linear-bits/shared/telemetry"
	"github.com/jackc/pgx/v5/pgconn"
)

const (
	analyticsConfigCacheTTL = 30 * time.Second
	// analyticsConfigFailureTTL holds the fallback after a failed read so a
	// struggling database is not queried again by every telemetry event and
	// every public config request.
	analyticsConfigFailureTTL = 5 * time.Second
	maxAnalyticsAlertRules      = 200
	telemetryLogRetentionDays   = 90
	telemetryPruneInterval      = time.Hour
	telemetryLogPruneBatch      = 1000
	maxTelemetryLogPruneBatches = 20
	referenceGTMContainer     = "GTM-TLLQ6NR3"
	referenceGA4Property      = "G-64QKHT19SV"
)

var validIntegrationProviders = map[string]bool{
	"gtm":                    true,
	"ga4":                    true,
	"posthog":                true,
	"first_party_engagement": true,
	"structured_logging":     true,
}

var alertRuleKeyPattern = regexp.MustCompile(`^[a-z0-9][a-z0-9_-]{1,78}$`)

type publicAnalyticsProviderConfig struct {
	Enabled          bool    `json:"enabled"`
	PublicIdentifier string  `json:"public_identifier"`
	SampleRate       float64 `json:"sample_rate"`
	ConsentRequired  bool    `json:"consent_required"`
	DebugMode        bool    `json:"debug_mode"`
}

type publicAnalyticsConfigResponse struct {
	Providers map[string]publicAnalyticsProviderConfig `json:"providers"`
	FetchedAt string                                   `json:"fetched_at"`
}

type analyticsIntegrationConfig struct {
	Provider         string  `json:"provider"`
	DisplayName      string  `json:"display_name"`
	Enabled          bool    `json:"enabled"`
	PublicIdentifier string  `json:"public_identifier"`
	SampleRate       float64 `json:"sample_rate"`
	ConsentRequired  bool    `json:"consent_required"`
	DebugMode        bool    `json:"debug_mode"`
	Notes            string  `json:"notes"`
	UpdatedAt        string  `json:"updated_at"`
}

type analyticsAlertRule struct {
	ID           string  `json:"id"`
	RuleKey      string  `json:"rule_key"`
	Title        string  `json:"title"`
	MetricKey    string  `json:"metric_key"`
	Comparator   string  `json:"comparator"`
	Threshold    float64 `json:"threshold"`
	WindowHours  int     `json:"window_hours"`
	Enabled      bool    `json:"enabled"`
	Severity     string  `json:"severity"`
	CurrentValue float64 `json:"current_value"`
	Triggered    bool    `json:"triggered"`
}

type analyticsTelemetryLogRow struct {
	ID         int64           `json:"id"`
	Category   string          `json:"category"`
	EventName  string          `json:"event_name"`
	Outcome    string          `json:"outcome"`
	PlanID     string          `json:"plan_id"`
	FeatureKey string          `json:"feature_key"`
	MeterKey   string          `json:"meter_key"`
	Metadata   json.RawMessage `json:"metadata"`
	CreatedAt  string          `json:"created_at"`
}

type analyticsTelemetrySummary struct {
	TotalLogs24h   int `json:"total_logs_24h"`
	FailureLogs24h int `json:"failure_logs_24h"`
	DeniedLogs24h  int `json:"denied_logs_24h"`
}

type analyticsIntegrationsResponse struct {
	Providers  []analyticsIntegrationConfig `json:"providers"`
	AlertRules []analyticsAlertRule         `json:"alert_rules"`
	RecentLogs []analyticsTelemetryLogRow   `json:"recent_logs"`
	Summary    analyticsTelemetrySummary    `json:"summary"`
}

func analyticsIntegrationForDeployment(cfg analyticsIntegrationConfig) analyticsIntegrationConfig {
	if strings.TrimRight(config.LoadOrigins().AppURL, "/") == "https://linearbits.com" {
		return cfg
	}
	if (cfg.Provider == "gtm" && cfg.PublicIdentifier == referenceGTMContainer) ||
		(cfg.Provider == "ga4" && cfg.PublicIdentifier == referenceGA4Property) {
		cfg.Enabled = false
		cfg.PublicIdentifier = ""
		cfg.Notes = ""
	}
	return cfg
}

func defaultAnalyticsProviderMap() map[string]analyticsIntegrationConfig {
	configs := map[string]analyticsIntegrationConfig{
		"gtm": {
			Provider: "gtm", DisplayName: "Google Tag Manager", Enabled: true,
			PublicIdentifier: referenceGTMContainer, SampleRate: 1, ConsentRequired: true,
		},
		"ga4": {
			Provider: "ga4", DisplayName: "Google Analytics 4", Enabled: true,
			PublicIdentifier: referenceGA4Property, SampleRate: 1, ConsentRequired: true,
		},
		"posthog": {
			Provider: "posthog", DisplayName: "PostHog Product Analytics & Replay", Enabled: true,
			PublicIdentifier: "eu.i.posthog.com", SampleRate: 0.1, ConsentRequired: true,
		},
		"first_party_engagement": {
			Provider: "first_party_engagement", DisplayName: "First-Party Engagement Collector", Enabled: true,
			PublicIdentifier: "/api/engagement/events", SampleRate: 1, ConsentRequired: true,
		},
		"structured_logging": {
			Provider: "structured_logging", DisplayName: "Backend Structured Telemetry (slog)", Enabled: true,
			PublicIdentifier: "telemetry.events", SampleRate: 1, ConsentRequired: false,
		},
	}
	for provider, cfg := range configs {
		configs[provider] = analyticsIntegrationForDeployment(cfg)
	}
	return configs
}

func (h *Handler) invalidateIntegrationCache() {
	if h == nil {
		return
	}
	h.extraCaches.integrationMu.Lock()
	h.extraCaches.integrationRows = nil
	h.extraCaches.integrationExpires = time.Time{}
	h.extraCaches.integrationMu.Unlock()
}

func (h *Handler) loadCachedIntegrations(ctx context.Context) map[string]analyticsIntegrationConfig {
	defaults := defaultAnalyticsProviderMap()
	if h == nil || h.db == nil || h.db.Pool() == nil {
		return defaults
	}
	now := time.Now().UTC()
	h.extraCaches.integrationMu.RLock()
	if h.extraCaches.integrationRows != nil && now.Before(h.extraCaches.integrationExpires) {
		snap := cloneIntegrationConfigs(h.extraCaches.integrationRows)
		h.extraCaches.integrationMu.RUnlock()
		return snap
	}
	h.extraCaches.integrationMu.RUnlock()

	raw, _, _ := h.extraCaches.integrationLoad.Do("integrations", func() (any, error) {
		checkNow := time.Now().UTC()
		h.extraCaches.integrationMu.RLock()
		if h.extraCaches.integrationRows != nil && checkNow.Before(h.extraCaches.integrationExpires) {
			snap := cloneIntegrationConfigs(h.extraCaches.integrationRows)
			h.extraCaches.integrationMu.RUnlock()
			return snap, nil
		}
		h.extraCaches.integrationMu.RUnlock()

		loadCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer cancel()
		rows, err := h.db.Pool().Query(loadCtx, `
select provider, display_name, enabled, public_identifier, sample_rate::float8,
       consent_required, debug_mode, notes,
       to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
from public.analytics_integration_configs`)
		if err != nil {
			return h.cacheIntegrationFallback(checkNow, defaults), nil
		}
		defer rows.Close()
		loaded := defaultAnalyticsProviderMap()
		for rows.Next() {
			var row analyticsIntegrationConfig
			if scanErr := rows.Scan(&row.Provider, &row.DisplayName, &row.Enabled, &row.PublicIdentifier,
				&row.SampleRate, &row.ConsentRequired, &row.DebugMode, &row.Notes, &row.UpdatedAt); scanErr != nil {
				slog.WarnContext(loadCtx, "admin: skipping unreadable analytics integration row", "error", scanErr)
				continue
			}
			loaded[row.Provider] = analyticsIntegrationForDeployment(row)
		}
		if rows.Err() != nil {
			return h.cacheIntegrationFallback(checkNow, defaults), nil
		}
		h.extraCaches.integrationMu.Lock()
		h.extraCaches.integrationRows = loaded
		h.extraCaches.integrationExpires = checkNow.Add(analyticsConfigCacheTTL)
		snap := cloneIntegrationConfigs(loaded)
		h.extraCaches.integrationMu.Unlock()
		return snap, nil
	})
	if snap, ok := raw.(map[string]analyticsIntegrationConfig); ok {
		return snap
	}
	return defaults
}

func cloneIntegrationConfigs(src map[string]analyticsIntegrationConfig) map[string]analyticsIntegrationConfig {
	snap := make(map[string]analyticsIntegrationConfig, len(src))
	for k, v := range src {
		snap[k] = v
	}
	return snap
}

func (h *Handler) cacheIntegrationFallback(now time.Time, defaults map[string]analyticsIntegrationConfig) map[string]analyticsIntegrationConfig {
	h.extraCaches.integrationMu.Lock()
	defer h.extraCaches.integrationMu.Unlock()
	if h.extraCaches.integrationRows == nil {
		h.extraCaches.integrationRows = defaults
	}
	h.extraCaches.integrationExpires = now.Add(analyticsConfigFailureTTL)
	return cloneIntegrationConfigs(h.extraCaches.integrationRows)
}

// AnalyticsIntegrationEnabled returns whether the named analytics provider is active.
func (h *Handler) AnalyticsIntegrationEnabled(ctx context.Context, provider string) bool {
	if h == nil || h.db == nil || h.db.Pool() == nil {
		return true
	}
	configs := h.loadCachedIntegrations(ctx)
	if cfg, ok := configs[provider]; ok {
		return cfg.Enabled
	}
	return true
}

func isMissingRelationError(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "42P01"
}

func evaluateAlertRule(comparator string, threshold, current float64) bool {
	switch comparator {
	case "lt":
		return current < threshold
	case "lte":
		return current <= threshold
	case "gt":
		return current > threshold
	case "gte":
		return current >= threshold
	default:
		return false
	}
}

type alertMetricKey struct {
	metricKey   string
	windowHours int
}

func clampAlertWindowHours(windowHours int) int {
	if windowHours < 1 {
		return 24
	}
	if windowHours > 720 {
		return 720
	}
	return windowHours
}

// measureAlertRules evaluates all enabled alert rules with at most one scan of
// product_engagement_events and one scan of analytics_telemetry_logs,
// deduplicating identical (metric_key, window_hours) pairs.
func (h *Handler) measureAlertRules(ctx context.Context, rules []analyticsAlertRule) {
	if h.db == nil || h.db.Pool() == nil || len(rules) == 0 {
		return
	}
	values := make(map[alertMetricKey]float64, len(rules))
	var (
		engKeys      []alertMetricKey
		engSeen      = make(map[alertMetricKey]struct{})
		engMaxWindow int
		telKeys      []alertMetricKey
		telSeen      = make(map[alertMetricKey]struct{})
		telMaxWindow int
	)
	for i := range rules {
		rule := &rules[i]
		if !rule.Enabled {
			continue
		}
		mk := alertMetricKey{
			metricKey:   rule.MetricKey,
			windowHours: clampAlertWindowHours(rule.WindowHours),
		}
		switch mk.metricKey {
		case "ingest_failure_count", "entitlement_denied_count":
			if _, ok := telSeen[mk]; !ok {
				telSeen[mk] = struct{}{}
				telKeys = append(telKeys, mk)
				if mk.windowHours > telMaxWindow {
					telMaxWindow = mk.windowHours
				}
			}
		default:
			if _, ok := engSeen[mk]; !ok {
				engSeen[mk] = struct{}{}
				engKeys = append(engKeys, mk)
				if mk.windowHours > engMaxWindow {
					engMaxWindow = mk.windowHours
				}
			}
		}
	}
	if len(engKeys) > 0 {
		h.queryCoalescedEngagementAlerts(ctx, engKeys, engMaxWindow, values)
	}
	if len(telKeys) > 0 {
		h.queryCoalescedTelemetryAlerts(ctx, telKeys, telMaxWindow, values)
	}
	for i := range rules {
		rule := &rules[i]
		if !rule.Enabled {
			continue
		}
		mk := alertMetricKey{
			metricKey:   rule.MetricKey,
			windowHours: clampAlertWindowHours(rule.WindowHours),
		}
		rule.CurrentValue = values[mk]
		rule.Triggered = evaluateAlertRule(rule.Comparator, rule.Threshold, rule.CurrentValue)
	}
}

func (h *Handler) queryCoalescedEngagementAlerts(
	ctx context.Context,
	keys []alertMetricKey,
	maxWindow int,
	out map[alertMetricKey]float64,
) {
	exprs := make([]pgkit.SafeFragment, 0, len(keys)*2)
	args := make([]any, 1, 1+len(keys)*2)
	args[0] = maxWindow
	dest := make([]float64, 0, len(keys)*2)
	type slot struct {
		key       alertMetricKey
		rateIdx   int
		secondIdx int
	}
	slots := make([]slot, len(keys))
	for i, mk := range keys {
		args = append(args, mk.windowHours)
		winIdx := len(args)
		switch mk.metricKey {
		case "checkout_to_purchase_rate":
			startIdx := len(dest)
			dest = append(dest, 0, 0)
			exprs = append(exprs,
				pgkit.LiteralSQL(fmt.Sprintf("count(*) filter (where name = 'checkout_start' and created_at >= now() - ($%d::int * interval '1 hour'))::float8", winIdx)),
				pgkit.LiteralSQL(fmt.Sprintf("count(*) filter (where name = 'purchase' and created_at >= now() - ($%d::int * interval '1 hour'))::float8", winIdx)),
			)
			slots[i] = slot{key: mk, rateIdx: startIdx, secondIdx: startIdx + 1}
		case "run_quota_exhausted_count":
			idx := len(dest)
			dest = append(dest, 0)
			exprs = append(exprs,
				pgkit.LiteralSQL(fmt.Sprintf("count(*) filter (where name = 'run_quota_exhausted' and created_at >= now() - ($%d::int * interval '1 hour'))::float8", winIdx)),
			)
			slots[i] = slot{key: mk, rateIdx: idx, secondIdx: -1}
		default:
			args = append(args, mk.metricKey)
			nameIdx := len(args)
			idx := len(dest)
			dest = append(dest, 0)
			exprs = append(exprs,
				pgkit.LiteralSQL(fmt.Sprintf("count(*) filter (where name = $%d and created_at >= now() - ($%d::int * interval '1 hour'))::float8", nameIdx, winIdx)),
			)
			slots[i] = slot{key: mk, rateIdx: idx, secondIdx: -1}
		}
	}
	sqlText := pgkit.JoinFragments([]pgkit.SafeFragment{
		pgkit.LiteralSQL("select "),
		pgkit.JoinFragments(exprs, ", "),
		pgkit.LiteralSQL(" from public.product_engagement_events where created_at >= now() - ($1::int * interval '1 hour')"),
	}, "").SQL()
	ptrs := make([]any, len(dest))
	for i := range dest {
		ptrs[i] = &dest[i]
	}
	if err := h.db.Pool().QueryRow(ctx, sqlText, args...).Scan(ptrs...); err != nil {
		for _, mk := range keys {
			if mk.metricKey == "checkout_to_purchase_rate" {
				out[mk] = 1
			}
		}
		return
	}
	for _, s := range slots {
		if s.secondIdx >= 0 {
			starts, purchases := dest[s.rateIdx], dest[s.secondIdx]
			if starts == 0 {
				out[s.key] = 1
			} else {
				out[s.key] = purchases / starts
			}
			continue
		}
		out[s.key] = dest[s.rateIdx]
	}
}

func (h *Handler) queryCoalescedTelemetryAlerts(
	ctx context.Context,
	keys []alertMetricKey,
	maxWindow int,
	out map[alertMetricKey]float64,
) {
	exprs := make([]pgkit.SafeFragment, 0, len(keys))
	args := make([]any, 1, 1+len(keys))
	args[0] = maxWindow
	dest := make([]float64, len(keys))
	ptrs := make([]any, len(keys))
	for i, mk := range keys {
		args = append(args, mk.windowHours)
		winIdx := len(args)
		ptrs[i] = &dest[i]
		if mk.metricKey == "ingest_failure_count" {
			exprs = append(exprs, pgkit.LiteralSQL(fmt.Sprintf(
				"count(*) filter (where outcome = 'failure' and created_at >= now() - ($%d::int * interval '1 hour'))::float8", winIdx,
			)))
		} else {
			exprs = append(exprs, pgkit.LiteralSQL(fmt.Sprintf(
				"count(*) filter (where outcome = 'denied' and category in ('entitlement', 'quota') and created_at >= now() - ($%d::int * interval '1 hour'))::float8", winIdx,
			)))
		}
	}
	sqlText := pgkit.JoinFragments([]pgkit.SafeFragment{
		pgkit.LiteralSQL("select "),
		pgkit.JoinFragments(exprs, ", "),
		pgkit.LiteralSQL(" from public.analytics_telemetry_logs where created_at >= now() - ($1::int * interval '1 hour')"),
	}, "").SQL()
	if err := h.db.Pool().QueryRow(ctx, sqlText, args...).Scan(ptrs...); err != nil {
		return
	}
	for i, mk := range keys {
		out[mk] = dest[i]
	}
}

// RecordDomainTelemetryLog queues a scrubbed structured event.
func (h *Handler) RecordDomainTelemetryLog(_ context.Context, category, eventName, outcome, planID, featureKey, meterKey string, metadata json.RawMessage) {
	h.recordTelemetryLog(category, eventName, outcome, planID, featureKey, meterKey, metadata)
}

func (h *Handler) StartTelemetryLogs() {
	if h != nil && h.telemetryLogs != nil {
		h.telemetryLogs.start()
	}
}

func (h *Handler) CloseTelemetryLogs(timeout time.Duration) {
	if h != nil && h.telemetryLogs != nil {
		h.telemetryLogs.close(timeout)
	}
}

func (h *Handler) recordTelemetryLog(category, eventName, outcome, planID, featureKey, meterKey string, metadata json.RawMessage) {
	if h == nil || h.telemetryLogs == nil {
		return
	}
	if len(metadata) == 0 {
		metadata = json.RawMessage(`{}`)
	}
	h.telemetryLogs.enqueue(telemetryLogRow{
		Category:   telemetry.ScrubAttribute(category),
		EventName:  telemetry.ScrubAttribute(eventName),
		Outcome:    telemetry.ScrubAttribute(outcome),
		PlanID:     telemetry.ScrubAttribute(planID),
		FeatureKey: telemetry.ScrubAttribute(featureKey),
		MeterKey:   telemetry.ScrubAttribute(meterKey),
		Metadata:   metadata,
	})
}

func (h *Handler) insertTelemetryLogs(ctx context.Context, rows []telemetryLogRow) error {
	if h.db == nil || h.db.Pool() == nil {
		return nil
	}
	n := len(rows)
	category := make([]string, 0, n)
	eventName := make([]string, 0, n)
	outcome := make([]string, 0, n)
	planID := make([]string, 0, n)
	featureKey := make([]string, 0, n)
	meterKey := make([]string, 0, n)
	metadata := make([]string, 0, n)
	for _, row := range rows {
		category = append(category, row.Category)
		eventName = append(eventName, row.EventName)
		outcome = append(outcome, row.Outcome)
		planID = append(planID, row.PlanID)
		featureKey = append(featureKey, row.FeatureKey)
		meterKey = append(meterKey, row.MeterKey)
		metadata = append(metadata, string(row.Metadata))
	}
	_, err := h.db.Pool().Exec(ctx, `
insert into public.analytics_telemetry_logs (
  category, event_name, outcome, plan_id, feature_key, meter_key, metadata
)
select category, event_name, outcome, plan_id, feature_key, meter_key, metadata::jsonb
from unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[])
  with ordinality as t(category, event_name, outcome, plan_id, feature_key, meter_key, metadata, n)
order by n`, category, eventName, outcome, planID, featureKey, meterKey, metadata)
	return err
}

func (h *Handler) pruneTelemetryLogs(ctx context.Context) error {
	if h.db == nil || h.db.Pool() == nil {
		return nil
	}
	for batches := 0; batches < maxTelemetryLogPruneBatches; batches++ {
		tag, err := h.db.Pool().Exec(ctx, `
delete from public.analytics_telemetry_logs
where id in (
  select id from public.analytics_telemetry_logs
  where created_at < now() - ($1::int * interval '1 day')
  limit $2
)`, telemetryLogRetentionDays, telemetryLogPruneBatch)
		if err != nil {
			if batches > 0 && ctx.Err() != nil {
				return nil
			}
			return err
		}
		if tag.RowsAffected() < telemetryLogPruneBatch || ctx.Err() != nil {
			return nil
		}
	}
	return nil
}
