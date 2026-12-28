package app

import (
	"net/http"

	"github.com/LinearBits/linear-bits/shared/httproute"
)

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
	if s.internalAPI != nil {
		s.internalAPI.Mount(mux)
	}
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
