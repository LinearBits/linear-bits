// Package httproute is the surface core modules register their HTTP routes on.
//
// A route used to be a bare mux.HandleFunc(pattern, handler), so what it needs
// from the server (a longer deadline, a larger body) lived in URL-string tables
// in the transport package, which a renamed route silently fell out of. A
// Registry keeps the registration next to its policy instead: it mounts each
// route on the ServeMux and records the owning module, the pattern and the
// options declared with it. The transport middlewares read that record (Index)
// and the route inventory is printed from it (WriteTable).
//
// Who may call a route is declared the same way (Access). The Registry wraps
// the handler of a route that declares a guarded level (Guest, User, Staff) in the guard the
// composition root supplies (SetAccessGuard), so the refusal no longer depends
// on the handler remembering its own check. The handler keeps that check: the
// guard is the coarse tier in front of it.
//
// What the caller's plan must grant is declared the same way (Entitlement), and
// a route that needs none says so (Free). The guard enforces a declared
// entitlement before the handler runs, so a paid route is paid because it says
// so where it is registered, not because its URL is on a list.
package httproute

import (
	"fmt"
	"io"
	"net/http"
	"runtime"
	"sort"
	"strings"
	"time"
)

// UploadTimeout is the deadline of a route that reads a multi-megabyte body.
// A route deadline starts before the body is read, so on the server's default
// a slow uplink answered 503 after the bytes had arrived. The server's
// shutdown drain has to outlast every declared Timeout.
const UploadTimeout = 75 * time.Second

// Router is what a module's Register function mounts its routes on.
// *http.ServeMux satisfies it, which is what a unit test passes; the
// composition root passes a Registry module, and a package may wrap one to
// guard every route it is handed (see jobhub).
type Router interface {
	HandleFunc(pattern string, handler func(http.ResponseWriter, *http.Request))
	Handle(pattern string, handler http.Handler)
}

// AccessLevel is who may call a route. The zero value declares nothing: the
// handler alone decides, as every route did before levels existed. An /api
// route that declares nothing is a defect (see the route access rule in
// internal/app), so a new route is closed by default rather than open by
// omission.
//
// The levels are ordered by what the Registry enforces ahead of the handler:
// Public and Delegated install no guard, Guest, User and Staff do.
type AccessLevel uint8

const (
	// AccessUndeclared is a route that said nothing about its callers.
	AccessUndeclared AccessLevel = iota
	// Public is a route that states it answers callers the surface it sits on
	// would otherwise refuse. No guard is installed for it.
	Public
	// Delegated is a route whose handler authenticates the caller itself
	// because no session decides it: a webhook verifies a signature, a share
	// link a token, an endpoint treats the session as optional. It is a
	// reviewed, named decision rather than an omission. No guard is installed.
	Delegated
	// Guest is a route any resolvable session may call, an anonymous guest's
	// included. The guard refuses a request with no valid session before the
	// handler runs.
	Guest
	// User is a route only a signed-in, non-anonymous account may call. The
	// guard refuses guests and requests with no valid session.
	User
	// Staff is a route only an account that may open the admin console may
	// call. Which console module the caller needs stays the handler's check.
	Staff
)

// Guarded reports whether the Registry wraps a route of this level in the
// access guard.
func (l AccessLevel) Guarded() bool { return l >= Guest }

func (l AccessLevel) String() string {
	switch l {
	case Public:
		return "public"
	case Delegated:
		return "delegated"
	case Guest:
		return "guest"
	case User:
		return "user"
	case Staff:
		return "staff"
	}
	return ""
}

// Options is the policy a route declares at registration. A zero field means
// the server default applies.
type Options struct {
	// Timeout is the route's deadline, counted from before the body is read.
	Timeout time.Duration
	// MaxBody caps the request body in bytes.
	MaxBody int64
	// Access is who may call the route.
	Access AccessLevel
	// Denied is the message the access guard refuses a signed-in caller below
	// Access with, where the package's own check words it differently from the
	// guard's default. It changes the wording, never the decision.
	Denied string
	// Entitlement is the plan entitlement (a billing flag key) the caller must
	// hold, or NoEntitlement for a route that states it needs none. Empty
	// declares nothing.
	Entitlement string
	// PaidOperation marks a route that declares an Entitlement as an operation
	// the paid plan keeps for itself, which the entitlement alone does not open,
	// and is the message the guard refuses everyone else with.
	PaidOperation string
	// Allowance is a usage limit whose Free amount stands in for the
	// Entitlement: the guard admits the caller and the handler meters the use.
	Allowance string
	// Waiver names the composition root's check that admits some requests to
	// a route that declares an Entitlement without it.
	Waiver string
}

