package config

import (
	"strings"
)

// Cache holds optional Microsoft Garnet / Redis acceleration settings.
// Leaving RedisURL empty keeps single-node Postgres and in-memory fallbacks.
type Cache struct {
	// RedisURL is REDIS_URL (redis:// or rediss://).
	RedisURL string
	// SessionPoolMaxOpen caps the Postgres session store pool (SESSION_POOL_MAX_OPEN).
	// When RedisURL is set, defaults to 4 instead of 20.
	SessionPoolMaxOpen int
}

func loadCache(get Lookup) Cache {
	redisURL := strings.TrimSpace(get("REDIS_URL"))
	defaultPool := 20
	if redisURL != "" {
		defaultPool = 4
	}
	return Cache{
		RedisURL:           redisURL,
		SessionPoolMaxOpen: IntIn(get, "SESSION_POOL_MAX_OPEN", defaultPool, 1, 64),
	}
}

// OTel holds optional OTLP HTTP export endpoints for metrics and logs
// (e.g. VictoriaMetrics /opentelemetry/v1/metrics and VictoriaLogs /insert/opentelemetry/v1/logs).
type OTel struct {
	ServiceName     string
	LogsEndpoint    string
	MetricsEndpoint string
	Environment     string
}

func loadOTel(get Lookup, env Environment) OTel {
	serviceName := strings.TrimSpace(get("OTEL_SERVICE_NAME"))
	if serviceName == "" {
		serviceName = "linearbits-app"
	}
	environment := firstSet(get, "OTEL_DEPLOYMENT_ENVIRONMENT", "SENTRY_ENVIRONMENT", "RAILWAY_ENVIRONMENT_NAME", "APP_ENV")
	if environment == "" && env.Production {
		environment = "production"
	}
	return OTel{
		ServiceName:     serviceName,
		LogsEndpoint:    firstSet(get, "OTEL_EXPORTER_OTLP_LOGS_ENDPOINT", "OTLP_LOGS_ENDPOINT"),
		MetricsEndpoint: firstSet(get, "OTEL_EXPORTER_OTLP_METRICS_ENDPOINT", "OTLP_METRICS_ENDPOINT"),
		Environment:     environment,
	}
}

// SentryBudgetUnlimited reports whether self-hosted GlitchTip unlimited error
// budgeting is enabled via SENTRY_BUDGET_UNLIMITED.
func SentryBudgetUnlimited(get Lookup) bool {
	return boolValue(get, "SENTRY_BUDGET_UNLIMITED")
}

func boolValue(get Lookup, name string) bool {
	switch strings.ToLower(strings.TrimSpace(get(name))) {
	case "1", "true", "yes", "on":
		return true
	default:
		return false
	}
}
