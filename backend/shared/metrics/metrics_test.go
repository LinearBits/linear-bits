package metrics

import (
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
)

func TestCounterAndHistogramRenderPrometheusText(t *testing.T) {
	t.Parallel()
	r := NewRegistry()
	c := r.Counter("demo_requests_total", "Requests.", "method", "class")
	c.Inc("GET", "2xx")
	c.Inc("GET", "2xx")
	c.Add(3, "POST", `5"xx`)
	h := r.Histogram("demo_seconds", "Latency.", []float64{0.1, 1}, "route")
	h.Observe(0.05, "/a")
	h.Observe(0.5, "/a")
	h.Observe(5, "/a")

	var out strings.Builder
	r.WriteText(&out)
	got := out.String()
	for _, want := range []string{
		"# TYPE demo_requests_total counter\n",
		`demo_requests_total{method="GET",class="2xx"} 2` + "\n",
		`demo_requests_total{method="POST",class="5\"xx"} 3` + "\n",
		"# TYPE demo_seconds histogram\n",
		`demo_seconds_bucket{route="/a",le="0.1"} 1` + "\n",
		`demo_seconds_bucket{route="/a",le="1"} 2` + "\n",
		`demo_seconds_bucket{route="/a",le="+Inf"} 3` + "\n",
		`demo_seconds_sum{route="/a"} 5.55` + "\n",
		`demo_seconds_count{route="/a"} 3` + "\n",
	} {
		if !strings.Contains(got, want) {
			t.Errorf("output missing %q:\n%s", want, got)
		}
	}
}

func TestRegisteringTwiceReturnsTheSameMetric(t *testing.T) {
	t.Parallel()
	r := NewRegistry()
	first := r.Counter("x_total", "x", "a")
	second := r.Counter("x_total", "x", "a")
	if first != second {
		t.Fatal("second registration made a new counter")
	}
	defer func() {
		if recover() == nil {
			t.Fatal("a conflicting registration did not panic")
		}
	}()
	r.Counter("x_total", "x", "b")
}

func TestSeriesAreBounded(t *testing.T) {
	t.Parallel()
	r := NewRegistry()
	c := r.Counter("flood_total", "flood", "route")
	for i := range MaxSeries + 50 {
		c.Inc("/r" + strconv.Itoa(i))
	}
	if len(c.series) != MaxSeries+1 {
		t.Fatalf("series = %d, want %d plus one overflow series", len(c.series), MaxSeries)
	}
	var out strings.Builder
	r.WriteText(&out)
	if !strings.Contains(out.String(), `flood_total{route="other"} 50`) {
		t.Fatal("overflow series missing or miscounted")
	}
}

func TestHandlerServesGetOnly(t *testing.T) {
	t.Parallel()
	r := NewRegistry()
	r.Counter("h_total", "h").Inc()
	srv := r.Handler()
	rec := httptest.NewRecorder()
	srv.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/metrics", nil))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "h_total 1") {
		t.Fatalf("GET = %d %q", rec.Code, rec.Body.String())
	}
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/metrics", nil))
	if rec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("POST = %d", rec.Code)
	}
}
