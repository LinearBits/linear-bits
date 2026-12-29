package observability

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/shared/metrics"
)

func TestHTTPMetricsRecordRouteMethodAndStatusClass(t *testing.T) {
	t.Parallel()
	registry := metrics.NewRegistry()
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/items/{id}", func(w http.ResponseWriter, r *http.Request) {
		r.Header.Set(RoutePatternHeader, r.Pattern)
		w.WriteHeader(http.StatusTeapot)
	})
	mux.HandleFunc("POST /api/items", func(w http.ResponseWriter, r *http.Request) {
		r.Header.Set(RoutePatternHeader, r.Pattern)
		http.Error(w, "boom", http.StatusInternalServerError)
	})
	handler := NewHTTPMetrics(registry).Middleware(mux)

	for _, req := range []*http.Request{
		httptest.NewRequest(http.MethodGet, "/api/items/1", nil),
		httptest.NewRequest(http.MethodGet, "/api/items/2", nil),
		httptest.NewRequest(http.MethodPost, "/api/items", nil),
		httptest.NewRequest("BREW", "/nowhere", nil),
	} {
		handler.ServeHTTP(httptest.NewRecorder(), req)
	}

	var out strings.Builder
	registry.WriteText(&out)
	got := out.String()
	for _, want := range []string{
		`http_requests_total{method="GET",route="GET /api/items/{id}",status_class="4xx"} 2`,
		`http_requests_total{method="POST",route="POST /api/items",status_class="5xx"} 1`,
		`http_requests_total{method="OTHER",route="unmatched",status_class="4xx"} 1`,
		`http_request_duration_seconds_count{route="GET /api/items/{id}"} 2`,
	} {
		if !strings.Contains(got, want) {
			t.Errorf("metrics missing %q:\n%s", want, got)
		}
	}
	if strings.Contains(got, "/api/items/1") {
		t.Error("a raw path leaked into a label")
	}
}

func TestHTTPMetricsCountAPanicAsA5xxAndRepanic(t *testing.T) {
	t.Parallel()
	registry := metrics.NewRegistry()
	handler := NewHTTPMetrics(registry).Middleware(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { panic("bug") }))
	func() {
		defer func() {
			if recover() == nil {
				t.Error("the panic was swallowed")
			}
		}()
		handler.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/x", nil))
	}()
	var out strings.Builder
	registry.WriteText(&out)
	if !strings.Contains(out.String(), `status_class="5xx"} 1`) {
		t.Fatalf("panic not counted:\n%s", out.String())
	}
}
