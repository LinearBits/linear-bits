package app

import (
	"context"
	"net/http"

	"github.com/LinearBits/linear-bits/internal/platform/observability"
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
)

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
