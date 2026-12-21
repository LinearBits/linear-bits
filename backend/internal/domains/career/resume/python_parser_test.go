package resume

import (
	"bytes"
	"context"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestPythonParserErrorBodiesNeverReachErrorsOrClients(t *testing.T) {
	const echoed = "RESUME_LINE Jane Doe 415-555-0100"
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		http.Error(w, "Traceback (most recent call last): "+echoed, http.StatusInternalServerError)
	}))
	t.Cleanup(server.Close)
	client := newPythonParserClient(server.URL, server.Client())

	if _, err := client.ExtractText(context.Background(), "resume.pdf", []byte("%PDF-")); err == nil ||
		strings.Contains(err.Error(), "RESUME_LINE") {
		t.Fatalf("extract err=%v", err)
	}

	mux := http.NewServeMux()
	NewHandler(adminAuth(), client, nil, nil).Register(mux)
	var body bytes.Buffer
	form := multipart.NewWriter(&body)
	part, err := form.CreateFormFile("file", "resume.pdf")
	if err != nil {
		t.Fatal(err)
	}
	_, _ = part.Write([]byte("%PDF- not really"))
	_ = form.Close()
	request := httptest.NewRequest(http.MethodPost, "/api/resume/parse", &body)
	request.Header.Set("Content-Type", form.FormDataContentType())
	response := httptest.NewRecorder()
	mux.ServeHTTP(response, request)
	if response.Code != http.StatusUnprocessableEntity || strings.Contains(response.Body.String(), "RESUME_LINE") ||
		strings.Contains(response.Body.String(), "python") {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
}

func TestPythonParserClientFromEnvConfiguresTimeoutsAndPingDrainsBody(t *testing.T) {
	c := NewPythonParserClientFromEnv()
	if hc := c.svc.HTTPClient(); hc == nil || hc.Timeout <= 0 || hc.Transport == nil {
		t.Fatalf("expected configured client timeout and transport, got %+v", hc)
	}
	conns := make(map[string]struct{})
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conns[r.RemoteAddr] = struct{}{}
		_, _ = w.Write([]byte(`{"status":"ok"}`))
	}))
	t.Cleanup(server.Close)
	probeClient := newPythonParserClient(server.URL, server.Client())
	for range 3 {
		if !probeClient.Ping(context.Background()) {
			t.Fatal("expected Ping to return true")
		}
	}
	if len(conns) != 1 {
		t.Fatalf("expected HTTP keep-alive connection reuse across Pings, saw %d distinct connections", len(conns))
	}
}
