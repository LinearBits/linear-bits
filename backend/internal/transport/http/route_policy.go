package server

import (
	"net/http"

	"github.com/LinearBits/linear-bits/shared/httproute"
)

// routePolicy is what the mounted routes declared about themselves at
// registration (httproute.With): their own deadline, their body cap. The
// middlewares ask it first and fall back to the URL tables in
// server_timeouts.go and server_admission.go for a route that declared
// nothing. The zero value knows no declarations.
//
// A declaration is found by the request's exact method and path, which is what
// a fixed "METHOD /path" pattern matches, and not by the pattern
// captureAPIRoute resolves: the body cap, the admission pool and the upload
// read deadline are all decided before the request reaches the API mux.
type routePolicy struct {
	routes *httproute.Index
	// budgets are the path-family deadlines mounted subsystems declared for
	// routes whose patterns carry wildcards (the embedded Jobs runtime's
	// surface), checked after the per-route declarations and the core tables.
	budgets httproute.Budgets
}

func newRoutePolicy(routes []httproute.Route, budgets ...httproute.Budget) routePolicy {
	return routePolicy{routes: httproute.NewIndex(routes), budgets: budgets}
}

// budget is the declared path-family budget covering r, clamped inside the
// shutdown drain so a subsystem cannot declare a route that outlives a deploy.
func (p routePolicy) budget(r *http.Request) (httproute.Budget, bool) {
	b, ok := p.budgets.Lookup(r.Method, r.URL.Path)
	if ok && b.Timeout > maxDeclaredBudget {
		b.Timeout = maxDeclaredBudget
	}
	return b, ok
}

func (p routePolicy) declared(r *http.Request) (httproute.Options, bool) {
	return p.routes.Lookup(r.Method, r.URL.Path)
}
