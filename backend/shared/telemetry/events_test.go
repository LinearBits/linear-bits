package telemetry

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"strings"
	"testing"
	"unicode/utf8"
)

func captureEvent(t *testing.T, emit func()) map[string]any {
	t.Helper()
	var output bytes.Buffer
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewJSONHandler(&output, nil)))
	defer slog.SetDefault(previous)

	emit()
	var record map[string]any
	if err := json.NewDecoder(&output).Decode(&record); err != nil {
		t.Fatalf("decode event log: %v; output=%q", err, output.String())
	}
	return record
}

func TestEventLogsStructuredPayload(t *testing.T) {
	record := captureEvent(t, func() {
		Event(context.Background(), "lesson_started", "lessonId", "lesson-7", "attempt", 3)
	})

	if record["level"] != "INFO" || record["msg"] != "product event" {
		t.Fatalf("log envelope = level %v message %v", record["level"], record["msg"])
	}
	if record["event"] != "lesson_started" || record["lessonId"] != "lesson-7" || record["attempt"] != float64(3) {
		t.Fatalf("event payload = %+v", record)
	}
}

func TestFailureLogsOutcomeAndOptionalError(t *testing.T) {
	t.Run("with error", func(t *testing.T) {
		record := captureEvent(t, func() {
			Failure(context.Background(), "lesson_failed", errors.New("database unavailable"), "retryable", true)
		})

		if record["level"] != "WARN" || record["event"] != "lesson_failed" || record["outcome"] != "failure" {
			t.Fatalf("failure envelope = %+v", record)
		}
		if record["error"] != "database unavailable" || record["retryable"] != true {
			t.Fatalf("failure payload = %+v", record)
		}
	})

	t.Run("without error", func(t *testing.T) {
		record := captureEvent(t, func() {
			Failure(context.Background(), "lesson_failed", nil, "retryable", false)
		})
		if _, present := record["error"]; present {
			t.Fatalf("nil error was logged: %+v", record)
		}
		if record["outcome"] != "failure" || record["retryable"] != false {
			t.Fatalf("failure payload = %+v", record)
		}
	})
}

func TestDomainTelemetryScrubsSensitiveValues(t *testing.T) {
	if got := ScrubAttribute("user@example.com signed in at https://linearbits.com/reset?token=secret"); got != "[email] signed in at https://linearbits.com/reset" {
		t.Fatalf("ScrubAttribute() = %q", got)
	}
	if got := ScrubAttribute("issue #42 at https://linearbits.com/ok?secret=1"); got != "issue #42 at https://linearbits.com/ok" {
		t.Fatalf("ScrubAttribute(# before URL) = %q", got)
	}
	if got := ScrubAttribute(`Get "https://api.example.com/cb?code=SECRET": redirected from http://example.com/start`); strings.Contains(got, "SECRET") {
		t.Fatalf("ScrubAttribute(https before http) = %q", got)
	}
	longUTF8 := strings.Repeat("é", 150)
	if truncated := ScrubAttribute(longUTF8); !utf8.ValidString(truncated) {
		t.Fatalf("ScrubAttribute produced invalid UTF-8: %q", truncated)
	}
	if got := ScrubAttribute("Bearer abc12345 sk_live_secret123 phc_proj123"); got != "[redacted] [redacted] [redacted]" {
		t.Fatalf("ScrubAttribute(tokens) = %q", got)
	}

	billingRec := captureEvent(t, func() {
		BillingEvent(context.Background(), "checkout_created", "pro", "ok", "interval", "month")
	})
	if billingRec["category"] != "billing" || billingRec["plan_id"] != "pro" || billingRec["outcome"] != "ok" {
		t.Fatalf("billing record = %+v", billingRec)
	}

	entRec := captureEvent(t, func() {
		EntitlementEvent(context.Background(), "quota_checked", "code_execution", "sandbox_runs", "denied")
	})
	if entRec["category"] != "entitlement" || entRec["feature_key"] != "code_execution" || entRec["meter_key"] != "sandbox_runs" {
		t.Fatalf("entitlement record = %+v", entRec)
	}

	anaRec := captureEvent(t, func() {
		AnalyticsEvent(context.Background(), "batch_ingested", "first_party_engagement", "ok", "count", 5)
	})
	if anaRec["category"] != "analytics" || anaRec["sink"] != "first_party_engagement" || anaRec["count"] != float64(5) {
		t.Fatalf("analytics record = %+v", anaRec)
	}
}

func TestTelemetryDBSinkRespectsToggleAndStripsPII(t *testing.T) {
	type captured struct {
		category, event, outcome, plan, feature, meter string
		meta                                           map[string]any
	}
	var got []captured
	SetDBSink(func(_ context.Context, category, eventName, outcome, planID, featureKey, meterKey string, raw json.RawMessage) {
		var meta map[string]any
		_ = json.Unmarshal(raw, &meta)
		got = append(got, captured{
			category: category,
			event:    eventName,
			outcome:  outcome,
			plan:     planID,
			feature:  featureKey,
			meter:    meterKey,
			meta:     meta,
		})
	})
	enabled := true
	SetStructuredLoggingCheck(func(context.Context) bool { return enabled })
	t.Cleanup(func() {
		SetDBSink(nil)
		SetStructuredLoggingCheck(nil)
	})

	_ = captureEvent(t, func() {
		BillingEvent(context.Background(), "webhook_checkout_completed", "pro", "ok",
			"email", "secret@example.com",
			"profile_id", "11111111-1111-4111-8111-111111111111",
			"interval", "month",
			"detail", "paid by owner@example.com")
	})
	_ = captureEvent(t, func() {
		EntitlementEvent(context.Background(), "quota_exhausted", "code_execution", "sandbox_runs", "denied", "limit", 5)
	})
	_ = captureEvent(t, func() {
		AnalyticsEvent(context.Background(), "engagement_ingest", "first_party_engagement", "ok")
	})
	enabled = false
	_ = captureEvent(t, func() {
		BillingEvent(context.Background(), "skipped_when_disabled", "free", "ok")
	})

	if len(got) != 2 {
		t.Fatalf("got %d sink calls, want 2: %+v", len(got), got)
	}
	if got[0].category != "billing" || got[0].meta["interval"] != "month" {
		t.Fatalf("billing sink = %+v", got[0])
	}
	if _, leaked := got[0].meta["email"]; leaked {
		t.Fatalf("email PII leaked into sink meta: %+v", got[0].meta)
	}
	if _, leaked := got[0].meta["profile_id"]; leaked {
		t.Fatalf("profile_id PII leaked into sink meta: %+v", got[0].meta)
	}
	if got[0].meta["detail"] != "paid by [email]" {
		t.Fatalf("detail string not scrubbed: %+v", got[0].meta["detail"])
	}
	if got[1].category != "quota" || got[1].outcome != "denied" || got[1].meter != "sandbox_runs" {
		t.Fatalf("entitlement quota sink = %+v", got[1])
	}
}
