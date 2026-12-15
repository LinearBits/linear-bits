package server

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/observability"
)

// The status counter copies the request before the outer mux matches it, so
// the logger and the panic reporter above it used to see no pattern at all.
func TestOuterRoutesReachTheLogAndPanicReportWithTheirPattern(t *testing.T) {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /v1/files/{key...}", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusBadGateway)
	})
	mux.HandleFunc("GET /boom", func(http.ResponseWriter, *http.Request) { panic("boom") })
	stack := observability.DefaultStatusCounter.Middleware(recordRoutePattern(mux))

	for path, want := range map[string]string{
		"/v1/files/tenant/a.pdf": "GET /v1/files/{key...}",
		"/boom":                  "GET /boom",
	} {
		var seen string
		outer := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			defer func() {
				_ = recover()
				seen = observability.RequestRoute(r)
			}()
			stack.ServeHTTP(w, r)
		})
		outer.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, path, nil))
		if seen != want {
			t.Fatalf("%s: route = %q, want %q", path, seen, want)
		}
	}

	api := httptest.NewRequest(http.MethodGet, "/v1/files/x", nil)
	api.Header.Set(observability.RoutePatternHeader, "GET /api/finer/{id}")
	recordRoutePattern(mux).ServeHTTP(httptest.NewRecorder(), api)
	if got := observability.RequestRoute(api); got != "GET /api/finer/{id}" {
		t.Fatalf("an inner pattern was overwritten: %q", got)
	}
}
