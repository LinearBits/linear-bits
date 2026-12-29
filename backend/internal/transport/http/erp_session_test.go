package server

import (
	"bufio"
	"net"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
)

type hijackRecorder struct {
	*httptest.ResponseRecorder
}

func (hijackRecorder) Hijack() (net.Conn, *bufio.ReadWriter, error) {
	return nil, nil, nil
}

func TestERPPathsPreserveHijackAndSessionContext(t *testing.T) {
	authHandler, err := auth.NewHandler(nil, "", nil)
	if err != nil {
		t.Fatalf("auth.NewHandler: %v", err)
	}

	var sawHijacker bool
	wsHandler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, sawHijacker = w.(http.Hijacker)
		w.WriteHeader(http.StatusSwitchingProtocols)
	})

	wrapped := requestLogger(recoverPanic(securityHeaders(false, authHandler.SessionContextMiddleware(wsHandler))))
	rec := hijackRecorder{ResponseRecorder: httptest.NewRecorder()}
	req := httptest.NewRequest(http.MethodGet, "/api/v1/ws", nil)
	req.Header.Set("Upgrade", "websocket")
	req.Header.Set("Connection", "Upgrade")

	wrapped.ServeHTTP(rec, req)
	if rec.Code != http.StatusSwitchingProtocols {
		t.Fatalf("status = %d, want 101", rec.Code)
	}
	if !sawHijacker {
		t.Fatal("expected http.Hijacker to be preserved on /api/v1/ws through Pad middleware stack")
	}

	for _, path := range []string{
		"/api/v1/bootstrap/context",
		"/api/v1/ws",
		"/api/platform/tenants",
		"/openapi.json",
		"/docs",
		"/workerz",
		"/startupz",
		"/metrics",
	} {
		if !isERPOwnedPath(path) {
			t.Fatalf("isERPOwnedPath(%q) = false, want true", path)
		}
	}
	if isERPOwnedPath("/api/erp/workspaces") {
		t.Fatal("isERPOwnedPath(/api/erp/workspaces) = true, want false (owned by Pad bridge)")
	}
}
