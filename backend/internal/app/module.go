package app

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"regexp"
	"runtime/debug"
	"slices"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/erpbridge"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/observability"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
	"github.com/LinearBits/linear-bits/shared/extcontract"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// SessionResolver resolves the signed-in profile from an incoming HTTP request
// without coupling extension modules to the concrete *auth.Handler type.
type SessionResolver interface {
	ProfileFromRequest(ctx context.Context, r *http.Request) (*identitykit.Profile, int, string)
}

// WorkerRunner schedules a supervised background loop owned by the Service's
// graceful-shutdown budget and panic-recovery supervisor. Aliased (=) so
// internal/ext_* packages satisfy WorkerModule without importing package app.
type WorkerRunner = func(name string, fn func(ctx context.Context))

// Module is a self-contained HTTP feature module mounted on Service.
// Extension packages register a ModuleFactory via RegisterModuleFactory so new
// API routes and handlers can be added without editing service.go.
//
// Register receives the module's own ServeMux, which Service mounts under
// ModuleRoutePrefix(Name()). Patterns outside that prefix are never reached,
// so a module cannot shadow or collide with a core route.
type Module interface {
	Name() string
	Register(mux *http.ServeMux)
}

// ClosableModule is an optional interface for modules that hold background
// goroutines or resources needing cleanup when Service.Close runs.
type ClosableModule interface {
	Module
	Close() error
}

// WorkerSource declares background loops to the host: StartWorkers calls run
// once per loop. The host supervises each one (panic recovery with relaunch,
// the Service's shutdown budget) and stops it with its context. It is the one
// worker contract for both tiers: an extension module implements it through
// WorkerModule, a core subsystem's handler implements it directly (see
// coreModule.workerSources).
type WorkerSource interface {
	StartWorkers(ctx context.Context, run WorkerRunner)
}

// WorkerModule is an optional interface for modules that launch background
// loops tracked by Service.StartBackgroundWorkers and drained on Service.Close.
type WorkerModule interface {
	Module
	WorkerSource
}

// HealthModule is an optional interface for modules that report live subsystem
// health at GET /api/ext/<name>/_health, in /readyz?detail=1, and in
// Admin → Platform → Extensions.
type HealthModule interface {
	Module
	CheckHealth(ctx context.Context) error
}

// PrivacyModule is an optional interface for modules that own database tables
// holding profile IDs: its plan joins the account-data plan
// (internal/platform/privacy) when the module mounts, confined to the
// module's own schema-qualified ext_<module> tables and ext_<module> export keys.
type PrivacyModule interface {
	Module
	PrivacyPlan() privacy.Plan
}

// SearchableModule is an optional interface for modules contributing full-text
// hits into /api/search when active.
type SearchableModule interface {
	Module
	Search(ctx context.Context, viewerID, query string, limit int) ([]extcontract.SearchHit, error)
}

// NotifyModule is an optional interface for modules participating in the
// unified Notification Center (/api/notifications and /api/notifications/sources).
type NotifyModule interface {
	Module
	NotificationSpec() extcontract.NotificationSourceSpec
	SetNotifier(notifier extcontract.Notifier)
}

// ModuleDeps passes shared platform dependencies to registered module factories.
type ModuleDeps struct {
	DB       *database.DB
	Config   config.Config
	Auth     *auth.Handler
	Sessions SessionResolver
	Flags    *featureflags.Service
	Gate     featureflags.Gate
	Catalog  *entitlement.Engine
	ERP      *erpbridge.Handler
	// Events delivers core activity (domainevents.AccountCreated,
	// AttemptRecorded, ProblemVerified, LessonCompleted, CourseCompleted).
	// Subscribe from the factory; a nil bus ignores subscriptions.
	Events *domainevents.Bus
	// Enabled reports whether this module is switched on right now: its own
	// ModuleSpec.Flag and the switch of every module it requires, extension or
	// core. The host already answers the module's routes with 404 while it is
	// off; check Enabled in event handlers and worker loops. Never nil.
	Enabled func(ctx context.Context) bool
	// Required returns a mounted module named in this module's requirements, so
	// it can call that module in-process through an interface the required
	// module exports. It returns nil for any other name and for core modules.
	// Never nil.
	Required func(name string) Module
}

func alwaysEnabled(context.Context) bool { return true }

func noRequiredModule(string) Module { return nil }

func (d ModuleDeps) withDefaults() ModuleDeps {
	if d.Sessions == nil && d.Auth != nil {
		d.Sessions = d.Auth
	}
	if d.Gate == nil && d.Flags != nil {
		d.Gate = d.Flags
	}
	if d.Enabled == nil {
		d.Enabled = alwaysEnabled
	}
	if d.Required == nil {
		d.Required = noRequiredModule
	}
	return d
}

