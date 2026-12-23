package observability

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"strings"
	"sync"
	"testing"
	"time"

	sentry "github.com/getsentry/sentry-go"
)

func resetObservability(t *testing.T) {
	t.Helper()
	sentryRT.initOnce = sync.Once{}
	runtimeEnabled := &sentryRT.enabled
	runtimeEnabled.Store(false)
	setTestCaptureSink(nil)
	sentryWarnThrottle = &warnThrottle{}
	sentryWarnBudget = newEventBudget("warning", defaultWarnBudgetPerDay)
	sentryErrorBudget = newEventBudget("error", defaultErrorBudgetPerDay)
	t.Cleanup(func() {
		sentryRT.initOnce = sync.Once{}
		runtimeEnabled.Store(false)
		setTestCaptureSink(nil)
	})
}

func enableWithSink(t *testing.T) *[]testCapture {
	t.Helper()
	resetObservability(t)
	sentryRT.enabled.Store(true)
	var calls []testCapture
	setTestCaptureSink(func(c testCapture) {
		calls = append(calls, c)
	})
	return &calls
}

func TestSentryHandlerDisabledWritesNextOnly(t *testing.T) {
	resetObservability(t)
	var buf bytes.Buffer
	h := NewSentryHandler(slog.NewJSONHandler(&buf, nil))
	logger := slog.New(h)

	logger.Error("http handler error", "error", errors.New("boom"), "status", 500)
	logger.Warn("product event", "event", "billing.fail")
	logger.Info("request", "status", 200)

	if buf.Len() == 0 {
		t.Fatal("expected JSON logs on next handler")
	}
	if loadTestCaptureSink() != nil {
		t.Fatal("sink should stay nil when disabled")
	}
	// Capture* must not panic with reporting off.
	CaptureMessage("x", sentry.LevelError, nil, nil)
	CaptureError(errors.New("y"), nil)
}

func TestSentryHandlerErrAliasPreservesCauseAndSkipsCancellation(t *testing.T) {
	calls := enableWithSink(t)
	logger := slog.New(NewSentryHandler(slog.NewJSONHandler(io.Discard, nil)))
	logger.Warn("jobs: posted pay lookup", "err", context.Canceled)
	if len(*calls) != 0 {
		t.Fatal("client cancellation reached monitoring")
	}
	logger.Warn("jobs: posted pay lookup", "err", errors.New("database unavailable"))
	if len(*calls) != 1 || (*calls)[0].Extra["error"] != "database unavailable" {
		t.Fatalf("lost warning cause: %+v", *calls)
	}
}

func TestSentryHandlerErrorWithErrorAttrCapturesException(t *testing.T) {
	calls := enableWithSink(t)
	h := NewSentryHandler(slog.NewJSONHandler(io.Discard, nil))
	logger := slog.New(h)

	err := errors.New("db down")
	logger.Error("http handler error", "error", err, "status", 500, "email", "a@b.com")

	if len(*calls) != 1 {
		t.Fatalf("captures = %d, want 1: %+v", len(*calls), *calls)
	}
	c := (*calls)[0]
	if c.Kind != "exception" {
		t.Fatalf("kind = %q, want exception", c.Kind)
	}
	if !errors.Is(c.Err, err) && c.Err.Error() != err.Error() {
		t.Fatalf("err = %v, want %v", c.Err, err)
	}
	if c.Tags["source"] != "slog" {
		t.Fatalf("source = %q, want slog", c.Tags["source"])
	}
	if c.Tags["status"] != "500" {
		t.Fatalf("status tag = %q, want 500", c.Tags["status"])
	}
	if _, ok := c.Tags["email"]; ok {
		t.Fatal("email must be scrubbed from tags")
	}
	if _, ok := c.Extra["email"]; ok {
		t.Fatal("email must be scrubbed from extra")
	}
}