// NoEntitlement is the Entitlement of a route that declared it needs none.
const NoEntitlement = "none"

// RequiresEntitlement reports whether the route declared an entitlement the
// caller must hold.
func (o Options) RequiresEntitlement() bool {
	return o.Entitlement != "" && o.Entitlement != NoEntitlement
}

// DeclaresEntitlement reports whether the route said what the caller's plan
// must grant, nothing included.
func (o Options) DeclaresEntitlement() bool { return o.Entitlement != "" }

// IsZero reports whether the route declared nothing.
func (o Options) IsZero() bool { return o == Options{} }

// fixedOnly reports whether the route declared an option the transport
// enforces by exact method and path, ahead of routing.
func (o Options) fixedOnly() bool { return o.Timeout > 0 || o.MaxBody > 0 }

func (o Options) String() string {
	var parts []string
	if o.Access != AccessUndeclared {
		parts = append(parts, "access="+o.Access.String())
	}
	if o.Entitlement != "" {
		parts = append(parts, "entitlement="+o.Entitlement)
	}
	if o.PaidOperation != "" {
		parts = append(parts, "paid")
	}
	if o.Allowance != "" {
		parts = append(parts, "allowance="+o.Allowance)
	}
	if o.Waiver != "" {
		parts = append(parts, "waiver="+o.Waiver)
	}
	if o.Timeout > 0 {
		parts = append(parts, "timeout="+o.Timeout.String())
	}
	if o.MaxBody > 0 {
		parts = append(parts, fmt.Sprintf("max-body=%d", o.MaxBody))
	}
	if len(parts) == 0 {
		return "-"
	}
	return strings.Join(parts, " ")
}

// Option declares one piece of a route's policy.
type Option func(*Options)

// Timeout gives the route its own deadline instead of the server default.
func Timeout(d time.Duration) Option {
	return func(o *Options) { o.Timeout = d }
}

// MaxBody lets the route read a body of up to n bytes.
func MaxBody(n int64) Option {
	return func(o *Options) { o.MaxBody = n }
}

// Access declares who may call the route:
//
//	admin := httproute.With(mux, httproute.Access(httproute.Staff))
//	admin.HandleFunc("GET /api/admin/things", h.handleListThings)
//
// Unlike Timeout and MaxBody it is enforced by wrapping the handler, so the
// pattern may carry wildcards.
func Access(level AccessLevel) Option {
	return func(o *Options) { o.Access = level }
}

// Denied words the guard's refusal of a signed-in caller below the declared
// level the way the package's own check words it.
func Denied(message string) Option {
	return func(o *Options) { o.Denied = message }
}

// Entitlement declares the plan entitlement (a billing flag key) the caller
// must hold:
//
//	saved := httproute.With(mux, httproute.Entitlement(entitlement.FlagPersonalization))
//	saved.HandleFunc("PUT /api/notes", h.handlePutNotes)
//
// Like Access it is enforced by wrapping the handler, so the pattern may carry
// wildcards.
func Entitlement(flag string) Option {
	return func(o *Options) { o.Entitlement = flag }
}

// Free declares that the route needs no plan entitlement: a choice made at
// registration, where a route that declares nothing is one nobody decided.
func Free() Option { return Entitlement(NoEntitlement) }

// PaidOperation declares that the route's Entitlement does not open it on its
// own: only the paid plan does, and everyone else is refused with message.
func PaidOperation(message string) Option {
	return func(o *Options) { o.PaidOperation = message }
}

// Allowance declares the usage limit whose Free amount admits a caller without
// the route's Entitlement; the handler meters what it admits.
func Allowance(meter string) Option {
	return func(o *Options) { o.Allowance = meter }
}

// Waiver names the composition root's check that admits some requests to the
// route without its Entitlement. A name the composition root does not know
// fails the registration.
func Waiver(name string) Option {
	return func(o *Options) { o.Waiver = name }
}

// OptionRouter is a Router that can carry options to the routes registered on
// it. A Router that wraps another implements it by wrapping With(inner, opts...)
// so the options reach the Registry; one that does not drops them.
type OptionRouter interface {
	Router
	WithRouteOptions(opts ...Option) Router
}

