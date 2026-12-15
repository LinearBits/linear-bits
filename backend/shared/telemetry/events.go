package telemetry

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"regexp"
	"strings"
	"sync"
)

// DBSinkFunc persists a zero-PII structured telemetry event row.
type DBSinkFunc func(ctx context.Context, category, eventName, outcome, planID, featureKey, meterKey string, metadata json.RawMessage)

var (
	emailPattern = regexp.MustCompile(`[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}`)
	tokenPattern = regexp.MustCompile(`(?i)(bearer\s+[A-Za-z0-9._\-]+|sk_(?:live|test)_[A-Za-z0-9]+|whsec_[A-Za-z0-9]+|phc_[A-Za-z0-9]+)`)

	sinkMu                   sync.RWMutex
	dbSink                   DBSinkFunc
	structuredLoggingEnabled func(context.Context) bool

	piiAttrKeys = map[string]bool{
		"email":              true,
		"user_id":            true,
		"profile_id":         true,
		"customer_id":        true,
		"stripe_customer_id": true,
		"token":              true,
		"cookie":             true,
		"secret":             true,
		"password":           true,
		"authorization":      true,
		"ip":                 true,
		"ip_address":         true,
	}
)

// SetDBSink registers a best-effort persistence callback for domain telemetry
// events (`billing`, `entitlement`, `quota`, `analytics`). Pass nil to clear.
func SetDBSink(fn DBSinkFunc) {
	sinkMu.Lock()
	defer sinkMu.Unlock()
	dbSink = fn
}

// SetStructuredLoggingCheck registers a predicate indicating whether
// structured backend DB logging is currently enabled by Admin config.
func SetStructuredLoggingCheck(fn func(context.Context) bool) {
	sinkMu.Lock()
	defer sinkMu.Unlock()
	structuredLoggingEnabled = fn
}

func normalizeOutcome(outcome string) string {
	switch strings.ToLower(strings.TrimSpace(outcome)) {
	case "denied":
		return "denied"
	case "failure", "failed", "error":
		return "failure"
	default:
		return "ok"
	}
}

func scrubAttributesJSON(attributes ...any) json.RawMessage {
	if len(attributes) == 0 {
		return json.RawMessage(`{}`)
	}
	meta := make(map[string]any, len(attributes)/2)
	for i := 0; i+1 < len(attributes); i += 2 {
		key := strings.TrimSpace(fmt.Sprint(attributes[i]))
		if key == "" || piiAttrKeys[strings.ToLower(key)] {
			continue
		}
		key = ScrubAttribute(key)
		if key == "" {
			continue
		}
		val := attributes[i+1]
		switch v := val.(type) {
		case string:
			meta[key] = ScrubAttribute(v)
		case error:
			if v != nil {
				meta[key] = ScrubAttribute(v.Error())
			}
		case bool, int, int64, uint, uint64, float64:
			meta[key] = v
		default:
			if v != nil {
				meta[key] = ScrubAttribute(fmt.Sprint(v))
			}
		}
	}
	if len(meta) == 0 {
		return json.RawMessage(`{}`)
	}
	raw, err := json.Marshal(meta)
	if err != nil || len(raw) > 4000 {
		return json.RawMessage(`{}`)
	}
	return raw
}

func emitDBSink(ctx context.Context, category, eventName, outcome, planID, featureKey, meterKey string, attributes ...any) {
	sinkMu.RLock()
	fn := dbSink
	check := structuredLoggingEnabled
	sinkMu.RUnlock()
	if fn == nil {
		return
	}
	if ctx == nil {
		ctx = context.Background()
	}
	if check != nil && !check(ctx) {
		return
	}
	name := ScrubAttribute(eventName)
	if len(name) > 80 {
		name = name[:80]
	}
	if name == "" {
		return
	}
	fn(ctx, category, name, normalizeOutcome(outcome), ScrubAttribute(planID), ScrubAttribute(featureKey), ScrubAttribute(meterKey), scrubAttributesJSON(attributes...))
}

