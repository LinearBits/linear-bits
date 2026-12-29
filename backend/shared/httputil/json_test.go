package httputil

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/shared/logging"
)

func TestWriteClientErrMasksUntaggedErrors(t *testing.T) {
	w := httptest.NewRecorder()
	WriteClientErr(w, errors.New("unexpected third-party sdk error"), http.StatusBadRequest, "invalid request")
	if w.Code != http.StatusBadRequest {
		t.Fatalf("status = %d", w.Code)
	}
	var p Problem
	if err := json.Unmarshal(w.Body.Bytes(), &p); err != nil {
		t.Fatalf("unmarshal problem: %v (%s)", err, w.Body.String())
	}
	if p.Detail != "invalid request" || p.Error != "invalid request" || p.Code != "bad_request" {
		t.Fatalf("unexpected problem: %+v", p)
	}
	if strings.Contains(w.Body.String(), "third-party") {
		t.Fatalf("leaked untagged error: %q", w.Body.String())
	}
}

func TestWriteClientErrAllowsExplicitClientError(t *testing.T) {
	if !errors.Is(errors.Join(NewClientError("same msg")), NewClientError("same msg")) {
		t.Fatal("expected errors.Is to match wrapped identical ClientError")
	}
	if errors.Is(NewClientError("msg a"), NewClientError("msg b")) {
		t.Fatal("expected errors.Is to distinguish different ClientError messages")
	}
	w := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/items", nil)
	req = req.WithContext(logging.WithRequestID(req.Context(), "req-abc"))
	WriteClientErrForRequest(
		w,
		req,
		NewCodedClientError(http.StatusUnprocessableEntity, "invalid_email", "please provide a valid email", map[string]any{"email": "must include @"}),
		http.StatusBadRequest,
		"invalid request",
	)
	if w.Code != http.StatusUnprocessableEntity {
		t.Fatalf("status = %d, want 422", w.Code)
	}
	if ct := w.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/problem+json") {
		t.Fatalf("Content-Type = %q", ct)
	}
	var p Problem
	if err := json.Unmarshal(w.Body.Bytes(), &p); err != nil {
		t.Fatalf("unmarshal problem: %v", err)
	}
	if p.Code != "invalid_email" || p.Detail != "please provide a valid email" || p.Error != p.Detail {
		t.Fatalf("unexpected problem: %+v", p)
	}
	if p.RequestID != "req-abc" || p.Fields["email"] != "must include @" {
		t.Fatalf("missing request_id or fields: %+v", p)
	}
}

func TestRequestErrorLogUsesRoutePatternWithoutPathIdentifiers(t *testing.T) {
	var logs bytes.Buffer
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewJSONHandler(&logs, nil)))
	t.Cleanup(func() { slog.SetDefault(previous) })

	req := httptest.NewRequest(http.MethodGet, "/api/educator/learners/secret-profile-id", nil)
	req.Pattern = "GET /api/educator/learners/{learnerId}"
	req.Header.Set("X-Request-ID", "request-1")
	w := httptest.NewRecorder()
	LogAndWriteErrForRequest(w, req, errors.New("database unavailable"), http.StatusInternalServerError, "query failed")

	got := logs.String()
	if strings.Contains(got, "secret-profile-id") {
		t.Fatalf("error log leaked a path identifier: %s", got)
	}
	if !strings.Contains(got, `"route":"GET /api/educator/learners/{learnerId}"`) {
		t.Fatalf("error log omitted the matched route: %s", got)
	}
	var p Problem
	if err := json.Unmarshal(w.Body.Bytes(), &p); err != nil {
		t.Fatalf("invalid problem body: %v (%s)", err, w.Body.String())
	}
	if p.Status != 500 || p.Code != "internal_error" || p.RequestID != "request-1" {
		t.Fatalf("unexpected problem: %+v", p)
	}
}

func TestCanceledRequestDoesNotEmitServerErrorOrResponse(t *testing.T) {
	var logs bytes.Buffer
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewJSONHandler(&logs, nil)))
	t.Cleanup(func() { slog.SetDefault(previous) })

	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	req := httptest.NewRequest(http.MethodGet, "/api/content/catalog", nil).WithContext(ctx)
	w := httptest.NewRecorder()
	LogAndWriteErrForRequest(
		w,
		req,
		fmt.Errorf("catalog query: %w", context.Canceled),
		http.StatusInternalServerError,
		"query failed",
	)

	if w.Body.Len() != 0 || w.Header().Get("Content-Type") != "" {
		t.Fatalf("canceled request wrote a response: headers=%v body=%q", w.Header(), w.Body.String())
	}
	if strings.Contains(logs.String(), "http handler error") {
		t.Fatalf("canceled request emitted an error log: %s", logs.String())
	}
	if !IsRequestCanceled(req, context.Canceled) {
		t.Fatal("canceled request was not classified as cancellation")
	}
	if IsRequestCanceled(req, context.DeadlineExceeded) {
		t.Fatal("a request deadline must not be classified as client cancellation")
	}
	if IsRequestCanceled(httptest.NewRequest(http.MethodGet, "/", nil), context.Canceled) {
		t.Fatal("an internal cancellation must remain a server failure")
	}
}