// With returns a Router whose registrations declare opts:
//
//	httproute.With(mux, httproute.Timeout(httproute.UploadTimeout), httproute.MaxBody(8<<20)).
//		HandleFunc("POST /api/things", h.handleUpload)
//
// Timeout and MaxBody are enforced by exact method and path, ahead of routing,
// so a pattern that declares either must be a fixed "METHOD /path"; a Registry
// panics on any other. On a bare *http.ServeMux there is nothing to record or
// enforce them and r is returned as is: a handler's own access check is the
// only one a unit test's mux runs.
func With(r Router, opts ...Option) Router {
	if carrier, ok := r.(OptionRouter); ok {
		return carrier.WithRouteOptions(opts...)
	}
	return r
}

// Route is one recorded registration.
type Route struct {
	// Module is the core or extension module that registered the route.
	Module string
	// Pattern is the ServeMux pattern as registered.
	Pattern string
	// Method and Path are Pattern's parts; Method is empty when the pattern
	// names none and so answers every method.
	Method  string
	Path    string
	Options Options
	// Guarded reports that the Registry wrapped the handler in the access
	// guard. A route that declares Staff or an entitlement and is not guarded
	// is refused by its handler alone.
	Guarded bool
	// SourceFile and SourceLine identify the registration when source tracking is enabled.
	SourceFile string
	SourceLine int
}

// AccessGuard returns the middleware that enforces what route declared, or nil
// to leave the route to its handler. It is asked once per route that declares a
// guarded level (Guest, User or Staff) or an entitlement, at registration.
type AccessGuard func(route Route) func(http.Handler) http.Handler

// Registry mounts routes on a ServeMux and records each one. Registration is
// not safe for concurrent use; it happens once, before the server starts.
type Registry struct {
	mux          *http.ServeMux
	guard        AccessGuard
	routes       []Route
	trackSources bool
}

// NewRegistry returns a Registry that mounts on mux.
func NewRegistry(mux *http.ServeMux) *Registry {
	return &Registry{mux: mux}
}

// SetAccessGuard installs the guard for routes registered from here on. This
// package cannot know what a session is, so the composition root supplies it.
// Without one no route is guarded, which Route.Guarded records.
func (g *Registry) SetAccessGuard(guard AccessGuard) { g.guard = guard }

// TrackSources records registration sites for source inventories.
func (g *Registry) TrackSources() { g.trackSources = true }

// Module returns the Router the named module registers on.
func (g *Registry) Module(name string) Router {
	return moduleRouter{registry: g, module: name}
}

// Routes returns the recorded registrations in registration order.
func (g *Registry) Routes() []Route {
	if g == nil {
		return nil
	}
	return append([]Route(nil), g.routes...)
}

func (g *Registry) describe(module, pattern string, opts Options) Route {
	method, path := splitPattern(pattern)
	if opts.fixedOnly() && !fixedRoute(method, path) {
		panic(fmt.Sprintf("httproute: %q declares route options, which need a fixed \"METHOD /path\" pattern", pattern))
	}
	if !opts.RequiresEntitlement() && (opts.PaidOperation != "" || opts.Allowance != "" || opts.Waiver != "") {
		panic(fmt.Sprintf("httproute: %q qualifies an entitlement it does not declare", pattern))
	}
	return Route{Module: module, Pattern: pattern, Method: method, Path: path, Options: opts}
}

// guardFor returns the access guard of route, or nil when it declared neither
// a guarded level nor an entitlement, or the composition root left it to
// its handler.
func (g *Registry) guardFor(route Route) func(http.Handler) http.Handler {
	if g.guard == nil || (!route.Options.Access.Guarded() && !route.Options.RequiresEntitlement()) {
		return nil
	}
	return g.guard(route)
}

type moduleRouter struct {
	registry *Registry
	module   string
	options  Options
}

func (m moduleRouter) HandleFunc(pattern string, handler func(http.ResponseWriter, *http.Request)) {
	route := m.registry.describe(m.module, pattern, m.options)
	if m.registry.trackSources {
		route.SourceFile, route.SourceLine = registrationSource()
	}
	if guard := m.registry.guardFor(route); guard != nil && handler != nil {
		route.Guarded = true
		m.registry.mux.Handle(pattern, guard(http.HandlerFunc(handler)))
	} else {
		m.registry.mux.HandleFunc(pattern, handler)
	}
	m.registry.routes = append(m.registry.routes, route)
}

