package server

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httproute/routetest"
)

// catalogPolicy is the policy Handler builds for a deployment that mounts
// every core module: the route inventory's declarations over the URL tables.
var catalogPolicy = sync.OnceValue(func() routePolicy {
	return newRoutePolicy(app.RouteInventory(), app.RouteInventoryBudgets()...)
})

// The behaviour tests in this package predate declared route policy and ask
// these questions of a bare request. They are answered here by the catalog
// policy, so each of them keeps pinning what a deployed request gets whether
// its route is declared at registration or still listed in a table.

func aiRouteTimeout(next http.Handler) http.Handler { return catalogPolicy().aiRouteTimeout(next) }

func maxBytes(next http.Handler) http.Handler { return catalogPolicy().maxBytes(next) }

func uploadReadDeadline(next http.Handler) http.Handler {
	return catalogPolicy().uploadReadDeadline(next)
}

func admissionLimit(next http.Handler, maxInflight int) http.Handler {
	return catalogPolicy().admissionLimit(next, maxInflight)
}

func maxRequestBodyBytes(r *http.Request) int64 { return catalogPolicy().maxRequestBodyBytes(r) }

func acceptsLargeBody(r *http.Request) bool { return catalogPolicy().acceptsLargeBody(r) }

func isUploadRoute(r *http.Request) bool { return catalogPolicy().isUploadRoute(r) }

// The seven upload routes left the URL tables for their registration sites.
// Without their declarations a request to one gets the server defaults, which
// is what would silently happen if a registration lost its options.
func TestUploadRoutePolicyComesFromTheRegistration(t *testing.T) {
	var none routePolicy
	for _, path := range []string{
		"/api/voice/profiles", "/api/voice/jobs", "/api/feedback", "/api/resume/parse",
		"/api/resumes", "/api/resumes/preview", "/api/admin/memory-scene-images",
	} {
		if jobsRouteUnlinked(path) {
			continue
		}
		req := httptest.NewRequest(http.MethodPost, path, nil)
		opts, declared := catalogPolicy().declared(req)
		if !declared || opts.Timeout <= defaultAPITimeout || opts.MaxBody <= defaultMaxRequestBodyBytes {
			t.Errorf("POST %s declares %v; want its own deadline and body cap at registration", path, opts)
		}
		if !catalogPolicy().isUploadRoute(req) || !catalogPolicy().acceptsLargeBody(req) {
			t.Errorf("POST %s is not admitted as an upload", path)
		}
		if got := none.maxRequestBodyBytes(req); got != defaultMaxRequestBodyBytes {
			t.Errorf("POST %s is still listed in the body cap table (%d)", path, got)
		}
		if none.isUploadRoute(req) {
			t.Errorf("POST %s is still listed in the upload table", path)
		}
	}
}

// A declared deadline that outlived the shutdown drain would be cut off by
// every deploy, and the upload budget is documented as the storage budget.
func TestDeclaredTimeoutsFitTheShutdownDrain(t *testing.T) {
	for _, route := range app.RouteInventory() {
		if route.Options.Timeout >= ShutdownDrainTimeout {
			t.Errorf("%s declares a %s deadline, past the %s shutdown drain",
				route.Pattern, route.Options.Timeout, ShutdownDrainTimeout)
		}
	}
	if httproute.UploadTimeout != storageRouteTimeout {
		t.Fatalf("httproute.UploadTimeout=%s, want the storage budget %s", httproute.UploadTimeout, storageRouteTimeout)
	}
}

// erpOwnedPrefix is served by the embedded ERP router on the outer mux, which
// keeps its own route table.
const erpOwnedPrefix = "/api/v1/"

// The timeout, admission, rate-limit and origin tables name routes by URL
// string. Each literal must still name a registered route: renaming a route
// without its literal would drop the route to the server defaults with no
// other failure.
func TestTransportPolicyLiteralsNameRegisteredRoutes(t *testing.T) {
	var literals []string
	for _, literal := range routetest.URLLiterals(t, "/api/",
		"server_timeouts.go", "server_admission.go", "server_cors.go", "origin.go") {
		if strings.HasPrefix(literal, erpOwnedPrefix) || jobsRouteUnlinked(literal) || literal == "/api/authoring/animations/" {
			continue
		}
		literals = append(literals, literal)
	}
	if len(literals) < 30 {
		t.Fatalf("read only %d /api/ literals from the tables; the scan, not the tables, is broken", len(literals))
	}
	for _, literal := range routetest.Unmatched(app.RouteInventory(), literals) {
		t.Errorf("%q matches no registered route: update or delete the literal, "+
			"or declare the policy at the route with httproute.With", literal)
	}
}
