package server

import (
	"bufio"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestUploadReadDeadlineOutlivesTheServerReadTimeout(t *testing.T) {
	handler := uploadReadDeadline(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, err := io.ReadAll(r.Body); err != nil {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}))
	server := httptest.NewUnstartedServer(handler)
	server.Config.ReadTimeout = 150 * time.Millisecond
	server.Start()
	t.Cleanup(server.Close)

	trickle := func(path string) (int, error) {
		conn, err := net.Dial("tcp", server.Listener.Addr().String())
		if err != nil {
			return 0, err
		}
		defer conn.Close()
		_ = conn.SetDeadline(time.Now().Add(5 * time.Second))
		if _, err := fmt.Fprintf(conn, "POST %s HTTP/1.1\r\nHost: x\r\nContent-Length: 4\r\n\r\nab", path); err != nil {
			return 0, err
		}
		time.Sleep(400 * time.Millisecond)
		if _, err := io.WriteString(conn, "cd"); err != nil {
			return 0, err
		}
		resp, err := http.ReadResponse(bufio.NewReader(conn), nil)
		if err != nil {
			return 0, err
		}
		_ = resp.Body.Close()
		return resp.StatusCode, nil
	}

	if status, err := trickle("/api/voice/jobs"); err != nil || status != http.StatusNoContent {
		t.Fatalf("upload route: status=%d err=%v, want 204 after a slow body", status, err)
	}
	if status, err := trickle("/api/other"); err == nil && status == http.StatusNoContent {
		t.Fatal("a JSON route kept reading a trickled body past the server ReadTimeout")
	}
}

func TestAcceptsLargeBody(t *testing.T) {
	tests := []struct {
		method, path string
		want         bool
	}{
		{http.MethodPost, "/api/voice/jobs", true},
		{http.MethodPost, "/api/feedback", true},
		{http.MethodPatch, "/api/interviews/abc", true},
		{http.MethodPost, "/api/v1/files/upload", true},
		{http.MethodPost, "/api/v1/attachments/Expense/e1/files", true},
		{http.MethodPost, "/api/v1/attachments/Expense/e1", false},
		{http.MethodPost, "/api/v1/catalog/import", true},
		{http.MethodPost, "/api/v1/invoices", false},
		{http.MethodPost, "/v1/files/tenant/a.png", true},
		{http.MethodPut, "/v1/plugins/t/p/f.js", true},
		{http.MethodPost, "/api/other", false},
		{http.MethodGet, "/api/voice/jobs", false},
		{http.MethodGet, "/v1/files/tenant/a.png", false},
		{http.MethodPost, "/ws", false},
	}
	for _, test := range tests {
		if got := acceptsLargeBody(httptest.NewRequest(test.method, test.path, nil)); got != test.want {
			t.Errorf("%s %s = %v, want %v", test.method, test.path, got, test.want)
		}
	}
}

// The source-map upload handler takes up to 8 MiB (internal/domains/admin/admin); a 3 MB map
// used to stop at the 2 MB default and come back as a 413 claiming 8 MiB.
func TestErrorSourceMapUploadGetsItsOwnBodyCap(t *testing.T) {
	req := httptest.NewRequest(http.MethodPost, "/api/admin/error-source-maps/abc123/app.js", nil)
	if got := maxRequestBodyBytes(req); got < 8<<20 {
		t.Fatalf("source-map body cap = %d, want at least the handler's 8 MiB", got)
	}
	if !acceptsLargeBody(req) || !isUploadRoute(req) {
		t.Fatal("source-map upload is not treated as an upload (read deadline, budget, pool)")
	}
	var reached int
	handler := maxBytes(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		n, err := io.Copy(io.Discard, r.Body)
		if err != nil {
			w.WriteHeader(http.StatusRequestEntityTooLarge)
			return
		}
		reached = int(n)
		w.WriteHeader(http.StatusNoContent)
	}))
	body := strings.NewReader(strings.Repeat("x", 3<<20))
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/admin/error-source-maps/abc123/app.js", body))
	if rec.Code != http.StatusNoContent || reached != 3<<20 {
		t.Fatalf("3 MB source map: status %d, read %d bytes", rec.Code, reached)
	}
	if got := maxRequestBodyBytes(httptest.NewRequest(http.MethodGet, "/api/admin/error-source-maps/abc123/app.js", nil)); got != defaultMaxRequestBodyBytes {
		t.Fatalf("GET cap = %d, want the default", got)
	}
}
