package app

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"reflect"
	"regexp"
	"sort"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/admin/engagement"
	"github.com/LinearBits/linear-bits/internal/domains/admin/youtubestudio"
	"github.com/LinearBits/linear-bits/internal/domains/career/calendly"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/erpbridge"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/feedback"
	"github.com/LinearBits/linear-bits/internal/domains/identity/people"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

// publicAdminRoutes lists the /api/admin routes that declare httproute.Public,
// with the reason a caller without a console role may reach them. None does
// today: even the access probes answer staff only.
var publicAdminRoutes = map[string]string{}

func isAdminRoute(route httproute.Route) bool {
	for _, prefix := range []string{"/api/admin", "/api/billing/admin", "/api/erp/admin", "/api/jobs/admin"} {
		if route.Path == prefix || strings.HasPrefix(route.Path, prefix+"/") {
			return true
		}
	}
	return false
}

// adminAccessViolations is the rule every registered route is held to: a
// console route declares who may call it, Public only by name, and Staff
// behind the guard unless it is a named exception. A route outside the console
// that declares Staff was handed the console's router by mistake and would
// refuse the members it serves. Outside the console a route may declare any
// other level; TestEveryAPIRouteDeclaresItsAccess holds that half.
func adminAccessViolations(routes []httproute.Route) []string {
	var out []string
	for _, route := range routes {
		access := route.Options.Access
		if !isAdminRoute(route) {
			if access == httproute.Staff {
				out = append(out, fmt.Sprintf("%s declares access=%s outside /api/admin", route.Pattern, access))
			}
			continue
		}
		switch access {
		case httproute.AccessUndeclared:
			out = append(out, fmt.Sprintf(
				"%s declares no access level; register it on httproute.With(mux, httproute.Access(httproute.Staff))",
				route.Pattern))
		case httproute.Public:
			if _, ok := publicAdminRoutes[route.Pattern]; !ok {
				out = append(out, fmt.Sprintf("%s declares access=public without an entry in publicAdminRoutes", route.Pattern))
			}
		case httproute.Staff:
			if !route.Guarded {
				out = append(out, fmt.Sprintf("%s declares access=staff but is mounted without the guard", route.Pattern))
			}
		default:
			out = append(out, fmt.Sprintf("%s declares access=%s on a console route; console routes are staff", route.Pattern, access))
		}
	}
	return out
}

func TestEveryAdminRouteDeclaresItsAccess(t *testing.T) {
	routes := RouteInventory()
	byPattern := map[string]httproute.Route{}
	adminRoutes := 0
	for _, route := range routes {
		byPattern[route.Pattern] = route
		if isAdminRoute(route) {
			adminRoutes++
		}
	}
	minAdminRoutes := 200
	if !learnBuilt {
		minAdminRoutes = 50
	}
	if adminRoutes < minAdminRoutes {
		t.Fatalf("inventory holds %d /api/admin routes; expected at least %d", adminRoutes, minAdminRoutes)
	}
	for _, violation := range adminAccessViolations(routes) {
		t.Error(violation)
	}
	for pattern := range publicAdminRoutes {
		if route, ok := byPattern[pattern]; !ok || route.Options.Access != httproute.Public {
			t.Errorf("publicAdminRoutes lists %q, which is not a registered route declaring access=public", pattern)
		}
	}
	for pattern := range guardAnswersFirst {
		if !learnBuilt && isLearnGuardWaiverRoute(pattern) {
			continue
		}
		if route, ok := byPattern[pattern]; !ok || route.Options.Access != httproute.Staff {
			t.Errorf("guardAnswersFirst lists %q, which is not a registered route declaring access=staff", pattern)
		}
	}
}

func isLearnGuardWaiverRoute(pattern string) bool {
	return strings.Contains(pattern, "/api/admin/memory-room") ||
		strings.Contains(pattern, "/api/admin/memory-scene") ||
		strings.Contains(pattern, "/api/admin/content/metadata") ||
		strings.Contains(pattern, "/api/admin/problems/")
}