func TestSentryHandlerIgnoresCanceledErrors(t *testing.T) {
	calls := enableWithSink(t)
	logger := slog.New(NewSentryHandler(slog.NewJSONHandler(io.Discard, nil)))
	logger.Error("http handler error", "error", fmt.Errorf("query: %w", context.Canceled))
	logger.Warn("admin: cost usage query failed", "error", context.Canceled)
	if len(*calls) != 0 {
		t.Fatalf("canceled error captures = %+v", *calls)
	}
	logger.Warn("admin: cost usage query failed", "error", context.DeadlineExceeded)
	if len(*calls) != 1 {
		t.Fatalf("deadline warning captures = %+v, want one", *calls)
	}
	logger.Error("http handler error", "error", context.DeadlineExceeded)
	if len(*calls) != 2 {
		t.Fatalf("deadline error captures = %+v, want two", *calls)
	}
}

func TestSentryHandlerErrorWithoutErrorAttrCapturesMessage(t *testing.T) {
	calls := enableWithSink(t)
	h := NewSentryHandler(slog.NewJSONHandler(io.Discard, nil))
	slog.New(h).Error("billing: credit-pack fulfillment refused on pad after Jobs cutover", "profile", "p1")

	if len(*calls) != 1 {
		t.Fatalf("captures = %d, want 1", len(*calls))
	}
	c := (*calls)[0]
	if c.Kind != "message" || c.Level != sentry.LevelError {
		t.Fatalf("got kind=%q level=%q, want message/error", c.Kind, c.Level)
	}
	if c.Message != "billing: credit-pack fulfillment refused on pad after Jobs cutover" {
		t.Fatalf("message = %q", c.Message)
	}
}

func TestSentryHandlerWarnCapturesWarning(t *testing.T) {
	calls := enableWithSink(t)
	h := NewSentryHandler(slog.NewJSONHandler(io.Discard, nil))
	slog.New(h).Warn("product event", "event", "mail.send.failed", "outcome", "failure")

	if len(*calls) != 1 {
		t.Fatalf("captures = %d, want 1", len(*calls))
	}
	c := (*calls)[0]
	if c.Kind != "message" || c.Level != sentry.LevelWarning {
		t.Fatalf("got kind=%q level=%q, want message/warning", c.Kind, c.Level)
	}
	if c.Tags["event"] != "mail.send.failed" {
		t.Fatalf("event tag = %q", c.Tags["event"])
	}
}

func TestSentryHandlerWarnCarriesErrorText(t *testing.T) {
	calls := enableWithSink(t)
	h := NewSentryHandler(slog.NewJSONHandler(io.Discard, nil))
	slog.New(h).Warn("learndrip: year-offer pass failed", "error", errors.New(`column "x" does not exist`))

	if len(*calls) != 1 {
		t.Fatalf("captures = %d, want 1", len(*calls))
	}
	if got := (*calls)[0].Extra["error"]; got != `column "x" does not exist` {
		t.Fatalf("extra error = %q, want the cause", got)
	}
}

func TestSentryHandlerWarnErrorTextRedactsEmail(t *testing.T) {
	calls := enableWithSink(t)
	h := NewSentryHandler(slog.NewJSONHandler(io.Discard, nil))
	slog.New(h).Warn("mail: send failed", "error", errors.New("resend: 422 for jane.doe@example.com"))

	if len(*calls) != 1 {
		t.Fatalf("captures = %d, want 1", len(*calls))
	}
	if got := (*calls)[0].Extra["error"]; got != "resend: 422 for [email]" {
		t.Fatalf("extra error = %q, want the address scrubbed", got)
	}
}

