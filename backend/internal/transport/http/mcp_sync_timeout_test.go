package server

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestMCPServerSyncOutlastsItsClientTimeout(t *testing.T) {
	const remoteClientTimeout = 20 * time.Second
	for _, tc := range []struct {
		method, path string
		sync         bool
	}{
		{http.MethodPost, "/api/mcp/servers/s1/sync", true},
		{http.MethodPatch, "/api/mcp/servers/s1", true},
		{http.MethodDelete, "/api/mcp/servers/s1", false},
		{http.MethodGet, "/api/mcp/servers", false},
	} {
		var left time.Duration
		routePolicy{}.aiRouteTimeout(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
			deadline, _ := r.Context().Deadline()
			left = time.Until(deadline)
		})).ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(tc.method, tc.path, nil))
		if got := left > remoteClientTimeout; got != tc.sync {
			t.Errorf("%s %s has %s; above the %s remote timeout = %v, want %v", tc.method, tc.path, left, remoteClientTimeout, got, tc.sync)
		}
	}
}