// A route added under /api/admin without a declaration, or declared Public
// without a named reason, is what the rule exists to catch.
func TestAnUndeclaredAdminRouteFailsTheAccessRule(t *testing.T) {
	registry := httproute.NewRegistry(http.NewServeMux())
	registry.SetAccessGuard(accessGuard(&accessTestAuth{}, nil))
	mod := registry.Module("things")
	ok := func(http.ResponseWriter, *http.Request) {}
	mod.HandleFunc("GET /api/admin/x", ok)
	httproute.With(mod, httproute.Access(httproute.Public)).HandleFunc("GET /api/admin/x/probe", ok)
	staff := httproute.With(mod, httproute.Access(httproute.Staff))
	staff.HandleFunc("GET /api/admin/x/{id}", ok)
	staff.HandleFunc("GET /api/things", ok)
	mod.HandleFunc("GET /api/things/{id}", ok)

	got := adminAccessViolations(registry.Routes())
	want := []string{
		"GET /api/admin/x declares no access level; register it on httproute.With(mux, httproute.Access(httproute.Staff))",
		"GET /api/admin/x/probe declares access=public without an entry in publicAdminRoutes",
		"GET /api/things declares access=staff outside /api/admin",
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("violations = %q\nwant %q", got, want)
	}

	unguarded := httproute.NewRegistry(http.NewServeMux())
	httproute.With(unguarded.Module("things"), httproute.Access(httproute.Staff)).HandleFunc("GET /api/admin/x", ok)
	got = adminAccessViolations(unguarded.Routes())
	want = []string{"GET /api/admin/x declares access=staff but is mounted without the guard"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("a registry without a guard: violations = %q\nwant %q", got, want)
	}
}

// accessTestAuth answers as one caller at a time. It satisfies every
// package's authenticator, the console's included.
type accessTestAuth struct {
	profile *identitykit.Profile
	code    int
	msg     string
}

func (a *accessTestAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	if a.profile == nil {
		return nil, a.code, a.msg
	}
	p := *a.profile
	return &p, 0, ""
}

func (a *accessTestAuth) StartImpersonation(context.Context, string) error { return nil }

func (a *accessTestAuth) IsImpersonating(context.Context) bool { return false }

type accessCaller struct {
	name string
	auth accessTestAuth
	// refusal is the message the guard answers with; "" means the route's own
	// wording for a signed-in caller without a console role.
	status  int
	refusal string
}

// refusedCallers are turned away by the guard. Suspension and a revoked
// session are the authenticator's verdicts, which it reports for a staff
// account as for any other, so the profile never reaches the role check.
var refusedCallers = []accessCaller{
	{name: "anonymous", auth: accessTestAuth{code: http.StatusUnauthorized, msg: "missing session"},
		status: http.StatusUnauthorized, refusal: "missing session"},
	{name: "guest", auth: accessTestAuth{profile: &identitykit.Profile{ID: "guest", IsAnonymous: true}},
		status: http.StatusUnauthorized, refusal: "sign in required"},
	{name: "member", auth: accessTestAuth{profile: &identitykit.Profile{ID: "member", Email: "member@example.com"}},
		status: http.StatusForbidden},
	{name: "suspended staff", auth: accessTestAuth{code: http.StatusForbidden, msg: "account suspended"},
		status: http.StatusForbidden, refusal: "account suspended"},
	{name: "revoked session", auth: accessTestAuth{code: http.StatusUnauthorized, msg: "session revoked"},
		status: http.StatusUnauthorized, refusal: "session revoked"},
}

