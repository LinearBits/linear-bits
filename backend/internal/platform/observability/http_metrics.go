package observability

import (
	"net/http"
	"strconv"
	"time"

	"github.com/LinearBits/linear-bits/shared/metrics"
)

// maxRouteLabel keeps one pathological route pattern from bloating a series.
const maxRouteLabel = 120

// HTTPMetrics records per-route RED metrics (request rate, errors, duration)
// for every non-WebSocket response: http_requests_total by method, route
// pattern and status class, and http_request_duration_seconds by route
// pattern. The route label is RequestRoute, the registered pattern, never the
// raw path, so cardinality is the size of the route table.
type HTTPMetrics struct {
	requests *metrics.Counter
	duration *metrics.Histogram
}

// NewHTTPMetrics registers the HTTP metrics in registry (metrics.Default() when nil).
func NewHTTPMetrics(registry *metrics.Registry) *HTTPMetrics {
	if registry == nil {
		registry = metrics.Default()
	}
	return &HTTPMetrics{
		requests: registry.Counter("http_requests_total",
			"HTTP responses by method, matched route pattern and status class.",
			"method", "route", "status_class"),
		duration: registry.Histogram("http_request_duration_seconds",
			"HTTP handler latency by matched route pattern.", nil, "route"),
	}
}

// Middleware wraps next. Put it outermost so it times the whole stack and sees
// responses the inner middlewares answer themselves. It never wraps a
// WebSocket upgrade (see statusRecorder).
func (m *HTTPMetrics) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if m == nil || IsWebSocketUpgrade(r) {
			next.ServeHTTP(w, r)
			return
		}
		recorder := &statusRecorder{ResponseWriter: w}
		start := time.Now()
		defer func() {
			v := recover()
			status := recorder.status
			switch {
			case v != nil && v != http.ErrAbortHandler: //nolint:errorlint // sentinel compare on a recover() value
				status = http.StatusInternalServerError
			case status == 0:
				status = http.StatusOK
			}
			route := RequestRoute(r)
			if len(route) > maxRouteLabel {
				route = route[:maxRouteLabel]
			}
			m.requests.Inc(methodLabel(r.Method), route, statusClass(status))
			m.duration.Observe(time.Since(start).Seconds(), route)
			if v != nil {
				panic(v)
			}
		}()
		next.ServeHTTP(recorder, r)
	})
}

func statusClass(status int) string {
	if status < 100 || status > 599 {
		return "unknown"
	}
	return strconv.Itoa(status/100) + "xx"
}

// methodLabel folds methods a client can invent into one label.
func methodLabel(method string) string {
	switch method {
	case http.MethodGet, http.MethodHead, http.MethodPost, http.MethodPut,
		http.MethodPatch, http.MethodDelete, http.MethodOptions:
		return method
	}
	return "OTHER"
}
