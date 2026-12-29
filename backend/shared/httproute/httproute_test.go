package httproute

import (
	"net/http"
	"net/http/httptest"
	"reflect"
	"sort"
	"strings"
	"testing"
	"time"
)

func ok(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusNoContent) }

func TestRegistryMountsAndRecordsEachRoute(t *testing.T) {
	mux := http.NewServeMux()
	registry := NewRegistry(mux)
	things := registry.Module("things")
	things.HandleFunc("GET /api/things", ok)
	With(things, Timeout(time.Minute), MaxBody(8<<20)).HandleFunc("POST /api/things", ok)
	things.HandleFunc("GET /api/things/{id}", ok)
	registry.Module("ext").Handle("/api/ext/notes/", http.HandlerFunc(ok))

	want := []Route{
		{Module: "things", Pattern: "GET /api/things", Method: "GET", Path: "/api/things"},
		{Module: "things", Pattern: "POST /api/things", Method: "POST", Path: "/api/things",
			Options: Options{Timeout: time.Minute, MaxBody: 8 << 20}},
		{Module: "things", Pattern: "GET /api/things/{id}", Method: "GET", Path: "/api/things/{id}"},
		{Module: "ext", Pattern: "/api/ext/notes/", Path: "/api/ext/notes/"},
	}
	if got := registry.Routes(); !reflect.DeepEqual(got, want) {
		t.Fatalf("routes = %+v\nwant %+v", got, want)
	}
	for _, target := range []struct{ method, path string }{
		{http.MethodGet, "/api/things"}, {http.MethodPost, "/api/things"},
		{http.MethodGet, "/api/things/7"}, {http.MethodPut, "/api/ext/notes/a"},
	} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(target.method, target.path, nil))
		if rec.Code != http.StatusNoContent {
			t.Errorf("%s %s answered %d; the registry did not mount it", target.method, target.path, rec.Code)
		}
	}
}

func TestOptionsDoNotLeakToLaterRegistrations(t *testing.T) {
	registry := NewRegistry(http.NewServeMux())
	mod := registry.Module("m")
	With(mod, MaxBody(1<<20)).HandleFunc("POST /api/a", ok)
	mod.HandleFunc("POST /api/b", ok)
	if got := registry.Routes()[1].Options; !got.IsZero() {
		t.Fatalf("POST /api/b inherited %v from the route before it", got)
	}
}

// guarded stands in for a package router that wraps every handler it is given.
type guarded struct{ next Router }

func (g guarded) HandleFunc(pattern string, handler func(http.ResponseWriter, *http.Request)) {
	g.next.HandleFunc(pattern, handler)
}
func (g guarded) Handle(pattern string, handler http.Handler) { g.next.Handle(pattern, handler) }
func (g guarded) WithRouteOptions(opts ...Option) Router {
	g.next = With(g.next, opts...)
	return g
}

func TestOptionsPassThroughAWrappingRouter(t *testing.T) {
	registry := NewRegistry(http.NewServeMux())
	With(guarded{next: registry.Module("jobs")}, Timeout(UploadTimeout)).HandleFunc("POST /api/resumes", ok)
	if got := registry.Routes()[0].Options.Timeout; got != UploadTimeout {
		t.Fatalf("timeout = %s; the wrapper dropped the declared option", got)
	}
}

func TestWithOnABareMuxStillRegisters(t *testing.T) {
	mux := http.NewServeMux()
	With(mux, MaxBody(1<<20)).HandleFunc("POST /api/a", ok)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/a", nil))
	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d", rec.Code)
	}
}

// Options are found by exact method and path before routing, so a pattern
// that matches more than one request cannot carry them.
func TestOptionsNeedAFixedPattern(t *testing.T) {
	for _, pattern := range []string{"POST /api/things/{id}", "/api/things", "POST /api/things/", "POST example.com/api/things"} {
		func() {
			defer func() {
				if recover() == nil {
					t.Errorf("%q accepted route options", pattern)
				}
			}()
			With(NewRegistry(http.NewServeMux()).Module("m"), MaxBody(1<<20)).HandleFunc(pattern, ok)
		}()
	}
}

