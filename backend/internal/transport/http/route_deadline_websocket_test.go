package server

import (
	"bufio"
	"net"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

type hijackableRecorder struct{ *httptest.ResponseRecorder }

func (hijackableRecorder) Hijack() (net.Conn, *bufio.ReadWriter, error) { return nil, nil, nil }

func TestRouteDeadlinePassesWebSocketUpgradesThrough(t *testing.T) {
	var hijackable, hasDeadline bool
	handler := routeDeadline(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, hijackable = w.(http.Hijacker)
		_, hasDeadline = r.Context().Deadline()
	}), func(*http.Request) time.Duration { return time.Second })

	req := httptest.NewRequest(http.MethodGet, "/api/v1/ws", nil)
	req.Header.Set("Connection", "Upgrade")
	req.Header.Set("Upgrade", "websocket")
	handler.ServeHTTP(hijackableRecorder{httptest.NewRecorder()}, req)
	if !hijackable || hasDeadline {
		t.Fatalf("upgrade got hijackable=%v deadline=%v, want the server's writer and no deadline", hijackable, hasDeadline)
	}

	handler.ServeHTTP(hijackableRecorder{httptest.NewRecorder()}, httptest.NewRequest(http.MethodGet, "/api/v1/things", nil))
	if !hasDeadline {
		t.Fatal("ordinary requests must keep their route deadline")
	}

	// Spoofed Upgrade: websocket on non-WebSocket /api/* routes must NOT bypass
	// routeDeadline or requestLogger's logRecorder.
	spoofed := httptest.NewRequest(http.MethodPost, "/api/ai/chat", nil)
	spoofed.Header.Set("Connection", "Upgrade")
	spoofed.Header.Set("Upgrade", "websocket")
	hasDeadline = false
	handler.ServeHTTP(hijackableRecorder{httptest.NewRecorder()}, spoofed)
	if !hasDeadline {
		t.Fatal("spoofed Upgrade header on /api/ai/chat bypassed routeDeadline")
	}

	var sawLogRecorder bool
	logged := requestLogger(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, sawLogRecorder = w.(*logRecorder)
		w.WriteHeader(http.StatusOK)
	}))
	logged.ServeHTTP(hijackableRecorder{httptest.NewRecorder()}, spoofed)
	if !sawLogRecorder {
		t.Fatal("spoofed Upgrade header on /api/ai/chat bypassed requestLogger logRecorder")
	}
}
