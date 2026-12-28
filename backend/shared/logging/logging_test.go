package logging

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestContextAttrsHandlerInjectsCorrelationFields(t *testing.T) {
	t.Parallel()
	var buf bytes.Buffer
	h := NewContextAttrsHandler(NewRedactingHandler(slog.NewJSONHandler(&buf, nil)))
	logger := slog.New(h)

	ctx := context.Background()
	ctx = WithScope(ctx, ScopeERP)
	ctx = WithRequestID(ctx, "req-123")
	ctx = WithTraceID(ctx, "trace-456")
	ctx = WithAuditScope(ctx, "tenant-a", "company-b", "user-c")
	ctx = WithOperation(ctx, "finance", "post_invoice")
	ctx = WithImpersonator(ctx, "staff-1", "owner")

	logger.InfoContext(ctx, "invoice posted", "invoice_id", "inv-9", "scope", "override-check")

	var row map[string]any
	if err := json.Unmarshal(buf.Bytes(), &row); err != nil {
		t.Fatalf("unmarshal log line: %v (%s)", err, buf.String())
	}
	want := map[string]string{
		"scope":             "override-check", // explicit attr wins
		"request_id":        "req-123",
		"trace_id":          "trace-456",
		"tenant_id":         "tenant-a",
		"company_id":        "company-b",
		"user_id":           "user-c",
		"module":            "finance",
		"operation":         "post_invoice",
		"impersonator_id":   "staff-1",
		"impersonator_role": "owner",
		"invoice_id":        "inv-9",
	}
	for k, w := range want {
		if got, _ := row[k].(string); got != w {
			t.Errorf("%s = %q, want %q", k, got, w)
		}
	}
}

func TestRedactingHandlerScrubsSecretsAndEmails(t *testing.T) {
	t.Parallel()
	var buf bytes.Buffer
	logger := slog.New(NewRedactingHandler(slog.NewJSONHandler(&buf, nil)))

	logger.Warn("login failed for alice@example.com",
		"email", "alice@example.com",
		"api_key", "sk_live_secret123",
		"detail", "Bearer my.jwt.token",
		slog.Group("auth", slog.String("password", "hunter2"), slog.String("method", "password")),
		ErrorAttr(errors.New("db error for bob@corp.io")),
	)

	out := buf.String()
	for _, secret := range []string{"alice@example.com", "sk_live_secret123", "my.jwt.token", "hunter2", "bob@corp.io"} {
		if strings.Contains(out, secret) {
			t.Errorf("log leaked %q: %s", secret, out)
		}
	}
	if !strings.Contains(out, `"method":"password"`) {
		t.Errorf("expected non-secret group attr preserved: %s", out)
	}
	if !strings.Contains(out, `[email]`) || !strings.Contains(out, `[redacted]`) {
		t.Errorf("expected redaction placeholders: %s", out)
	}
}

func TestDetachedOperationContextPreservesCorrelation(t *testing.T) {
	t.Parallel()
	parent, cancel := context.WithCancel(context.Background())
	parent = WithScope(parent, ScopeJobs)
	parent = WithRequestID(parent, "req-xyz")
	parent = WithAuditScope(parent, "t1", "c1", "u1")
	cancel()

	detached := DetachedOperationContext(parent, "sync", "mirror")
	if detached.Err() != nil {
		t.Fatalf("detached context must not inherit cancellation: %v", detached.Err())
	}
	if got := RequestIDFromContext(detached); got != "req-xyz" {
		t.Errorf("request_id = %q, want req-xyz", got)
	}
	if got := ScopeFromContext(detached); got != ScopeJobs {
		t.Errorf("scope = %q, want %q", got, ScopeJobs)
	}
	if got := UserIDFromContext(detached); got != "u1" {
		t.Errorf("user_id = %q, want u1", got)
	}
}

