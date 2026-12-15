package orbit

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

// Every orbit route, as Register mounts it. A route added there without a row
// here fails the count below, so the closed list cannot rot.
var orbitRoutes = []struct{ method, path string }{
	{http.MethodGet, "/api/orbit/item/two-sum-sorted"},
	{http.MethodPut, "/api/orbit/item/two-sum-sorted/reaction"},
	{http.MethodDelete, "/api/orbit/item/two-sum-sorted/reaction"},
	{http.MethodGet, "/api/orbit/item/two-sum-sorted/comments"},
	{http.MethodPost, "/api/orbit/item/two-sum-sorted/comments"},
	{http.MethodGet, "/api/orbit/comments/mine"},
	{http.MethodPatch, "/api/orbit/comments/00000000-0000-0000-0000-000000000000"},
	{http.MethodDelete, "/api/orbit/comments/00000000-0000-0000-0000-000000000000"},
}

func TestOrbitFlagClosesEveryRoute(t *testing.T) {
	h := NewHandler(newMemStore(), stubAuth{p: ada()})
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Orbit: false})
	mux := http.NewServeMux()
	h.Register(mux)
	for _, route := range orbitRoutes {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(route.method, route.path, strings.NewReader(`{"reaction":"hard-to-picture","body":"x"}`)))
		// The discriminator is the whole refusal, not the status alone: a
		// handler that 503s for an unrelated reason must not pass for the gate.
		if rec.Code != http.StatusServiceUnavailable ||
			rec.Header().Get("Retry-After") != "60" ||
			!strings.Contains(rec.Body.String(), "feature temporarily unavailable") {
			t.Fatalf("%s %s: status=%d retry-after=%q body=%s", route.method, route.path,
				rec.Code, rec.Header().Get("Retry-After"), rec.Body.String())
		}
	}
}

func TestOrbitFlagOnServesTheRead(t *testing.T) {
	h := NewHandler(newMemStore(), nil)
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Orbit: true})
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/orbit/item/two-sum-sorted", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestOrbitRouteListMatchesRegister(t *testing.T) {
	mux := http.NewServeMux()
	NewHandler(newMemStore(), nil).Register(mux)
	// A mounted route answers something other than 404 for its method; an
	// unmounted one answers 404. Probing each row keeps the list honest in one
	// direction; the count pins the other.
	for _, route := range orbitRoutes {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(route.method, route.path, nil))
		if rec.Code == http.StatusNotFound || rec.Code == http.StatusMethodNotAllowed {
			t.Fatalf("%s %s is not mounted (status %d)", route.method, route.path, rec.Code)
		}
	}
	if got := strings.Count(registerSource(t), "mux.HandleFunc("); got != len(orbitRoutes) {
		t.Fatalf("Register mounts %d routes but the release list names %d — decide the new one", got, len(orbitRoutes))
	}
}