// ScrubAttribute redacts emails, Stripe/PostHog secrets, and URL query strings
// from telemetry attribute strings before they reach logs.
func ScrubAttribute(value string) string {
	trimmed := strings.TrimSpace(value)
	if trimmed == "" {
		return ""
	}
	urlStart := strings.Index(trimmed, "http://")
	if i := strings.Index(trimmed, "https://"); i >= 0 && (urlStart < 0 || i < urlStart) {
		urlStart = i
	}
	if urlStart >= 0 {
		if idx := strings.IndexAny(trimmed[urlStart:], "?#"); idx >= 0 {
			trimmed = trimmed[:urlStart+idx]
		}
	}
	trimmed = emailPattern.ReplaceAllString(trimmed, "[email]")
	trimmed = tokenPattern.ReplaceAllString(trimmed, "[redacted]")
	return truncateUTF8(trimmed, 200)
}

func truncateUTF8(s string, maxBytes int) string {
	if len(s) <= maxBytes {
		return s
	}
	cut := maxBytes
	for cut > 0 && (s[cut]&0xC0) == 0x80 {
		cut--
	}
	return s[:cut]
}

func Event(ctx context.Context, name string, attributes ...any) {
	args := make([]any, 0, len(attributes)+2)
	args = append(args, "event", name)
	args = append(args, attributes...)
	slog.InfoContext(ctx, "product event", args...)
}

func Failure(ctx context.Context, name string, err error, attributes ...any) {
	args := make([]any, 0, len(attributes)+4)
	args = append(args, "event", name, "outcome", "failure")
	if err != nil {
		args = append(args, "error", err)
	}
	args = append(args, attributes...)
	slog.WarnContext(ctx, "product event", args...)
}

// BillingEvent logs a structured, PII-free billing lifecycle event.
func BillingEvent(ctx context.Context, name, planID, outcome string, attributes ...any) {
	args := make([]any, 0, len(attributes)+8)
	args = append(args,
		"event", ScrubAttribute(name),
		"category", "billing",
		"plan_id", ScrubAttribute(planID),
		"outcome", ScrubAttribute(outcome),
	)
	args = append(args, attributes...)
	slog.InfoContext(ctx, "billing telemetry", args...)
	emitDBSink(ctx, "billing", name, outcome, planID, "", "", attributes...)
}

// EntitlementEvent logs an entitlement flag or meter allowance decision.
func EntitlementEvent(ctx context.Context, name, featureKey, meterKey, outcome string, attributes ...any) {
	args := make([]any, 0, len(attributes)+10)
	args = append(args,
		"event", ScrubAttribute(name),
		"category", "entitlement",
		"feature_key", ScrubAttribute(featureKey),
		"meter_key", ScrubAttribute(meterKey),
		"outcome", ScrubAttribute(outcome),
	)
	args = append(args, attributes...)
	slog.InfoContext(ctx, "entitlement telemetry", args...)
	category := "entitlement"
	if strings.HasPrefix(name, "quota_") || (meterKey != "" && normalizeOutcome(outcome) == "denied") {
		category = "quota"
	}
	emitDBSink(ctx, category, name, outcome, "", featureKey, meterKey, attributes...)
}

// AnalyticsEvent logs an ingestion or integration pipeline event without PII.
func AnalyticsEvent(ctx context.Context, name, sink, outcome string, attributes ...any) {
	args := make([]any, 0, len(attributes)+8)
	args = append(args,
		"event", ScrubAttribute(name),
		"category", "analytics",
		"sink", ScrubAttribute(sink),
		"outcome", ScrubAttribute(outcome),
	)
	args = append(args, attributes...)
	slog.InfoContext(ctx, "analytics telemetry", args...)
	if normalizeOutcome(outcome) != "ok" {
		meta := make([]any, 0, len(attributes)+2)
		meta = append(meta, "sink", sink)
		meta = append(meta, attributes...)
		emitDBSink(ctx, "analytics", name, outcome, "", "", sink, meta...)
	}
}