func TestSentryHandlerInfoRequiresOptIn(t *testing.T) {
	calls := enableWithSink(t)
	h := NewSentryHandler(slog.NewJSONHandler(io.Discard, nil))
	logger := slog.New(h)

	logger.Info("request", "method", "GET", "status", 200)
	if len(*calls) != 0 {
		t.Fatalf("plain info should not capture, got %+v", *calls)
	}

	logger.Info("deploy marker", SentryOptIn(), "release", "abc")
	if len(*calls) != 1 {
		t.Fatalf("opt-in info captures = %d, want 1", len(*calls))
	}
	c := (*calls)[0]
	if c.Kind != "message" || c.Level != sentry.LevelInfo {
		t.Fatalf("got kind=%q level=%q, want message/info", c.Kind, c.Level)
	}
	if _, ok := c.Tags[SentryOptInKey]; ok {
		t.Fatal("sentry opt-in attr must not become a tag")
	}
	if c.Tags["release"] != "abc" {
		t.Fatalf("release tag = %q", c.Tags["release"])
	}
}

func TestSentryHandlerErrorStringAttrDoesNotPanic(t *testing.T) {
	calls := enableWithSink(t)
	h := NewSentryHandler(slog.NewJSONHandler(io.Discard, nil))
	slog.New(h).Error("voiceclone: background panic detail", "error", "not a typed error")

	if len(*calls) != 1 {
		t.Fatalf("captures = %d, want 1", len(*calls))
	}
	c := (*calls)[0]
	if c.Kind != "message" {
		t.Fatalf("kind = %q, want message", c.Kind)
	}
	if c.Extra["error"] != "not a typed error" {
		t.Fatalf("extra error = %q", c.Extra["error"])
	}
}

func TestSentryHandlerSkipsPanicAlreadyReported(t *testing.T) {
	calls := enableWithSink(t)
	h := NewSentryHandler(slog.NewJSONHandler(io.Discard, nil))
	logger := slog.New(h)

	logger.Error("panic recovered", "error", "boom")
	logger.Error("worker panic recovered", "worker", "embeddings")
	logger.Error("voiceclone: background panic", "panic", "nil deref")

	if len(*calls) != 0 {
		t.Fatalf("panic logs must not fan out, got %+v", *calls)
	}
}

func TestSentryHandlerScrubsSensitiveKeys(t *testing.T) {
	calls := enableWithSink(t)
	h := NewSentryHandler(slog.NewJSONHandler(io.Discard, nil))
	slog.New(h).Warn("auth: send password reset failed",
		"email", "user@example.com",
		"token", "super-secret-token-value",
		"stack", "goroutine 1 [running]:\nmain.main()",
		"to", "ops@example.com",
		"profile", "p_123",
	)

	if len(*calls) != 1 {
		t.Fatalf("captures = %d, want 1", len(*calls))
	}
	c := (*calls)[0]
	for _, key := range []string{"email", "token", "stack", "to"} {
		if _, ok := c.Tags[key]; ok {
			t.Fatalf("%s present in tags", key)
		}
		if _, ok := c.Extra[key]; ok {
			t.Fatalf("%s present in extra", key)
		}
	}
	if c.Tags["profile"] != "p_123" {
		t.Fatalf("profile tag = %q", c.Tags["profile"])
	}
}

func TestSentryHandlerScrubsSensitiveKeysFromStructuredStdout(t *testing.T) {
	resetObservability(t)
	var output bytes.Buffer
	logger := slog.New(NewSentryHandler(slog.NewJSONHandler(&output, nil))).With(
		"auth.email", "with@example.com",
		"component", "auth",
	)
	logger.Warn("request refused",
		"email", "record@example.com",
		"token", "raw-token-value",
		slog.Group("reset", "password", "raw-password", "outcome", "denied"),
		"profile_id", "p_123",
	)
	logged := output.String()
	for _, secret := range []string{"with@example.com", "record@example.com", "raw-token-value", "raw-password"} {
		if strings.Contains(logged, secret) {
			t.Fatalf("stdout leaked %q: %s", secret, logged)
		}
	}
	for _, kept := range []string{"component", "profile_id", "outcome"} {
		if !strings.Contains(logged, kept) {
			t.Fatalf("stdout dropped safe field %q: %s", kept, logged)
		}
	}
}