func TestIndexLooksUpByExactMethodAndPath(t *testing.T) {
	registry := NewRegistry(http.NewServeMux())
	mod := registry.Module("m")
	With(mod, MaxBody(4<<20)).HandleFunc("POST /api/feedback", ok)
	With(mod, Timeout(time.Minute)).HandleFunc("GET /api/book.pdf", ok)
	mod.HandleFunc("GET /api/feedback", ok)
	index := NewIndex(registry.Routes())

	if opts, found := index.Lookup(http.MethodPost, "/api/feedback"); !found || opts.MaxBody != 4<<20 {
		t.Fatalf("POST /api/feedback = %v, %v", opts, found)
	}
	if opts, found := index.Lookup(http.MethodHead, "/api/book.pdf"); !found || opts.Timeout != time.Minute {
		t.Fatalf("HEAD is served by the GET route and should read its options; got %v, %v", opts, found)
	}
	for _, miss := range []struct{ method, path string }{
		{http.MethodGet, "/api/feedback"},
		{http.MethodPost, "/api/feedback/mine"},
		{http.MethodPost, "/api/feedback/"},
		{http.MethodPut, "/api/feedback"},
	} {
		if opts, found := index.Lookup(miss.method, miss.path); found {
			t.Errorf("%s %s read %v", miss.method, miss.path, opts)
		}
	}
	var none *Index
	if _, found := none.Lookup(http.MethodPost, "/api/feedback"); found {
		t.Fatal("a nil index answered")
	}
}

func TestLinesAreSortedByPathThenMethod(t *testing.T) {
	registry := NewRegistry(http.NewServeMux())
	registry.Module("b").HandleFunc("POST /api/b", ok)
	registry.Module("ext").Handle("/api/ext/notes/", http.HandlerFunc(ok))
	With(registry.Module("a"), Timeout(90*time.Second), MaxBody(1024)).HandleFunc("POST /api/a", ok)
	registry.Module("b").HandleFunc("GET /api/b", ok)
	want := []string{
		"POST /api/a  a  timeout=1m30s max-body=1024",
		"GET /api/b  b  -",
		"POST /api/b  b  -",
		"* /api/ext/notes/  ext  -",
	}
	if got := Lines(registry.Routes()); !reflect.DeepEqual(got, want) {
		t.Fatalf("lines = %q\nwant %q", got, want)
	}
}

// refuse stands in for the composition root's guard: it answers 403 itself
// unless the request carries the staff header.
func refuse(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Staff") == "" {
			w.WriteHeader(http.StatusForbidden)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func status(mux *http.ServeMux, method, path string, staff bool) int {
	r := httptest.NewRequest(method, path, nil)
	if staff {
		r.Header.Set("X-Staff", "1")
	}
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, r)
	return rec.Code
}

