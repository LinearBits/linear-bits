package httputil

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestWriteClientErrReflectsCuratedMessage(t *testing.T) {
	w := httptest.NewRecorder()
	WriteClientErr(w, errors.New("please provide a valid email"), http.StatusBadRequest, "invalid request")
	if w.Code != http.StatusBadRequest {
		t.Fatalf("status = %d", w.Code)
	}
	if !strings.Contains(w.Body.String(), "please provide a valid email") {
		t.Fatalf("body = %q", w.Body.String())
	}
}

func TestWriteClientErrHidesInternal(t *testing.T) {
	w := httptest.NewRecorder()
	WriteClientErr(w, errors.New("pq: duplicate key value violates unique constraint"), http.StatusBadRequest, "invalid request")
	if !strings.Contains(w.Body.String(), "invalid request") {
		t.Fatalf("body = %q, want public message", w.Body.String())
	}
	if strings.Contains(w.Body.String(), "pq:") {
		t.Fatalf("leaked internal error: %q", w.Body.String())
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