func TestSentryHandlerPreservesWithAttrs(t *testing.T) {
	calls := enableWithSink(t)
	base := NewSentryHandler(slog.NewJSONHandler(io.Discard, nil))
	logger := slog.New(base).With("component", "billing")
	logger.Error("stripe sync failed", "error", errors.New("timeout"))

	if len(*calls) != 1 {
		t.Fatalf("captures = %d, want 1", len(*calls))
	}
	if (*calls)[0].Tags["component"] != "billing" {
		t.Fatalf("component tag = %q", (*calls)[0].Tags["component"])
	}
}

func TestShouldScrubAttrNested(t *testing.T) {
	if !shouldScrubAttr("auth.email") {
		t.Fatal("auth.email should scrub")
	}
	if !shouldScrubAttr("Authorization") {
		t.Fatal("Authorization should scrub")
	}
	if shouldScrubAttr("profile_id") {
		t.Fatal("profile_id must not scrub")
	}
}

func TestCaptureMessageNoopWhenDisabled(t *testing.T) {
	resetObservability(t)
	CaptureMessage("hello", sentry.LevelWarning, map[string]string{"a": "b"}, nil)
	CapturePanic("boom", map[string]string{"worker": "x"})
}

func TestHandlerEnabledDelegates(t *testing.T) {
	resetObservability(t)
	next := slog.NewJSONHandler(io.Discard, &slog.HandlerOptions{Level: slog.LevelWarn})
	h := NewSentryHandler(next)
	if h.Enabled(context.Background(), slog.LevelInfo) {
		t.Fatal("info should be disabled when next is warn+")
	}
	if !h.Enabled(context.Background(), slog.LevelError) {
		t.Fatal("error should be enabled")
	}
}

// A recovered panic's stack is the only trace of it when Sentry is off, so it
// must reach structured stdout even though Sentry extras still drop it.
func TestSentryHandlerKeepsStackInStructuredStdout(t *testing.T) {
	calls := enableWithSink(t)
	var output bytes.Buffer
	slog.New(NewSentryHandler(slog.NewJSONHandler(&output, nil))).Warn("worker stalled",
		"stack", "goroutine 7 [running]:\napp.worker()",
	)
	if !strings.Contains(output.String(), "goroutine 7 [running]") {
		t.Fatalf("stdout dropped the stack: %s", output.String())
	}
	if len(*calls) != 1 {
		t.Fatalf("captures = %d, want 1", len(*calls))
	}
	if _, ok := (*calls)[0].Extra["stack"]; ok {
		t.Fatal("stack must stay out of Sentry extras")
	}
}

// Every Warn became a Sentry event, so a burst of a routine, user-caused
// warning spent the quota. One message reaches Sentry once per interval.
func TestSentryHandlerThrottlesRepeatedWarnings(t *testing.T) {
	calls := enableWithSink(t)
	logger := slog.New(NewSentryHandler(slog.NewJSONHandler(io.Discard, nil)))
	for range 5 {
		logger.Warn("auth: Google code exchange failed", "provider", "google")
	}
	logger.Warn("company: notify failed")
	logger.Error("db down", "error", errors.New("boom"))
	logger.Error("db down", "error", errors.New("boom"))
	if len(*calls) != 4 {
		t.Fatalf("captures = %d, want 1 per warning message plus every error", len(*calls))
	}
	if !sentryWarnThrottle.allow("auth: Google code exchange failed", time.Now().Add(warnEventInterval)) {
		t.Fatal("a warning stayed muted past its interval")
	}
}

func TestSentryHandlerWarnScrubsBeforeTruncating(t *testing.T) {
	calls := enableWithSink(t)
	h := NewSentryHandler(slog.NewJSONHandler(io.Discard, nil))
	long := strings.Repeat("x", 490) + " jane.doe@example.com"
	slog.New(h).Warn("mail: send failed", "error", errors.New(long))

	if got := (*calls)[0].Extra["error"]; strings.Contains(got, "jane") {
		t.Fatalf("truncation left part of the address: %q", got[480:])
	}
}

