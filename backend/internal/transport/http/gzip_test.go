package server

import (
	"compress/gzip"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestGzipJSONLeavesSmallUndeclaredBodiesIdentity(t *testing.T) {
	inner := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusCreated)
		_, _ = w.Write([]byte(`{"ok":`))
		_, _ = w.Write([]byte(`true}`))
	})
	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodPost, "/api/things", nil)
	request.Header.Set("Accept-Encoding", "gzip")
	gzipJSON(inner).ServeHTTP(recorder, request)

	result := recorder.Result()
	if got := result.Header.Get("Content-Encoding"); got != "" {
		t.Fatalf("Content-Encoding = %q, want identity for an 11-byte body", got)
	}
	if result.StatusCode != http.StatusCreated {
		t.Fatalf("status = %d, want 201", result.StatusCode)
	}
	if got := result.Header.Get("Content-Length"); got != "11" {
		t.Fatalf("Content-Length = %q, want 11", got)
	}
	if body := recorder.Body.String(); body != `{"ok":true}` {
		t.Fatalf("body = %q", body)
	}
}

func TestGzipJSONCompressesUndeclaredBodyOnceItGrows(t *testing.T) {
	chunk := `{"payload":"` + strings.Repeat("x", 600) + `"}`
	inner := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(chunk))
		_, _ = w.Write([]byte(chunk))
		_, _ = w.Write([]byte(chunk))
	})
	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodGet, "/api/content/catalog", nil)
	request.Header.Set("Accept-Encoding", "gzip")
	gzipJSON(inner).ServeHTTP(recorder, request)

	if got := recorder.Header().Get("Content-Encoding"); got != "gzip" {
		t.Fatalf("Content-Encoding = %q, want gzip", got)
	}
	reader, err := gzip.NewReader(recorder.Body)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = reader.Close() })
	decoded, err := io.ReadAll(reader)
	if err != nil {
		t.Fatal(err)
	}
	if string(decoded) != chunk+chunk+chunk {
		t.Fatal("decoded body lost the bytes held before compression started")
	}
}

func TestAcceptsGzipHonoursZeroQuality(t *testing.T) {
	cases := map[string]bool{
		"gzip":                   true,
		"gzip, deflate, br":      true,
		"br;q=1.0, GZIP;q=0.5":   true,
		"x-gzip":                 true,
		"gzip;q=0":               false,
		"gzip; q=0.000, deflate": false,
		"identity":               false,
		"":                       false,
		"deflate, notgzip":       false,
	}
	for header, want := range cases {
		request := httptest.NewRequest(http.MethodGet, "/api/x", nil)
		request.Header.Set("Accept-Encoding", header)
		if got := acceptsGzip(request); got != want {
			t.Errorf("acceptsGzip(%q) = %v, want %v", header, got, want)
		}
	}
}

func TestGzipJSONDoesNotFlushBufferedBodyOnPanic(t *testing.T) {
	inner := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"partial":`))
		panic("boom")
	})
	recorder := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodGet, "/api/things", nil)
	request.Header.Set("Accept-Encoding", "gzip")
	recoverPanic(gzipJSON(inner)).ServeHTTP(recorder, request)

	if recorder.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500 (body=%q)", recorder.Code, recorder.Body.String())
	}
	if strings.Contains(recorder.Body.String(), "partial") {
		t.Fatalf("partial buffered body leaked on panic: %q", recorder.Body.String())
	}
}
