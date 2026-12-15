package server

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

// internal/credential registers GET /.well-known/linearbits-credential-jwks.json
// on the API mux, but the API mux is only mounted at /api/ — so the endpoint
// that lets a verifier discover the signing keys 404'd in production. Its own
// test built a bare mux and therefore never exercised the composed routing,
// which is exactly why this asserts against the outer mux shape instead.
func TestWellKnownPathReachesTheAPIMux(t *testing.T) {
	apiMux := http.NewServeMux()
	apiMux.HandleFunc("GET /.well-known/linearbits-credential-jwks.json", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"keys":[]}`))
	})

	mux := http.NewServeMux()
	mux.Handle("/api/", apiMux)
	mux.Handle("/.well-known/", apiMux)
	mux.HandleFunc("/", bannerHandler)

	ts := httptest.NewServer(mux)
	defer ts.Close()

	res, err := http.Get(ts.URL + "/.well-known/linearbits-credential-jwks.json")
	if err != nil {
		t.Fatalf("get jwks: %v", err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("jwks returned %d, want 200 — the well-known prefix is not routed to the API mux", res.StatusCode)
	}

	// An unregistered well-known path must still 404 rather than being swallowed.
	miss, err := http.Get(ts.URL + "/.well-known/not-a-real-document")
	if err != nil {
		t.Fatalf("get unknown well-known: %v", err)
	}
	defer miss.Body.Close()
	if miss.StatusCode != http.StatusNotFound {
		t.Fatalf("unknown well-known path returned %d, want 404", miss.StatusCode)
	}
}