func TestRegistryGuardsARouteThatDeclaresStaff(t *testing.T) {
	mux := http.NewServeMux()
	registry := NewRegistry(mux)
	var asked []string
	registry.SetAccessGuard(func(route Route) func(http.Handler) http.Handler {
		asked = append(asked, route.Pattern)
		if route.Pattern == "GET /api/admin/left" {
			return nil
		}
		return refuse
	})
	mod := registry.Module("things")
	admin := With(mod, Access(Staff), Denied("things access required"))
	admin.HandleFunc("GET /api/admin/things/{id}", ok)
	admin.Handle("GET /api/admin/things", http.HandlerFunc(ok))
	admin.HandleFunc("GET /api/admin/left", ok)
	With(mod, Access(Public)).HandleFunc("GET /api/admin/probe", ok)
	mod.HandleFunc("GET /api/things", ok)

	if want := []string{"GET /api/admin/things/{id}", "GET /api/admin/things", "GET /api/admin/left"}; !reflect.DeepEqual(asked, want) {
		t.Fatalf("the guard was asked about %q, want only the routes above Public: %q", asked, want)
	}
	for _, c := range []struct {
		path          string
		member, staff int
	}{
		{"/api/admin/things/7", http.StatusForbidden, http.StatusNoContent},
		{"/api/admin/things", http.StatusForbidden, http.StatusNoContent},
		{"/api/admin/left", http.StatusNoContent, http.StatusNoContent},
		{"/api/admin/probe", http.StatusNoContent, http.StatusNoContent},
		{"/api/things", http.StatusNoContent, http.StatusNoContent},
	} {
		if got := status(mux, http.MethodGet, c.path, false); got != c.member {
			t.Errorf("%s without the staff header = %d, want %d", c.path, got, c.member)
		}
		if got := status(mux, http.MethodGet, c.path, true); got != c.staff {
			t.Errorf("%s with the staff header = %d, want %d", c.path, got, c.staff)
		}
	}

	routes := registry.Routes()
	declared := Options{Access: Staff, Denied: "things access required"}
	for i, want := range []Route{
		{Pattern: "GET /api/admin/things/{id}", Options: declared, Guarded: true},
		{Pattern: "GET /api/admin/things", Options: declared, Guarded: true},
		{Pattern: "GET /api/admin/left", Options: declared},
		{Pattern: "GET /api/admin/probe", Options: Options{Access: Public}},
		{Pattern: "GET /api/things"},
	} {
		got := routes[i]
		if got.Pattern != want.Pattern || got.Options != want.Options || got.Guarded != want.Guarded {
			t.Errorf("route %d = %+v, want pattern %q options %+v guarded %v", i, got, want.Pattern, want.Options, want.Guarded)
		}
	}
	wantLines := []string{
		"GET /api/admin/left  things  access=staff(handler)",
		"GET /api/admin/probe  things  access=public",
		"GET /api/admin/things  things  access=staff",
		"GET /api/admin/things/{id}  things  access=staff",
		"GET /api/things  things  -",
	}
	if got := Lines(routes); !reflect.DeepEqual(got, wantLines) {
		t.Fatalf("lines = %q\nwant %q", got, wantLines)
	}
}

// A Registry nobody gave a guard mounts the handler as it is and says so.
func TestRegistryWithoutAGuardRecordsTheRouteAsUnguarded(t *testing.T) {
	mux := http.NewServeMux()
	registry := NewRegistry(mux)
	With(registry.Module("things"), Access(Staff)).HandleFunc("GET /api/admin/things", ok)
	if got := status(mux, http.MethodGet, "/api/admin/things", false); got != http.StatusNoContent {
		t.Fatalf("status = %d", got)
	}
	if route := registry.Routes()[0]; route.Guarded || route.Options.Access != Staff {
		t.Fatalf("route = %+v, want access=staff recorded and not guarded", route)
	}
}

// Access is enforced around the handler, not by method and path ahead of
// routing, so it does not put a route in the transport's index and combines
// with the options that do.
func TestAccessIsNotATransportOption(t *testing.T) {
	registry := NewRegistry(http.NewServeMux())
	registry.SetAccessGuard(func(Route) func(http.Handler) http.Handler { return refuse })
	admin := With(registry.Module("things"), Access(Staff))
	admin.HandleFunc("GET /api/admin/things", ok)
	With(admin, MaxBody(4<<20)).HandleFunc("POST /api/admin/things", ok)
	index := NewIndex(registry.Routes())
	if opts, found := index.Lookup(http.MethodGet, "/api/admin/things"); found {
		t.Fatalf("a route that declared only its access is indexed: %v", opts)
	}
	opts, found := index.Lookup(http.MethodPost, "/api/admin/things")
	if !found || opts.MaxBody != 4<<20 || opts.Access != Staff {
		t.Fatalf("POST /api/admin/things = %v, %v; want its body cap and the access it inherited", opts, found)
	}
	if upload := registry.Routes()[1]; !upload.Guarded {
		t.Fatal("the route that added a body cap lost its guard")
	}
}

