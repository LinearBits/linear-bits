package admin

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/shared/telemetry"
	"github.com/jackc/pgx/v5/pgconn"
)

const (
	analyticsConfigCacheTTL = 30 * time.Second
	// analyticsConfigFailureTTL holds the fallback after a failed read so a
	// struggling database is not queried again by every telemetry event and
	// every public config request.
	analyticsConfigFailureTTL = 5 * time.Second
	maxAnalyticsAlertRules    = 200
	telemetryLogRetentionDays = 90
	telemetryPruneInterval    = time.Hour
	telemetryLogPruneBatch    = 1000
	referenceGTMContainer     = "GTM-TLLQ6NR3"
	referenceGA4Property      = "G-64QKHT19SV"
)

var (
	integrationCacheMu      sync.RWMutex
	integrationCacheRows    map[string]analyticsIntegrationConfig
	integrationCacheExpires time.Time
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
	if strings.TrimRight(strings.TrimSpace(os.Getenv("APP_URL")), "/") == "https://linearbits.com" {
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

func invalidateIntegrationCache() {
	integrationCacheMu.Lock()
	integrationCacheRows = nil
	integrationCacheExpires = time.Time{}
	integrationCacheMu.Unlock()
}

func (h *Handler) loadCachedIntegrations(ctx context.Context) map[string]analyticsIntegrationConfig {
	now := time.Now().UTC()
	integrationCacheMu.RLock()
	if integrationCacheRows != nil && now.Before(integrationCacheExpires) {
		snap := make(map[string]analyticsIntegrationConfig, len(integrationCacheRows))
		for k, v := range integrationCacheRows {
			snap[k] = v
		}
		integrationCacheMu.RUnlock()
		return snap
	}
	integrationCacheMu.RUnlock()

	defaults := defaultAnalyticsProviderMap()
	if h == nil || h.db == nil || h.db.Pool() == nil {
		return defaults
	}
	rows, err := h.db.Pool().Query(ctx, `
select provider, display_name, enabled, public_identifier, sample_rate::float8,
       consent_required, debug_mode, notes,
       to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
from public.analytics_integration_configs`)
	if err != nil {
		if ctx.Err() != nil {
			return defaults
		}
		return cacheIntegrationFallback(now, defaults)
	}
	defer rows.Close()
	loaded := defaultAnalyticsProviderMap()
	for rows.Next() {
		var row analyticsIntegrationConfig
		if scanErr := rows.Scan(&row.Provider, &row.DisplayName, &row.Enabled, &row.PublicIdentifier,
			&row.SampleRate, &row.ConsentRequired, &row.DebugMode, &row.Notes, &row.UpdatedAt); scanErr == nil {
			loaded[row.Provider] = analyticsIntegrationForDeployment(row)
		}
	}
	if rows.Err() != nil {
		if ctx.Err() != nil {
			return defaults
		}
		return cacheIntegrationFallback(now, defaults)
	}
	integrationCacheMu.Lock()
	integrationCacheRows = loaded
	integrationCacheExpires = now.Add(analyticsConfigCacheTTL)
	snap := make(map[string]analyticsIntegrationConfig, len(loaded))
	for k, v := range loaded {
		snap[k] = v
	}
	integrationCacheMu.Unlock()
	return snap
}

func cacheIntegrationFallback(now time.Time, defaults map[string]analyticsIntegrationConfig) map[string]analyticsIntegrationConfig {
	integrationCacheMu.Lock()
	defer integrationCacheMu.Unlock()
	if integrationCacheRows == nil {
		integrationCacheRows = defaults
	}
	integrationCacheExpires = now.Add(analyticsConfigFailureTTL)
	snap := make(map[string]analyticsIntegrationConfig, len(integrationCacheRows))
	for k, v := range integrationCacheRows {
		snap[k] = v
	}
	return snap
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

func (h *Handler) measureAlertMetric(ctx context.Context, metricKey string, windowHours int) float64 {
	if h.db == nil || h.db.Pool() == nil {
		return 0
	}
	if windowHours < 1 {
		windowHours = 24
	}
	if windowHours > 720 {
		windowHours = 720
	}
	switch metricKey {
	case "checkout_to_purchase_rate":
		var starts, purchases float64
		err := h.db.Pool().QueryRow(ctx, `
select
  count(*) filter (where name = 'checkout_start')::float8,
  count(*) filter (where name = 'purchase')::float8
from public.product_engagement_events
where created_at >= now() - ($1::int * interval '1 hour')`, windowHours).Scan(&starts, &purchases)
		if err != nil || starts == 0 {
			return 1
		}
		return purchases / starts
	case "run_quota_exhausted_count":
		var count float64
		_ = h.db.Pool().QueryRow(ctx, `
select count(*)::float8
from public.product_engagement_events
where name = 'run_quota_exhausted'
  and created_at >= now() - ($1::int * interval '1 hour')`, windowHours).Scan(&count)
		return count
	case "ingest_failure_count":
		var count float64
		_ = h.db.Pool().QueryRow(ctx, `
select count(*)::float8
from public.analytics_telemetry_logs
where outcome = 'failure'
  and created_at >= now() - ($1::int * interval '1 hour')`, windowHours).Scan(&count)
		return count
	case "entitlement_denied_count":
		var count float64
		_ = h.db.Pool().QueryRow(ctx, `
select count(*)::float8
from public.analytics_telemetry_logs
where outcome = 'denied'
  and category in ('entitlement', 'quota')
  and created_at >= now() - ($1::int * interval '1 hour')`, windowHours).Scan(&count)
		return count
	default:
		var count float64
		_ = h.db.Pool().QueryRow(ctx, `
select count(*)::float8
from public.product_engagement_events
where name = $1
  and created_at >= now() - ($2::int * interval '1 hour')`, metricKey, windowHours).Scan(&count)
		return count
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
	var category, eventName, outcome, planID, featureKey, meterKey, metadata []string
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
	for batches := 0; ; batches++ {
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
}