// EventDrainTimeout bounds how long Service.Close waits for queued events
// before closing modules.
const EventDrainTimeout = 5 * time.Second

// ModuleFactory builds a Module from shared platform dependencies. Returning
// (nil, nil) skips mounting the module (for example when an optional feature or
// credential is unconfigured).
type ModuleFactory func(deps ModuleDeps) (Module, error)

// ModuleSpec declares an extension module for RegisterModule.
type ModuleSpec struct {
	// Name is the module's URL segment under /api/ext/: lowercase letters,
	// digits, - or _. It must not be a core module name.
	Name string
	// Category groups the module in Admin → Platform → Extensions, such as
	// "Operations". Defaults to "General".
	Category string
	// Flag is the module switch, usually the module's own ext_* flag. While
	// it is off, or any module it requires is off, the host answers the
	// module's routes with 404 and ModuleDeps.Enabled reports false.
	Flag featureflags.Key
	// FlagDef optionally registers the module's ext_* flag automatically when
	// RegisterModule runs so a drop-in module declares its switch in one place.
	// If Flag is omitted, it defaults to FlagDef.Key.
	FlagDef *featureflags.Definition
	// Requires names the modules this one builds on: registered extension
	// modules or core modules from core_modules.go (for example "billing").
	Requires []string
	Factory  ModuleFactory
}

type moduleRegistration struct {
	name     string
	category string
	flag     featureflags.Key
	factory  ModuleFactory
	requires []string
}

// defaultModuleCategory is the catalog group of a module that names none.
const defaultModuleCategory = "General"

type extensionModuleRegistry struct {
	mu      sync.RWMutex
	entries map[string]moduleRegistration
}

var moduleRegistry = extensionModuleRegistry{entries: map[string]moduleRegistration{}}

// moduleNamePattern keeps every module name usable as one URL path segment.
var moduleNamePattern = regexp.MustCompile(`^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*$`)

// ModuleRoutePrefix is the only URL namespace a registered module serves.
func ModuleRoutePrefix(name string) string {
	return "/api/ext/" + name + "/"
}

// mountModule mounts mod with no switch; see mountGatedModule.
func mountModule(core httproute.Router, mod Module) {
	mountGatedModule(core, mod, nil)
}

// mountGatedModule registers mod on a private ServeMux and mounts it under the
// module's prefix on the core router, which records that prefix as the
// module's one route. HealthModule implementations also get a
// default GET /api/ext/<name>/_health probe unless they already registered one.
// While enabled reports false, every route but the health probe answers 404,
// so a switched-off module is absent rather than broken.
func mountGatedModule(core httproute.Router, mod Module, enabled func(context.Context) bool) {
	name := mod.Name()
	sub := http.NewServeMux()
	func() {
		defer func() {
			if v := recover(); v != nil {
				panic(fmt.Sprintf("app: module %q failed to register routes: %v", name, v))
			}
		}()
		mod.Register(sub)
	}()
	if healthMod, ok := mod.(HealthModule); ok {
		probePath := "/api/ext/" + name + "/_health"
		probeReq, _ := http.NewRequestWithContext(context.Background(), http.MethodGet, probePath, nil)
		if probeReq != nil {
			if _, pattern := sub.Handler(probeReq); pattern == "" {
				sub.HandleFunc("GET "+probePath, func(w http.ResponseWriter, r *http.Request) {
					type moduleHealthResponse struct {
						OK     bool   `json:"ok"`
						Module string `json:"module"`
						Error  string `json:"error,omitempty"`
					}
					if err := healthMod.CheckHealth(r.Context()); err != nil {
						slog.WarnContext(r.Context(), "app: module health check failed", "module", name, "error", err)
						httputil.WriteJSON(w, http.StatusServiceUnavailable, moduleHealthResponse{
							OK:     false,
							Module: name,
							Error:  "unavailable",
						})
						return
					}
					httputil.WriteJSON(w, http.StatusOK, moduleHealthResponse{
						OK:     true,
						Module: name,
					})
				})
			}
		}
	}
	handler := recoverModule(name, sub)
	if enabled != nil {
		healthPattern := "GET " + ModuleRoutePrefix(name) + "_health"
		inner := handler
		handler = http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if !isHealthProbe(sub, r, healthPattern) && !enabled(r.Context()) {
				httputil.WriteErrForRequest(w, r, http.StatusNotFound, "module_disabled", "module disabled")
				return
			}
			inner.ServeHTTP(w, r)
		})
	}
	core.Handle(ModuleRoutePrefix(name), handler)
}

// isHealthProbe reports whether r is a read of the module's health route. It
// asks the module's own mux which pattern serves r, so another method, an
// encoded path, or a module wildcard that happens to match "_health" is not
// mistaken for the probe and stays behind the switch.
func isHealthProbe(sub *http.ServeMux, r *http.Request, healthPattern string) bool {
	if (r.Method != http.MethodGet && r.Method != http.MethodHead) || !strings.HasSuffix(r.URL.Path, "/_health") {
		return false
	}
	_, pattern := sub.Handler(r)
	return pattern == healthPattern
}

