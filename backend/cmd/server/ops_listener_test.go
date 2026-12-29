package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/shared/metrics"
)

func TestOpsHandlerServesOnlyMetricsBehindTheToken(t *testing.T) {
	t.Parallel()
	registry := metrics.NewRegistry()
	registry.Counter("ops_demo_total", "demo").Inc()
	handler := opsHandler(registry, "s3cret")

	get := func(path, auth string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		if auth != "" {
			req.Header.Set("Authorization", auth)
		}
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		return rec
	}
	if rec := get("/metrics", ""); rec.Code != http.StatusUnauthorized {
		t.Fatalf("no token = %d, want 401", rec.Code)
	}
	if rec := get("/metrics", "Bearer wrong"); rec.Code != http.StatusUnauthorized {
		t.Fatalf("wrong token = %d, want 401", rec.Code)
	}
	if rec := get("/metrics", "Bearer s3cret"); rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "ops_demo_total 1") {
		t.Fatalf("right token = %d %q", rec.Code, rec.Body.String())
	}
	for _, path := range []string{"/", "/healthz", "/api/health"} {
		if rec := get(path, "Bearer s3cret"); rec.Code != http.StatusNotFound {
			t.Fatalf("%s = %d, want 404: the ops listener serves /metrics only", path, rec.Code)
		}
	}
}

func TestOpsHandlerWithoutATokenIsOpen(t *testing.T) {
	t.Parallel()
	rec := httptest.NewRecorder()
	opsHandler(metrics.NewRegistry(), "").ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/metrics", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("loopback listener without a token = %d, want 200", rec.Code)
	}
}
