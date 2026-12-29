package app

import (
	"bufio"
	"net/http"
	"os"
	"sort"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
)

const undeclaredAPIRoutesFile = "testdata/undeclared_api_routes.txt"

func isAPIRoute(route httproute.Route) bool {
	return strings.HasPrefix(route.Path, "/api/")
}

func readRouteBaseline(t *testing.T, path string) map[string]bool {
	t.Helper()
	f, err := os.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	out := map[string]bool{}
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		out[line] = true
	}
	if err := sc.Err(); err != nil {
		t.Fatal(err)
	}
	return out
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

// TestEveryAPIRouteDeclaresItsAccess is the default-deny rule for the API:
// a new /api route that declares no access level fails here. The baseline of
// routes that predate the rule can only shrink.
func TestEveryAPIRouteDeclaresItsAccess(t *testing.T) {
	baseline := readRouteBaseline(t, undeclaredAPIRoutesFile)
	got := undeclaredAPIRoutes(RouteInventory())
	seen := map[string]bool{}
	for _, pattern := range got {
		seen[pattern] = true
		if !baseline[pattern] {
			t.Errorf("%s declares no access level; register it on httproute.With(mux, httproute.Access(httproute.Guest|User|Staff|Delegated|Public))", pattern)
		}
	}
	for pattern := range baseline {
		if !seen[pattern] {
			t.Errorf("%s now declares its access (or no longer exists); remove it from %s", pattern, undeclaredAPIRoutesFile)
		}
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
