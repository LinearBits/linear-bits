package observability

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestFirstPartyCaptureWithoutSentry(t *testing.T) {
	previous := sentryRT.enabled.Swap(false)
	defer func() { sentryRT.enabled.Store(previous); SetErrorSink(nil) }()
	var events []ErrorEvent
	SetErrorSink(func(event ErrorEvent) { events = append(events, event) })
	logger := slog.New(NewSentryHandler(slog.NewJSONHandler(io.Discard, nil)))
	logger.Error("worker failed", "error", errors.New("database unavailable"))
	CapturePanic("worker panic", map[string]string{"source": "worker"})
	handler := Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(500) }))
	handler.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", "/api/example", nil))
	if len(events) != 3 {
		t.Fatalf("captured %d events, want log, panic and HTTP failure", len(events))
	}
	for _, event := range events {
		if event.Message == "" || !strings.Contains(event.Stack, "first_party_test.go:") {
			t.Fatalf("missing readable caller: %#v", event)
		}
	}
	before := len(events)
	logger.Error("canceled", "error", context.Canceled)
	handler = Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(400) }))
	handler.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", "/api/example", nil))
	if len(events) != before {
		t.Fatal("cancellation or client error was captured")
	}
}