func TestRequestIDMiddleware(t *testing.T) {
	t.Parallel()
	var seenCtxID string
	var seenHdrID string
	handler := RequestIDMiddleware(true)(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		seenCtxID = RequestIDFromContext(r.Context())
		seenHdrID = r.Header.Get(RequestIDHeader)
		w.WriteHeader(http.StatusOK)
	}))

	req := httptest.NewRequest(http.MethodGet, "/test", nil)
	req.Header.Set(RequestIDHeader, "edge-req-001")
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)

	if seenCtxID != "edge-req-001" || seenHdrID != "edge-req-001" || rec.Header().Get(RequestIDHeader) != "edge-req-001" {
		t.Fatalf("trusted id mismatch: ctx=%q hdr=%q resp=%q", seenCtxID, seenHdrID, rec.Header().Get(RequestIDHeader))
	}

	reqBad := httptest.NewRequest(http.MethodGet, "/test", nil)
	reqBad.Header.Set(RequestIDHeader, "bad id\r\ninjected")
	recBad := httptest.NewRecorder()
	handler.ServeHTTP(recBad, reqBad)
	if len(seenCtxID) != 24 || seenCtxID != recBad.Header().Get(RequestIDHeader) {
		t.Fatalf("expected generated 24-hex id for invalid upstream token, got %q", seenCtxID)
	}
}

func TestRedactingHandlerScrubsKindAnyErrorsAndDSNs(t *testing.T) {
	t.Parallel()
	var buf bytes.Buffer
	logger := slog.New(NewRedactingHandler(slog.NewJSONHandler(&buf, nil)))

	logger.Error("connection failed",
		"error", errors.New("dial postgres://appuser:superpass@localhost:5432/db failed for carol@example.org with Bearer tok.123"),
		"jwt", "eyJabc.def.ghi",
		"x-api-key", "raw-key-value",
		"signing_key", "sign-secret",
	)

	out := buf.String()
	for _, secret := range []string{"superpass", "carol@example.org", "tok.123", "eyJabc.def.ghi", "raw-key-value", "sign-secret"} {
		if strings.Contains(out, secret) {
			t.Errorf("log leaked %q: %s", secret, out)
		}
	}
	if !strings.Contains(out, "postgres://appuser:[redacted]@localhost:5432/db") {
		t.Errorf("expected redacted DSN with username preserved: %s", out)
	}

	// Typed nil errors/stringers must never panic; bare non-secret "*_key" fields stay visible;
	// username-less DSNs, '@' in passwords, sk-/re_/JWT/base64 Bearer tokens are redacted.
	var nilErr *typedNilErr
	buf.Reset()
	logger.Warn("edge cases",
		"err", nilErr,
		"meter_key", "tracked_jobs",
		"storage_key", "resumes/a.pdf",
		"redis", "redis://:redispass@redis:6379",
		"pg", "postgres://svc:p@ssword@pg:5432/app",
		"openai", "sk-proj-1234567890abcdef",
		"resend", "re_1234567890abcdef",
		"raw_jwt", "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3OCJ9.signature12345",
		"b64", "Bearer abc+def/ghi=123",
	)
	out = buf.String()
	for _, secret := range []string{"redispass", "p@ssword", "ssword", "sk-proj-1234567890abcdef", "re_1234567890abcdef", "signature12345", "abc+def/ghi=123"} {
		if strings.Contains(out, secret) {
			t.Errorf("log leaked %q: %s", secret, out)
		}
	}
	if !strings.Contains(out, `"meter_key":"tracked_jobs"`) || !strings.Contains(out, `"storage_key":"resumes/a.pdf"`) {
		t.Errorf("expected non-secret *_key fields preserved: %s", out)
	}

	// Round 2: panicking LogValuer, camelCase keys, WithGroup secret groups, AIza/xoxb-/query secrets, secret_key.
	buf.Reset()
	logger.WithGroup("credentials").Warn("r2 edge cases", "pass", "group-secret-val")
	logger.Warn("r2 attrs",
		"valuer", panickingValuer{},
		"accessToken", "cam-access-secret",
		"databaseUrl", "postgres://u:p@db/x",
		"xApiKey", "cam-x-api-key",
		"secret_key", "sk-attr-secret",
		"gemini", "AIzaSyD1234567890abcdefghij",
		"slack", "xoxb-123456-abcdef",
		"url", "https://example.com/hook?token=qtok123&ok=1",
	)
	out = buf.String()
	for _, secret := range []string{"group-secret-val", "cam-access-secret", "cam-x-api-key", "sk-attr-secret", "AIzaSyD1234567890abcdefghij", "xoxb-123456-abcdef", "qtok123"} {
		if strings.Contains(out, secret) {
			t.Errorf("log leaked %q: %s", secret, out)
		}
	}
	if !strings.Contains(out, "ok=1") {
		t.Errorf("expected non-secret query param preserved: %s", out)
	}
}

type typedNilErr struct{ msg string }

func (e *typedNilErr) Error() string { return e.msg }

type panickingValuer struct{}

func (panickingValuer) LogValue() slog.Value { panic("boom") }