// An entitlement is enforced the way Access is: the guard is asked about the
// route at registration and wraps its handler. A route that declared Free is
// not asked about, and says what it declared.
func TestRegistryGuardsARouteThatDeclaresAnEntitlement(t *testing.T) {
	mux := http.NewServeMux()
	registry := NewRegistry(mux)
	var asked []string
	registry.SetAccessGuard(func(route Route) func(http.Handler) http.Handler {
		asked = append(asked, route.Pattern)
		if route.Pattern == "PUT /api/left" {
			return nil
		}
		return refuse
	})
	mod := registry.Module("things")
	saved := With(mod, Entitlement("saved"))
	saved.HandleFunc("PUT /api/things/{id}", ok)
	saved.HandleFunc("PUT /api/left", ok)
	With(saved, PaidOperation("paid only"), Allowance("claims"), Waiver("free-keys")).HandleFunc("POST /api/things", ok)
	With(saved, Free()).HandleFunc("DELETE /api/things/{id}", ok)
	With(mod, Free()).HandleFunc("GET /api/things", ok)
	mod.HandleFunc("GET /api/undeclared", ok)

	if want := []string{"PUT /api/things/{id}", "PUT /api/left", "POST /api/things"}; !reflect.DeepEqual(asked, want) {
		t.Fatalf("the guard was asked about %q, want only the routes that require an entitlement: %q", asked, want)
	}
	for _, c := range []struct {
		method, path string
		member       int
	}{
		{http.MethodPut, "/api/things/7", http.StatusForbidden},
		{http.MethodPost, "/api/things", http.StatusForbidden},
		{http.MethodDelete, "/api/things/7", http.StatusNoContent},
		{http.MethodGet, "/api/things", http.StatusNoContent},
		{http.MethodPut, "/api/left", http.StatusNoContent},
	} {
		if got := status(mux, c.method, c.path, false); got != c.member {
			t.Errorf("%s %s = %d, want %d", c.method, c.path, got, c.member)
		}
	}
	wantLines := []string{
		"PUT /api/left  things  entitlement=saved(handler)",
		"GET /api/things  things  entitlement=none",
		"POST /api/things  things  entitlement=saved paid allowance=claims waiver=free-keys",
		"DELETE /api/things/{id}  things  entitlement=none",
		"PUT /api/things/{id}  things  entitlement=saved",
		"GET /api/undeclared  things  -",
	}
	if got := Lines(registry.Routes()); !reflect.DeepEqual(got, wantLines) {
		t.Fatalf("lines = %q\nwant %q", got, wantLines)
	}
	for _, route := range registry.Routes() {
		declares := route.Pattern != "GET /api/undeclared"
		requires := strings.HasPrefix(route.Pattern, "PUT") || route.Pattern == "POST /api/things"
		if route.Options.DeclaresEntitlement() != declares || route.Options.RequiresEntitlement() != requires {
			t.Errorf("%s: declares=%t requires=%t", route.Pattern,
				route.Options.DeclaresEntitlement(), route.Options.RequiresEntitlement())
		}
	}
}

// What qualifies an entitlement means nothing on a route that requires none.
func TestEntitlementQualifiersNeedAnEntitlement(t *testing.T) {
	for name, opt := range map[string]Option{
		"paid operation": PaidOperation("paid only"),
		"allowance":      Allowance("claims"),
		"waiver":         Waiver("free-keys"),
	} {
		for _, base := range []Option{nil, Free()} {
			func() {
				defer func() {
					if recover() == nil {
						t.Errorf("%s without a required entitlement registered", name)
					}
				}()
				opts := []Option{opt}
				if base != nil {
					opts = append([]Option{base}, opts...)
				}
				With(NewRegistry(http.NewServeMux()).Module("things"), opts...).HandleFunc("POST /api/things", ok)
			}()
		}
	}
}

func TestOnlyGuardedLevelsAreAskedOfTheGuard(t *testing.T) {
	for level, want := range map[AccessLevel]bool{
		AccessUndeclared: false, Public: false, Delegated: false, Guest: true, User: true, Staff: true,
	} {
		if got := level.Guarded(); got != want {
			t.Errorf("%q.Guarded() = %v, want %v", level.String(), got, want)
		}
	}
	registry := NewRegistry(http.NewServeMux())
	var asked []string
	registry.SetAccessGuard(func(route Route) func(http.Handler) http.Handler {
		asked = append(asked, route.Pattern)
		return refuse
	})
	mod := registry.Module("things")
	for name, level := range map[string]AccessLevel{"public": Public, "delegated": Delegated, "guest": Guest, "user": User} {
		With(mod, Access(level)).HandleFunc("GET /api/"+name, ok)
	}
	sort.Strings(asked)
	if want := []string{"GET /api/guest", "GET /api/user"}; !reflect.DeepEqual(asked, want) {
		t.Fatalf("the guard was asked about %q, want %q", asked, want)
	}
}
