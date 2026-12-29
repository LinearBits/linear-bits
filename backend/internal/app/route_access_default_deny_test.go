package app

import (
	"net/http"
	"sort"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
)

func isAPIRoute(route httproute.Route) bool {
	return strings.HasPrefix(route.Path, "/api/")
}

// undeclaredAPIRoutes are the /api routes that name no access level, so only
// their handler decides who may call them: a handler that forgets its check is
// open. A route states Public, Delegated, Guest, User or Staff where it is
// registered.
func undeclaredAPIRoutes(routes []httproute.Route) []string {
	var out []string
	for _, route := range routes {
		if isAPIRoute(route) && route.Options.Access == httproute.AccessUndeclared {
			out = append(out, route.Pattern)
		}
	}
	sort.Strings(out)
	return out
}

// TestEveryAPIRouteDeclaresItsAccess is the default-deny rule for the API: an
// /api route that declares no access level fails here, so a handler that
// forgets its auth check cannot ship open by omission. Register the route on
// httproute.With(mux, httproute.Access(level)):
//
//	User       a signed-in, non-anonymous account (guard refuses everyone else)
//	Guest      any resolvable session, guests included (guard refuses the rest)
//	Delegated  the handler authenticates by other means: a signed webhook, a
//	           share token, a bearer key, an optional session
//	Public     nobody needs a session
func TestEveryAPIRouteDeclaresItsAccess(t *testing.T) {
	for _, pattern := range undeclaredAPIRoutes(RouteInventory()) {
		t.Errorf("%s declares no access level; register it on httproute.With(mux, httproute.Access(httproute.User|Guest|Delegated|Public))", pattern)
	}
}

// What a guarded route's own handler answers a caller the guard refuses. The
// guard is the coarse tier in front of the handler, not a replacement for its
// check, so a handler built on the authenticator must turn away the same
// callers itself. A declaration the handler contradicts (it serves a caller the
// guard would refuse) would break that caller the day the guard answers first,
// so this walks every Guest and User route whose handler the harness builds.
func TestGuardedHandlersRefuseWhatTheirGuardRefuses(t *testing.T) {
	auth := &accessTestAuth{}
	mux, routes := consoleHandlers(auth, everyFlag(true))
	callersFor := map[httproute.AccessLevel][]accessCaller{
		httproute.Guest: {refusedCallers[0], refusedCallers[3], refusedCallers[4]},
		httproute.User:  {refusedCallers[0], refusedCallers[1], refusedCallers[3], refusedCallers[4]},
	}
	walked, skipped := 0, 0
	for _, route := range routes {
		callers, ok := callersFor[route.Options.Access]
		if !ok || isAdminRoute(route) {
			continue
		}
		for _, caller := range callers {
			*auth = caller.auth
			got, panicked := serve(mux, adminRequest(route))
			if panicked != nil {
				// A handler the harness builds without its stores may run into
				// nil before the check; only an answer is evidence.
				skipped++
				continue
			}
			walked++
			if got.status < 400 {
				t.Errorf("%s declares %s but its handler answered %s with %s", route.Pattern, route.Options.Access, caller.name, got)
			}
		}
	}
	if walked < 100 {
		t.Fatalf("walked %d (route, caller) pairs; the harness no longer reaches the guarded handlers (skipped %d)", walked, skipped)
	}
}

func TestSessionGuardRefusesByLevel(t *testing.T) {
	reached := false
	sentinel := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		reached = true
		w.WriteHeader(http.StatusNoContent)
	})
	callers := []struct {
		name  string
		auth  accessTestAuth
		guest int // status for a Guest route, 0 = admitted
		user  int // status for a User route, 0 = admitted
	}{
		{"no session", accessTestAuth{code: http.StatusUnauthorized, msg: "missing session"}, 401, 401},
		{"suspended", accessTestAuth{code: http.StatusForbidden, msg: "account suspended"}, 403, 403},
		{"guest", accessTestAuth{profile: &identitykit.Profile{ID: "g", IsAnonymous: true}}, 0, 401},
		{"member", accessTestAuth{profile: &identitykit.Profile{ID: "m", Email: "m@example.com"}}, 0, 0},
	}
	for _, c := range callers {
		for _, level := range []httproute.AccessLevel{httproute.Guest, httproute.User} {
			auth := c.auth
			guard := accessGuard(&auth, nil)(httproute.Route{Options: httproute.Options{Access: level}})
			if guard == nil {
				t.Fatalf("%s: no guard for %s", c.name, level)
			}
			want := c.guest
			if level == httproute.User {
				want = c.user
			}
			reached = false
			got, panicked := serve(guard(sentinel), adminRequest(httproute.Route{Method: "GET", Path: "/api/x"}))
			if panicked != nil {
				t.Fatalf("%s/%s panicked: %v", c.name, level, panicked)
			}
			if want == 0 {
				if !reached || got.status != http.StatusNoContent {
					t.Errorf("%s on a %s route = %s, want admitted", c.name, level, got)
				}
				continue
			}
			if reached || got.status != want {
				t.Errorf("%s on a %s route = %s (reached=%v), want %d", c.name, level, got, reached, want)
			}
		}
	}
	for _, level := range []httproute.AccessLevel{httproute.Public, httproute.Delegated} {
		if guard := accessGuard(&accessTestAuth{}, nil)(httproute.Route{Options: httproute.Options{Access: level}}); guard != nil {
			t.Errorf("a %s route is guarded; its handler decides", level)
		}
	}
}
