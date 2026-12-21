package resume

import (
	"bytes"
	"context"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestPythonParserErrorBodiesNeverReachErrorsOrClients(t *testing.T) {
	const echoed = "RESUME_LINE Jane Doe 415-555-0100"
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		http.Error(w, "Traceback (most recent call last): "+echoed, http.StatusInternalServerError)
	}))
	t.Cleanup(server.Close)
	client := newPythonParserClient(server.URL, server.Client(), 5*time.Second)

	if _, err := client.ExtractText(context.Background(), "resume.pdf", []byte("%PDF-")); err == nil ||
		strings.Contains(err.Error(), "RESUME_LINE") {
		t.Fatalf("extract err=%v", err)
	}
	if _, _, err := client.ParseText(context.Background(), "Jane Doe", ""); err == nil ||
		strings.Contains(err.Error(), "RESUME_LINE") {
		t.Fatalf("parse err=%v", err)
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
	probeClient := newPythonParserClient(server.URL, server.Client(), time.Second)
	for range 3 {
		if !probeClient.Ping(context.Background()) {
			t.Fatal("expected Ping to return true")
		}
	}
	if len(conns) != 1 {
		t.Fatalf("expected HTTP keep-alive connection reuse across Pings, saw %d distinct connections", len(conns))
	}
}

func TestRetiredResumeParsersAreHiddenAndNeverInvoked(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet || r.URL.Path != "/parsers" {
			t.Errorf("unexpected request to the Python gateway: %s %s", r.Method, r.URL.Path)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		_, _ = w.Write([]byte(`{"parsers":[{"id":"spacy-v1"},{"id":"unified-v1"},{"id":"llm-openai"}]}`))
	}))
	defer server.Close()

	client := newPythonParserClient(server.URL, server.Client(), 0)
	ctx := context.Background()
	parsers := client.ListParsers(ctx)
	if len(parsers) != 2 || parsers[0].ID != "unified-v1" || parsers[1].ID != "llm-openai" {
		t.Fatalf("unexpected parser catalog %+v", parsers)
	}
	for _, retired := range []string{"spacy-v1", "spark-nlp-v1", "education-ner-v1", "skills-ner-v1", "sections-v1"} {
		if _, _, err := client.ParseText(ctx, "Taylor Example", retired); err == nil || !strings.Contains(err.Error(), "retired") {
			t.Errorf("parser %s error = %v", retired, err)
		}
	}
}