// staffCallers hold a console role. Support, editor and an admin whose grid
// is empty reach no module the handler would not check for; they pass the
// guard because the handler, not the guard, owns that question.
var staffCallers = []accessCaller{
	{name: "owner", auth: accessTestAuth{profile: &identitykit.Profile{ID: "owner", AdminRole: identitykit.RoleOwner}}},
	{name: "admin with an empty grid", auth: accessTestAuth{profile: &identitykit.Profile{ID: "admin", AdminRole: identitykit.RoleAdmin}}},
	{name: "support", auth: accessTestAuth{profile: &identitykit.Profile{ID: "support", AdminRole: identitykit.RoleSupport}}},
	{name: "editor", auth: accessTestAuth{profile: &identitykit.Profile{ID: "editor", AdminRole: identitykit.RoleEditor}}},
}

var routeWildcard = regexp.MustCompile(`\{[^}]*\}`)

// adminRequest is a request the route's pattern matches. Every wildcard is
// filled with "x", which is no resource, id or uuid, so a handler that
// validates one ahead of its access check answers differently from the guard.
func adminRequest(route httproute.Route) *http.Request {
	return adminRequestFor(route, "x")
}

// knownAdminResource is a resource the generic console routes serve. A request
// for it gets past the name lookup those handlers run first, so what answers a
// refused caller is the access check and not the 404 for an unknown name.
const knownAdminResource = "interview_sessions"

func adminRequestFor(route httproute.Route, resource string) *http.Request {
	method := route.Method
	if method == "" {
		method = http.MethodGet
	}
	path := strings.ReplaceAll(route.Path, "{resource}", resource)
	return httptest.NewRequest(method, routeWildcard.ReplaceAllString(path, "x"), nil)
}

type answer struct {
	status int
	header http.Header
	body   string
}

func (a answer) String() string {
	keys := make([]string, 0, len(a.header))
	for key, values := range a.header {
		keys = append(keys, key+"="+strings.Join(values, ","))
	}
	sort.Strings(keys)
	return fmt.Sprintf("%d %s [%s]", a.status, strings.TrimSpace(a.body), strings.Join(keys, "; "))
}

func serve(handler http.Handler, r *http.Request) (got answer, panicked any) {
	rec := httptest.NewRecorder()
	defer func() {
		panicked = recover()
		got = answer{status: rec.Code, header: rec.Header(), body: rec.Body.String()}
	}()
	handler.ServeHTTP(rec, r)
	return
}

func refusalOf(caller accessCaller, route httproute.Route) answer {
	message := caller.refusal
	if message == "" {
		message = route.Options.Denied
	}
	if message == "" {
		message = staffDenied
	}
	body, err := json.Marshal(httputil.NewProblem(nil, caller.status, httputil.DefaultCodeForStatus(caller.status), message))
	if err != nil {
		panic(err)
	}
	return answer{
		status: caller.status,
		header: http.Header{"Content-Type": {httputil.ContentTypeProblemJSON}},
		body:   string(body) + "\n",
	}
}

// The whole catalog is mounted behind the real guard, with a sentinel in
// place of each guarded handler: a caller without a console role is answered
// by the guard and the handler never runs, and every console role reaches it.
func TestStaffGuardRefusesNonStaffBeforeTheHandler(t *testing.T) {
	auth := &accessTestAuth{}
	reached := false
	sentinel := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		reached = true
		w.WriteHeader(http.StatusNoContent)
	})
	realGuard := accessGuard(auth, nil)
	svc := inventoryService()
	mux := http.NewServeMux()
	svc.register(mux, func(route httproute.Route) func(http.Handler) http.Handler {
		guard := realGuard(route)
		if guard == nil {
			return nil
		}
		return func(http.Handler) http.Handler { return guard(sentinel) }
	})

	guarded := 0
	for _, route := range svc.Routes() {
		if !isAdminRoute(route) {
			continue
		}
		if !route.Guarded {
			t.Errorf("%s is mounted without the guard", route.Pattern)
			continue
		}
		guarded++
		for _, caller := range refusedCallers {
			*auth, reached = caller.auth, false
			got, panicked := serve(mux, adminRequest(route))
			if panicked != nil {
				t.Fatalf("%s as %s panicked: %v", route.Pattern, caller.name, panicked)
			}
			if reached {
				t.Errorf("%s ran its handler for %s", route.Pattern, caller.name)
			}
			if want := refusalOf(caller, route); !reflect.DeepEqual(got, want) {
				t.Errorf("%s as %s = %s, want %s", route.Pattern, caller.name, got, want)
			}
		}
		for _, caller := range staffCallers {
			*auth, reached = caller.auth, false
			got, panicked := serve(mux, adminRequest(route))
			if panicked != nil {
				t.Fatalf("%s as %s panicked: %v", route.Pattern, caller.name, panicked)
			}
			if !reached || got.status != http.StatusNoContent {
				t.Errorf("%s did not reach its handler for %s: %s", route.Pattern, caller.name, got)
			}
		}
	}
	if guarded < 200 {
		t.Fatalf("walked %d guarded console routes; the walk is not reaching the catalog", guarded)
	}
}

