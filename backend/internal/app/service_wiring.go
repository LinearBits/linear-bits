package app

import (
	"context"
	"net/http"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
	"github.com/LinearBits/linear-bits/internal/platform/observability"
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

type openConfig struct {
	collabRelayRevokeURL func() string
	mediaStore           storage.Storage
}

// OpenOption supplies host-owned transport dependencies to Open at construction time.
type OpenOption func(*openConfig)

// WithCollabRelayRevokeURL tells the collab handler where the embedded relay
// listens so a revocation reaches live connections immediately.
func WithCollabRelayRevokeURL(url func() string) OpenOption {
	return func(c *openConfig) { c.collabRelayRevokeURL = url }
}

// WithMediaStorage wires the shared media store into lesson media uploads and
// Jobs résumé original storage.
func WithMediaStorage(store storage.Storage) OpenOption {
	return func(c *openConfig) { c.mediaStore = store }
}

// Register mounts every core module from the catalog on mux, followed by the
// isolated /api/ext/* extension modules, and records each route with the
// module that owns it and the options it declared (Routes). A route that
// declared an access level or an entitlement is mounted behind the guard for
// it (accessGuard).
func (s *Service) Register(mux *http.ServeMux) {
	s.register(mux, serviceGuard(s))
}

func (s *Service) register(mux *http.ServeMux, guard httproute.AccessGuard) {
	registry := httproute.NewRegistry(mux)
	registry.SetAccessGuard(guard)
	s.mountRoutes(registry)
}

func (s *Service) mountRoutes(registry *httproute.Registry) {
	for _, mod := range s.coreModules() {
		if mod.optional && !mod.built() {
			continue
		}
		mod.routes.Register(registry.Module(mod.name))
	}
	for _, mod := range s.modules {
		mountGatedModule(registry.Module(mod.Name()), mod, s.moduleGates[mod.Name()])
	}
	s.routes = registry
}

// Routes returns the route table the last Register call recorded, in
// registration order: one entry per core route, and one per extension module
// for the /api/ext/<name>/ prefix its private mux is mounted under.
func (s *Service) Routes() []httproute.Route {
	if s == nil {
		return nil
	}
	return s.routes.Routes()
}

// SessionMiddleware wraps API routes with session loading. What a route's
// caller must be entitled to is enforced on the route itself (Register).
func (s *Service) SessionMiddleware(next http.Handler) http.Handler {
	if s == nil || s.auth == nil {
		return next
	}
	return s.auth.SessionMiddleware(next)
}

// SessionContextMiddleware loads the session into context without wrapping the
// ResponseWriter (safe for WebSocket upgrades).
func (s *Service) SessionContextMiddleware(next http.Handler) http.Handler {
	if s == nil || s.auth == nil {
		return next
	}
	return s.auth.SessionContextMiddleware(next)
}

// ProfileFromRequest resolves the signed-in profile from the request session.
func (s *Service) ProfileFromRequest(ctx context.Context, r *http.Request) (*identitykit.Profile, int, string) {
	if s == nil || s.auth == nil {
		return nil, http.StatusUnauthorized, "missing session"
	}
	return s.auth.ProfileFromRequest(ctx, r)
}

// MountERPHTTP mounts the embedded Linear ERP chi router (/api/v1/*,
// /api/platform/*, /openapi.json, /docs, /workerz, /startupz, /metrics) directly on the
// outer HTTP mux so ERP WebSocket upgrades and CORS/auth stay native. Without
// a runtime the ERP API prefixes answer 503 erp_not_mounted.
func (s *Service) MountERPHTTP(outer *http.ServeMux) {
	if s == nil || s.erp == nil {
		return
	}
	s.erp.MountERPHTTP(outer)
}

// MountInternalAPI mounts serviceauth-guarded /api/internal/v1/* endpoints on
// the outer mux so server-to-server traffic from standalone ERP and Jobs
// bypasses browser Origin/CSRF checks, SessionMiddleware, and webhook rate limits.
func (s *Service) MountInternalAPI(outer *http.ServeMux) {
	if s == nil || s.internalAPI == nil {
		return
	}
	s.internalAPI.Mount(outer)
}

// StatusCounter is the counter the HTTP transport records every response into
// and the ops alert worker reads. Nil on a nil Service (no database): the
// counter's middleware is then a pass-through.
func (s *Service) StatusCounter() *observability.StatusCounter {
	if s == nil {
		return nil
	}
	return s.statusCounter
}

// InternalAPIEnabled reports whether serviceauth-guarded /api/internal/v1/* routes are mounted.
func (s *Service) InternalAPIEnabled() bool {
	return s != nil && s.internalAPI != nil
}

// InspectERP returns live ERP subsystem diagnostics when mounted (nil otherwise).
func (s *Service) InspectERP(ctx context.Context) *erp.RuntimeStatus {
	if s == nil || !s.erp.Mounted() {
		return nil
	}
	st := s.erp.Status(ctx)
	return &st
}

// RouteBudgets returns the path-family deadlines the mounted subsystems
// declared (today the embedded Jobs runtime), in the order the transport
// checks them. A lean build without Jobs declares none.
func (s *Service) RouteBudgets() httproute.Budgets {
	if s == nil || s.jobs == nil || s.jobs.rt == nil || !s.jobs.rt.Mounted() {
		return nil
	}
	if budgeter, ok := s.jobs.rt.(jobcontract.RouteBudgeter); ok {
		return budgeter.RouteBudgets()
	}
	return nil
}

// RouteInventoryBudgets is RouteBudgets for the inventory service (every
// optional module this binary was built with), for tests and tools that check
// what a deployment's transport applies.
func RouteInventoryBudgets() httproute.Budgets {
	return inventoryService().RouteBudgets()
}