func TestWriteJSONReportsAnUnencodableValue(t *testing.T) {
	var logs bytes.Buffer
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewJSONHandler(&logs, nil)))
	t.Cleanup(func() { slog.SetDefault(previous) })
	WriteJSON(httptest.NewRecorder(), http.StatusOK, map[string]any{"bad": make(chan int)})
	if !strings.Contains(logs.String(), "could not be encoded") {
		t.Fatalf("logs = %q, want the encoding fault", logs.String())
	}
}

func TestTimeoutErrBodyIsValidProblem(t *testing.T) {
	var p Problem
	if err := json.Unmarshal([]byte(TimeoutErrBody()), &p); err != nil {
		t.Fatalf("TimeoutErrBody invalid JSON: %v", err)
	}
	if p.Status != http.StatusGatewayTimeout || p.Code != "request_timeout" || p.Detail != "request timeout" || p.Error != "request timeout" {
		t.Fatalf("unexpected TimeoutErrBody: %+v", p)
	}
	if want := "https://linearbits.com/errors/request_timeout"; p.Type != want {
		t.Fatalf("type = %q, want %q", p.Type, want)
	}
}

func TestTimeoutErrBodyFollowsConfiguredTypeBaseURL(t *testing.T) {
	t.Cleanup(func() { ConfigureErrorTypeBaseURL("") })
	ConfigureErrorTypeBaseURL("https://errors.example.test/v1")
	var p Problem
	if err := json.Unmarshal([]byte(TimeoutErrBody()), &p); err != nil {
		t.Fatalf("TimeoutErrBody invalid JSON: %v", err)
	}
	if want := "https://errors.example.test/v1/request_timeout"; p.Type != want {
		t.Fatalf("type = %q, want %q", p.Type, want)
	}
}

func TestWriteErrCarriesTheRequestIDTheMiddlewareSetOnTheResponse(t *testing.T) {
	rec := httptest.NewRecorder()
	rec.Header().Set(logging.RequestIDHeader, "req-from-middleware")
	WriteErr(rec, http.StatusForbidden, "nope")

	var p Problem
	if err := json.Unmarshal(rec.Body.Bytes(), &p); err != nil {
		t.Fatal(err)
	}
	if p.RequestID != "req-from-middleware" || p.Status != http.StatusForbidden || p.Error != "nope" {
		t.Fatalf("problem = %+v", p)
	}

	// An id that is not a safe token is dropped rather than echoed.
	rec = httptest.NewRecorder()
	rec.Header().Set(logging.RequestIDHeader, "bad id\nwith newline")
	WriteErr(rec, http.StatusBadRequest, "bad")
	p = Problem{}
	if err := json.Unmarshal(rec.Body.Bytes(), &p); err != nil {
		t.Fatal(err)
	}
	if p.RequestID != "" {
		t.Fatalf("unsafe request id echoed: %q", p.RequestID)
	}

	// The request's own id wins over the response header.
	req := httptest.NewRequest(http.MethodGet, "/x", nil)
	req = req.WithContext(logging.WithRequestID(req.Context(), "req-ctx"))
	rec = httptest.NewRecorder()
	rec.Header().Set(logging.RequestIDHeader, "req-header")
	WriteErrForRequest(rec, req, http.StatusNotFound, "", "missing")
	p = Problem{}
	if err := json.Unmarshal(rec.Body.Bytes(), &p); err != nil {
		t.Fatal(err)
	}
	if p.RequestID != "req-ctx" {
		t.Fatalf("request id = %q, want req-ctx", p.RequestID)
	}
}

func TestLogAndWriteErrCarriesMiddlewareRequestID(t *testing.T) {
	rec := httptest.NewRecorder()
	rec.Header().Set(logging.RequestIDHeader, "req-log-42")
	LogAndWriteErr(rec, errors.New("boom"), http.StatusInternalServerError, "something failed")

	var p Problem
	if err := json.Unmarshal(rec.Body.Bytes(), &p); err != nil {
		t.Fatal(err)
	}
	if p.RequestID != "req-log-42" || p.Status != http.StatusInternalServerError || p.Error != "something failed" {
		t.Fatalf("problem = %+v", p)
	}
}
