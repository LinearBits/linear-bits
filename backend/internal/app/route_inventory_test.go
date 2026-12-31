package app

import (
	"net/http"
	"testing"

	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

// The inventory is the catalog as Register mounts it: every route carries the
// module that registered it, and the modules are the catalog's.
func TestRouteInventoryAttributesEveryRouteToACoreModule(t *testing.T) {
	routes := RouteInventory()
	minRoutes := 400
	if !learnBuilt {
		minRoutes = 100
	}
	if jobcontract.HasProvider() {
		minRoutes = 1000
		if !learnBuilt {
			minRoutes = 500
		}
	}
	if len(routes) < minRoutes {
		t.Fatalf("inventory holds %d routes; expected at least %d", len(routes), minRoutes)
	}
	modules := map[string]bool{}
	for _, mod := range (&Service{}).coreModules() {
		modules[mod.name] = true
	}
	owned := map[string]int{}
	for _, route := range routes {
		if !modules[route.Module] {
			t.Errorf("%s is recorded under %q, which is not a core module", route.Pattern, route.Module)
		}
		owned[route.Module]++
	}
	expected := []string{"profiles", "admin", "resume", "voice-clone", "feedback", "erp", "extension-storage"}
	if learnBuilt {
		expected = append(expected, "learning")
	}
	if jobcontract.HasProvider() {
		expected = append(expected, "jobs")
	}
	for _, name := range expected {
		if owned[name] == 0 {
			t.Errorf("module %q has no routes in the inventory", name)
		}
	}
}

// An extension module registers on a private mux, so the registry sees it as
// the one prefix that mux is mounted under.
func TestRoutesRecordsAnExtensionModuleByItsPrefix(t *testing.T) {
	svc := &Service{modules: []Module{&stubModule{name: "notes"}}}
	svc.Register(http.NewServeMux())
	for _, route := range svc.Routes() {
		if route.Module == "notes" {
			if route.Pattern != ModuleRoutePrefix("notes") {
				t.Fatalf("extension recorded as %q, want its prefix %q", route.Pattern, ModuleRoutePrefix("notes"))
			}
			return
		}
	}
	t.Fatal("the extension module is missing from Routes")
}

// Options are looked up by method and path, and a HEAD request reads the GET
// route's. So a path registered twice for the same method, or for GET and HEAD
// separately, must declare the same options on both, or the policy a request
// gets would differ from the route that serves it.
func TestRoutesServingTheSameRequestDeclareTheSameOptions(t *testing.T) {
	byPath := map[string][]httproute.Route{}
	for _, route := range RouteInventory() {
		byPath[route.Path] = append(byPath[route.Path], route)
	}
	for _, routes := range byPath {
		for i, a := range routes {
			for _, b := range routes[i+1:] {
				if sameRequests(a.Method, b.Method) && a.Options != b.Options {
					t.Errorf("%q declares %v but %q declares %v", a.Pattern, a.Options, b.Pattern, b.Options)
				}
			}
		}
	}
}

func sameRequests(a, b string) bool {
	return a == b ||
		(a == http.MethodGet && b == http.MethodHead) || (a == http.MethodHead && b == http.MethodGet)
}