type moduleResponseTracker struct {
	http.ResponseWriter
	wroteHeader bool
}

func (t *moduleResponseTracker) WriteHeader(code int) {
	t.wroteHeader = true
	t.ResponseWriter.WriteHeader(code)
}

func (t *moduleResponseTracker) Write(b []byte) (int, error) {
	t.wroteHeader = true
	return t.ResponseWriter.Write(b)
}

func (t *moduleResponseTracker) Unwrap() http.ResponseWriter { return t.ResponseWriter }

func recoverModule(name string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		tracker := &moduleResponseTracker{ResponseWriter: w}
		defer func() {
			v := recover()
			if v == nil {
				return
			}
			if err, ok := v.(error); ok && errors.Is(err, http.ErrAbortHandler) {
				panic(v)
			}
			slog.ErrorContext(r.Context(), "app: module handler panic", "module", name, "path", r.URL.Path, "panic", v, "stack", string(debug.Stack()))
			observability.CapturePanic(v, map[string]string{
				"source":      "module_panic",
				"module":      name,
				"http.route":  observability.RequestRoute(r),
				"http.method": r.Method,
			})
			if tracker.wroteHeader {
				panic(http.ErrAbortHandler)
			}
			httputil.WriteErrForRequest(w, r, http.StatusInternalServerError, "module_failed", "module failed")
		}()
		next.ServeHTTP(tracker, r)
	})
}

// RegisterModuleFactory registers a module with no switch or category; see
// RegisterModule.
func RegisterModuleFactory(name string, factory ModuleFactory, requires ...string) {
	RegisterModule(ModuleSpec{Name: name, Factory: factory, Requires: requires})
}

// RegisterModule registers an extension module for Service.Open. Call it from
// an init() in a drop-in file under internal/app.
//
// Requires works the way an ERP module builds on another. Open fails when a
// required name is neither a registered module nor a core module, when the
// requirements form a cycle, or when Flag is not a registered feature flag.
// Factories run after the factories of the modules they require; when a
// required module is not mounted (its factory returned nil, it was skipped
// itself, or a core subsystem is not configured), this factory never runs, so
// it cannot subscribe to events or start anything. Mounted extension modules
// start after, and close before, the extension modules they require.
func RegisterModule(spec ModuleSpec) {
	name := strings.TrimSpace(spec.Name)
	if !moduleNamePattern.MatchString(name) {
		panic(fmt.Sprintf("app.RegisterModule(%q): name must be lowercase letters, digits, - or _", spec.Name))
	}
	if spec.Factory == nil {
		panic(fmt.Sprintf("app.RegisterModule(%q): nil factory", name))
	}
	category := strings.TrimSpace(spec.Category)
	if category == "" {
		category = defaultModuleCategory
	}
	if len(category) > 40 {
		panic(fmt.Sprintf("app.RegisterModule(%q): category must be at most 40 characters", name))
	}
	for _, req := range spec.Requires {
		if !moduleNamePattern.MatchString(req) || req == name {
			panic(fmt.Sprintf("app.RegisterModule(%q): invalid requirement %q", name, req))
		}
	}
	flagKey := featureflags.Key(strings.TrimSpace(string(spec.Flag)))
	if spec.FlagDef != nil {
		featureflags.MustRegisterExtensionFlag(*spec.FlagDef)
		if flagKey == "" {
			flagKey = featureflags.Key(strings.TrimSpace(string(spec.FlagDef.Key)))
		}
	}
	moduleRegistry.mu.Lock()
	defer moduleRegistry.mu.Unlock()
	if _, exists := moduleRegistry.entries[name]; exists {
		panic(fmt.Sprintf("app.RegisterModule(%q): duplicate module registration", name))
	}
	moduleRegistry.entries[name] = moduleRegistration{
		name:     name,
		category: category,
		flag:     flagKey,
		factory:  spec.Factory,
		requires: slices.Clone(spec.Requires),
	}
}

func registeredModuleFactories() []moduleRegistration {
	moduleRegistry.mu.RLock()
	defer moduleRegistry.mu.RUnlock()
	names := make([]string, 0, len(moduleRegistry.entries))
	for name := range moduleRegistry.entries {
		names = append(names, name)
	}
	sort.Strings(names)
	out := make([]moduleRegistration, 0, len(names))
	for _, name := range names {
		out = append(out, moduleRegistry.entries[name])
	}
	return out
}

func registeredModule(name string) (moduleRegistration, bool) {
	moduleRegistry.mu.RLock()
	defer moduleRegistry.mu.RUnlock()
	reg, ok := moduleRegistry.entries[name]
	return reg, ok
}