func (m moduleRouter) Handle(pattern string, handler http.Handler) {
	route := m.registry.describe(m.module, pattern, m.options)
	if m.registry.trackSources {
		route.SourceFile, route.SourceLine = registrationSource()
	}
	if guard := m.registry.guardFor(route); guard != nil && handler != nil {
		route.Guarded = true
		handler = guard(handler)
	}
	m.registry.mux.Handle(pattern, handler)
	m.registry.routes = append(m.registry.routes, route)
}

func registrationSource() (string, int) {
	var calls [16]uintptr
	frames := runtime.CallersFrames(calls[:runtime.Callers(3, calls[:])])
	for frame, more := frames.Next(); ; frame, more = frames.Next() {
		if !strings.HasSuffix(frame.Function, ".HandleFunc") && !strings.HasSuffix(frame.Function, ".Handle") {
			return frame.File, frame.Line
		}
		if !more {
			return "", 0
		}
	}
}

func (m moduleRouter) WithRouteOptions(opts ...Option) Router {
	for _, opt := range opts {
		opt(&m.options)
	}
	return m
}

// splitPattern separates a ServeMux pattern ("[METHOD ][HOST]/[PATH]") into
// its method and the rest.
func splitPattern(pattern string) (method, path string) {
	if i := strings.IndexAny(pattern, " \t"); i >= 0 {
		return pattern[:i], strings.TrimLeft(pattern[i+1:], " \t")
	}
	return "", pattern
}

// fixedRoute reports whether a pattern matches exactly one method and path.
func fixedRoute(method, path string) bool {
	return method != "" && strings.HasPrefix(path, "/") && !strings.HasSuffix(path, "/") &&
		!strings.Contains(path, "{")
}

// Index answers what a request's route declared, by exact method and path.
type Index struct {
	fixed map[string]Options
}

// NewIndex indexes the routes that declared a deadline or a body cap, the
// options decided before the request reaches its handler.
func NewIndex(routes []Route) *Index {
	x := &Index{fixed: map[string]Options{}}
	for _, route := range routes {
		if route.Options.fixedOnly() && fixedRoute(route.Method, route.Path) {
			x.fixed[route.Method+" "+route.Path] = route.Options
		}
	}
	return x
}

// Lookup returns the options of the route registered for exactly method and
// path. A HEAD request is served by a GET route, so it reads that route's.
func (x *Index) Lookup(method, path string) (Options, bool) {
	if x == nil || len(x.fixed) == 0 {
		return Options{}, false
	}
	opts, ok := x.fixed[method+" "+path]
	if !ok && method == http.MethodHead {
		opts, ok = x.fixed[http.MethodGet+" "+path]
	}
	return opts, ok
}

// Lines renders routes as sorted "METHOD path  module  options" lines. A
// pattern without a method prints "*", a route without options "-". A route
// that declares a guarded level or an entitlement and was left to its handler
// prints it as "access=staff(handler)" or "entitlement=personalization(handler)".
func Lines(routes []Route) []string {
	lines := make([]string, 0, len(routes))
	sorted := append([]Route(nil), routes...)
	sort.SliceStable(sorted, func(i, j int) bool {
		if sorted[i].Path != sorted[j].Path {
			return sorted[i].Path < sorted[j].Path
		}
		return sorted[i].Method < sorted[j].Method
	})
	for _, route := range sorted {
		method := route.Method
		if method == "" {
			method = "*"
		}
		options := route.Options.String()
		if route.Options.Access.Guarded() && !route.Guarded {
			level := "access=" + route.Options.Access.String()
			options = strings.Replace(options, level, level+"(handler)", 1)
		}
		if route.Options.RequiresEntitlement() && !route.Guarded {
			flag := "entitlement=" + route.Options.Entitlement
			options = strings.Replace(options, flag, flag+"(handler)", 1)
		}
		lines = append(lines, fmt.Sprintf("%s %s  %s  %s", method, route.Path, route.Module, options))
	}
	return lines
}

// WriteTable prints Lines(routes), one per line.
func WriteTable(w io.Writer, routes []Route) error {
	for _, line := range Lines(routes) {
		if _, err := fmt.Fprintln(w, line); err != nil {
			return err
		}
	}
	return nil
}