type everyFlag bool

func (on everyFlag) FeatureEnabled(context.Context, featureflags.Key) bool { return bool(on) }

// consoleHandlers mounts the catalog without any guard, with the handler of
// every package that owns a console route built on auth and nothing else, so a
// request shows what the handler itself answers a caller it refuses. A package
// that starts registering under /api/admin has to be built here too.
func consoleHandlers(auth *accessTestAuth, flags featureflags.Gate) (*http.ServeMux, []httproute.Route) {
	svc := inventoryService()
	svc.platform = admin.NewHandler(nil, nil, nil, nil, auth)
	svc.billing = billing.NewHandler(nil, auth, config.Config{}, billing.WithFeatureGate(flags))
	svc.enterprise = billing.NewCompanyPlans(svc.billing, nil)
	svc.erp = erpbridge.NewHandlerWithRepo(nil, nil, auth, erpbridge.WithFeatureGate(flags))
	if jobcontract.HasProvider() {
		if rt, err := jobcontract.Open(jobcontract.Deps{Auth: newJobsAuthAdapter(auth)}, jobcontract.Config{HostManagedMCP: true}); err == nil {
			svc.jobs = newJobsBridge(rt, flags)
		}
	}
	svc.engagement = engagement.NewHandler(nil, auth)
	svc.youtubeStudio = youtubestudio.NewHandler(nil, nil, auth)
	svc.feedback = feedback.NewHandler(nil, auth, nil, feedback.WithFeatureGate(flags))
	initConsoleLearnHandlers(svc, auth, flags)
	svc.calendly = calendly.NewHandler(nil, auth, nil, nil, calendly.WithFeatureGate(flags))
	svc.people = people.NewHandler(nil, auth)
	for _, handler := range svc.featureGatedHandlers() {
		handler.SetFeatureGate(flags)
	}
	mux := http.NewServeMux()
	svc.register(mux, nil)
	return mux, svc.Routes()
}

var flagStates = []struct {
	name  string
	flags featureflags.Gate
}{
	{"every flag on", everyFlag(true)},
	{"every flag off", everyFlag(false)},
}

// The guard is defence in depth, not the only check: with no guard mounted,
// every console handler still turns away each caller the guard would, whatever
// the release flags say.
func TestEveryAdminHandlerRefusesNonStaffItself(t *testing.T) {
	auth := &accessTestAuth{}
	for _, state := range flagStates {
		mux, routes := consoleHandlers(auth, state.flags)
		walked := 0
		for _, route := range routes {
			if !isAdminRoute(route) {
				continue
			}
			walked++
			for _, caller := range refusedCallers {
				*auth = caller.auth
				got, panicked := serve(mux, adminRequest(route))
				if panicked != nil {
					t.Errorf("%s as %s with %s panicked before refusing: %v", route.Pattern, caller.name, state.name, panicked)
					continue
				}
				if got.status < 400 {
					t.Errorf("%s answered %s with %s: %s", route.Pattern, caller.name, state.name, got)
				}
				if !strings.Contains(route.Path, "{resource}") {
					continue
				}
				got, panicked = serve(mux, adminRequestFor(route, knownAdminResource))
				if panicked != nil {
					t.Errorf("%s for a known resource as %s with %s panicked before refusing: %v", route.Pattern, caller.name, state.name, panicked)
					continue
				}
				if got.status != http.StatusUnauthorized && got.status != http.StatusForbidden {
					t.Errorf("%s for a known resource answered %s with %s: %s; want its access check's 401 or 403",
						route.Pattern, caller.name, state.name, got)
				}
			}
		}
		if walked < 200 {
			t.Fatalf("walked %d console routes with %s", walked, state.name)
		}
	}
}

