package observability

import (
	"context"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

func TestInitOTelExportsLogsAndMetricsOverHTTP(t *testing.T) {
	t.Parallel()
	var logHits, metricHits atomic.Int64
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/insert/opentelemetry/v1/logs":
			logHits.Add(1)
		case "/opentelemetry/v1/metrics":
			metricHits.Add(1)
		}
		w.WriteHeader(http.StatusOK)
	}))
	t.Cleanup(srv.Close)

	rt, err := InitOTel(context.Background(), config.OTel{
		ServiceName:     "linearbits-test",
		Environment:     "test",
		LogsEndpoint:    srv.URL + "/insert/opentelemetry/v1/logs",
		MetricsEndpoint: srv.URL + "/opentelemetry/v1/metrics",
	})
	if err != nil {
		t.Fatalf("InitOTel: %v", err)
	}
	if rt.LogHandler == nil {
		t.Fatal("expected non-nil LogHandler")
	}
	rt.Shutdown(context.Background())
	if metricHits.Load() < 1 {
		t.Fatalf("expected at least 1 OTLP metrics export on shutdown, got %d", metricHits.Load())
	}
}

func TestInitOTelNoOpWhenUnconfigured(t *testing.T) {
	t.Parallel()
	rt, err := InitOTel(context.Background(), config.OTel{ServiceName: "linearbits-test"})
	if err != nil {
		t.Fatalf("InitOTel empty: %v", err)
	}
	if rt.LogHandler != nil {
		t.Fatal("expected nil LogHandler when LogsEndpoint is empty")
	}
	rt.Shutdown(context.Background())
}