func TestSentryHandlerAttrScrubsBeforeTruncating(t *testing.T) {
	calls := enableWithSink(t)
	h := NewSentryHandler(slog.NewJSONHandler(io.Discard, nil))
	long := strings.Repeat("x", 490) + " jane.doe@example.com"
	slog.New(h).Warn("mail: send failed", "detail", long)

	if got := (*calls)[0].Extra["detail"]; strings.Contains(got, "jane") {
		t.Fatalf("truncation left part of the address: %q", got[480:])
	}
}

func TestScrubEventTextRedactsEveryTextField(t *testing.T) {
	event := &sentry.Event{
		Message:   "notify jane@example.com",
		Exception: []sentry.Exception{{Value: "resend 422 (to: bob@example.org)"}},
		Tags:      map[string]string{"recipient": "amy@example.net"},
		Contexts:  map[string]sentry.Context{"slog": {"error": "for cy@example.io", "n": 3}},
	}
	got := scrubEventText(event, nil)
	for _, text := range []string{got.Message, got.Exception[0].Value, got.Tags["recipient"], got.Contexts["slog"]["error"].(string)} {
		if strings.Contains(text, "@") {
			t.Fatalf("address survived scrub: %q", text)
		}
	}
	if got.Exception[0].Value != "resend 422 (to: [email])" {
		t.Fatalf("exception value = %q", got.Exception[0].Value)
	}
	if got.Contexts["slog"]["n"] != 3 {
		t.Fatal("non-string context values must pass through")
	}
}

// Every telemetry.Failure logs the one message "product event" and names the
// failure in its event attr. Throttled by message alone, one failure (a
// login's) silenced every other failure (an inbound-mail webhook's, a retention
// sweep's) for the next ten minutes.
func TestWarnThrottleKeepsDistinctTelemetryFailuresApart(t *testing.T) {
	calls := enableWithSink(t)
	logger := slog.New(NewSentryHandler(slog.NewJSONHandler(io.Discard, nil)))
	logger.Warn("product event", "event", "auth.login", "outcome", "failure")
	logger.Warn("product event", "event", "webhook.inbound_mail", "outcome", "failure")
	logger.Warn("product event", "event", "auth.login", "outcome", "failure")

	if len(*calls) != 2 {
		t.Fatalf("captures = %d, want one per distinct failure", len(*calls))
	}
	if got := (*calls)[1].Tags["event"]; got != "webhook.inbound_mail" {
		t.Fatalf("second capture event = %q", got)
	}
}

func TestRecordNeedsRedactionFastPathAndKeyLookup(t *testing.T) {
	clean := slog.NewRecord(time.Now(), slog.LevelInfo, "http request", 0)
	clean.AddAttrs(slog.String("method", "GET"), slog.Int("status", 200), slog.Group("http", slog.String("path", "/ok")))
	if recordNeedsRedaction(clean, "") {
		t.Fatal("clean lowercase record should take zero-allocation fast path")
	}

	dirty := slog.NewRecord(time.Now(), slog.LevelInfo, "auth", 0)
	dirty.AddAttrs(slog.String("Email", "a@example.com"))
	if !recordNeedsRedaction(dirty, "") {
		t.Fatal("mixed-case sensitive key must require redaction")
	}

	nested := slog.NewRecord(time.Now(), slog.LevelInfo, "auth", 0)
	nested.AddAttrs(slog.Group("user", slog.String("token", "secret")))
	if !recordNeedsRedaction(nested, "") {
		t.Fatal("nested sensitive key must require redaction")
	}

	if !isLowerASCII("method_name.sub") || isLowerASCII("Method") || isLowerASCII("café") {
		t.Fatal("isLowerASCII returned unexpected classification")
	}
}