func TestJobsGuardPreservesUploadOptionsAndEnforcesStaff(t *testing.T) {
	registry := httproute.NewRegistry(http.NewServeMux())
	router := wrapJobsAdminRouter(registry.Module("jobs"))
	uploads := httproute.With(router, httproute.MaxBody(25<<20), httproute.Access(httproute.Public))
	uploads.HandleFunc("POST /api/resumes", http.NotFound)
	uploads.Handle("POST /api/jobs/admin/import", http.NotFoundHandler())
	routes := registry.Routes()
	if len(routes) != 2 {
		t.Fatalf("registered %d routes, want 2", len(routes))
	}
	for _, route := range routes {
		want := httproute.Public
		if route.Path == "/api/jobs/admin/import" {
			want = httproute.Staff
		}
		if route.Options.MaxBody != 25<<20 || route.Options.Access != want {
			t.Errorf("%s options = %v, want 25 MiB and %v", route.Pattern, route.Options, want)
		}
	}
}

// Mounting the guard changes what a refused caller is told only on the routes
// guardAnswersFirst names, whose handlers answer something ahead of their
// access check. On every other route the guard's refusal is the handler's own,
// byte for byte, with the release flags on and off. An entry whose handler has
// come to answer what the guard answers is stale.
func TestStaffGuardAnswersWhatTheHandlerAnswers(t *testing.T) {
	auth := &accessTestAuth{}
	unreachable := http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		panic("the guard admitted a caller it refuses")
	})
	differs := map[string]bool{}
	var console []httproute.Route
	for _, state := range flagStates {
		mux, routes := consoleHandlers(auth, state.flags)
		console = console[:0]
		for _, route := range routes {
			if !isAdminRoute(route) {
				continue
			}
			console = append(console, route)
			_, exempt := guardAnswersFirst[route.Pattern]
			// The embedded Jobs subsystem evaluates its feature-flag kill switch
			// ahead of per-handler auth; when the jobs flag is off, the staff
			// guard intentionally answers 401/403 before that 503.
			jobsKillSwitch := state.name == "every flag off" && isJobsAdminPattern(route.Pattern)
			guard := staffGuard(auth, route.Options.Denied)(unreachable)
			for _, caller := range refusedCallers {
				*auth = caller.auth
				own, panicked := serve(mux, adminRequest(route))
				if panicked != nil {
					t.Fatalf("%s as %s with %s panicked: %v", route.Pattern, caller.name, state.name, panicked)
				}
				guarded, panicked := serve(guard, adminRequest(route))
				if panicked != nil {
					t.Fatalf("%s as %s: %v", route.Pattern, caller.name, panicked)
				}
				if reflect.DeepEqual(own, guarded) {
					continue
				}
				differs[route.Pattern] = true
				if !exempt && !jobsKillSwitch {
					t.Errorf("%s as %s with %s: the handler answers %s, the guard %s",
						route.Pattern, caller.name, state.name, own, guarded)
				}
			}
		}
	}
	for _, route := range console {
		if _, exempt := guardAnswersFirst[route.Pattern]; exempt && !differs[route.Pattern] {
			t.Errorf("%s is in guardAnswersFirst, but the guard answers exactly what its handler does; remove the entry",
				route.Pattern)
		}
	}
}
