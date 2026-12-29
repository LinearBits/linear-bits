package app

import (
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// staffDenied is what the console's own check (admin.Handler.adminProfile)
// tells a signed-in caller who holds no console role.
const staffDenied = "admin required"

// What a console handler answers ahead of its own access check. The guard
// runs first, so a caller without a console role gets the guard's refusal
// instead; these are the only routes where that differs from the handler's.
const (
	// The release-flag kill switch answers 503 with Retry-After while the flag
	// is off.
	killSwitchFirst = "answers its release-flag 503 before the access check"
	// An unknown {resource} is a 404, which told an anonymous caller which
	// resource names exist.
	unknownResourceFirst = "answers 404 for an unknown resource before the access check"
	// The handler sets Cache-Control, Vary and indexing headers on every
	// response, its refusal included.
	headersFirst = "sets response headers before the access check, which its refusal carries"
)

// guardAnswersFirst names the guarded routes whose handler would have told a
// caller without a console role something other than the guard's refusal, with
// what. Every other guarded route refuses byte for byte as its handler does;
// TestStaffGuardAnswersWhatTheHandlerAnswers holds both halves, and fails for
// an entry whose handler has come to answer what the guard answers.
var guardAnswersFirst = map[string]string{
	"GET /api/admin/content/metadata":                                 killSwitchFirst,
	"GET /api/admin/memory-rooms":                                     killSwitchFirst,
	"PUT /api/admin/memory-rooms/{itemId}":                            killSwitchFirst,
	"DELETE /api/admin/memory-rooms/{itemId}":                         killSwitchFirst,
	"POST /api/admin/memory-rooms/{itemId}/{roomId}/default":          killSwitchFirst,
	"POST /api/admin/memory-rooms/{itemId}/{roomId}/status":           killSwitchFirst,
	"GET /api/admin/memory-rooms/annotations":                         killSwitchFirst,
	"PUT /api/admin/memory-rooms/{itemId}/{roomId}/annotations":       killSwitchFirst,
	"DELETE /api/admin/memory-rooms/{itemId}/{roomId}/annotations":    killSwitchFirst,
	"GET /api/admin/problems/{itemId}/verification":                   killSwitchFirst,
	"PUT /api/admin/problems/{itemId}/verification":                   killSwitchFirst,
	"GET /api/admin/memory-scenes":                                    killSwitchFirst,
	"POST /api/admin/memory-scenes/{problemId}":                       killSwitchFirst,
	"PATCH /api/admin/memory-scenes/{problemId}/{sceneId}":            killSwitchFirst,
	"POST /api/admin/memory-scenes/{problemId}/{sceneId}/publish":     killSwitchFirst,
	"POST /api/admin/memory-scenes/{problemId}/{sceneId}/unpublish":   killSwitchFirst,
	"POST /api/admin/memory-scenes/{problemId}/{sceneId}/set-default": killSwitchFirst,
	"PUT /api/admin/memory-scenes/{problemId}/order":                  killSwitchFirst,
	"POST /api/admin/memory-scene-images":                             killSwitchFirst,
	"POST /api/admin/scheduling/event-types":                          killSwitchFirst,
	"PUT /api/admin/scheduling/availability":                          killSwitchFirst,
	"POST /api/admin/scheduling/availability/overrides":               killSwitchFirst,
	"DELETE /api/admin/scheduling/availability/overrides/{id}":        killSwitchFirst,
	"GET /api/erp/admin/users/{profileId}/workspaces":                 killSwitchFirst,

	"GET /api/admin/resources/{resource}":          unknownResourceFirst,
	"GET /api/admin/resources/{resource}/{id}":     unknownResourceFirst,
	"POST /api/admin/resources/{resource}/exports": unknownResourceFirst,

	"GET /api/admin/books/problem-memory-rooms.pdf":                  headersFirst,
	"GET /api/admin/memory-language/review-2026-10-24/{kind}/{name}": headersFirst,
	"GET /api/admin/youtube/summary":                                 headersFirst,
	"GET /api/admin/youtube/studio":                                  headersFirst,
	"GET /api/admin/youtube/studio/{path...}":                        headersFirst,
	"GET /api/admin/youtube/resources":                               headersFirst,
	"POST /api/admin/youtube/resources/seed":                         headersFirst,
	"POST /api/admin/youtube/resources":                              headersFirst,
	"PUT /api/admin/youtube/resources/{id}":                          headersFirst,
	"DELETE /api/admin/youtube/resources/{id}":                       headersFirst,
	"GET /api/admin/youtube/library":                                 headersFirst,
	"GET /api/admin/youtube/preferences":                             headersFirst,
	"PUT /api/admin/youtube/preferences":                             headersFirst,
	"POST /api/admin/youtube/scripts":                                headersFirst,
	"PUT /api/admin/youtube/scripts/{id}":                            headersFirst,
	"DELETE /api/admin/youtube/scripts/{id}":                         headersFirst,
	"POST /api/admin/youtube/scripts/{id}/versions":                  headersFirst,
	"PUT /api/admin/youtube/scripts/{id}/tags":                       headersFirst,
	"POST /api/admin/youtube/scripts/{id}/bookmarks":                 headersFirst,
	"DELETE /api/admin/youtube/scripts/{id}/bookmarks/{bookmarkId}":  headersFirst,
	"GET /api/admin/youtube/articles":                                headersFirst,
	"PUT /api/admin/youtube/articles/{slug}":                         headersFirst,
	"PATCH /api/admin/youtube/articles/{slug}/status":                headersFirst,
	"DELETE /api/admin/youtube/articles/{slug}":                      headersFirst,
	"GET /api/admin/youtube/ai/status":                               headersFirst,
	"POST /api/admin/youtube/ai/config":                              headersFirst,
	"POST /api/admin/youtube/ai/generate":                            headersFirst,
}

// accessGuard builds the guard Register installs on the route registry: the
// coarse tier of a declared access level, and the entitlement a route declares
// (entitlementGuard), answered before the handler runs. The handler's own
// check, which also decides the module grant, still runs for the callers the
// guard lets through. engine is read per request, so it may be set after
// registration.
func accessGuard(auth identitykit.Authenticator, engine func() *entitlement.Engine) httproute.AccessGuard {
	return func(route httproute.Route) func(http.Handler) http.Handler {
		var guards []func(http.Handler) http.Handler
		switch route.Options.Access {
		case httproute.Staff:
			guards = append(guards, staffGuard(auth, route.Options.Denied))
		case httproute.User:
			guards = append(guards, sessionGuard(auth, true))
		case httproute.Guest:
			guards = append(guards, sessionGuard(auth, false))
		}
		if route.Options.RequiresEntitlement() {
			guards = append(guards, entitlementGuard(auth, engine, route.Options))
		}
		switch len(guards) {
		case 0:
			return nil
		case 1:
			return guards[0]
		}
		return func(next http.Handler) http.Handler {
			for i := len(guards) - 1; i >= 0; i-- {
				next = guards[i](next)
			}
			return next
		}
	}
}

// serviceGuard is the guard of s's own registry, reading its entitlement
// engine when a request arrives.
func serviceGuard(s *Service) httproute.AccessGuard {
	return accessGuard(s, func() *entitlement.Engine { return s.entEngine })
}

// staffGuard admits a caller who may open the admin console at all
// (profile.HasAdminPanelAccess, the question admin.Handler.adminProfile asks)
// and refuses every other one with the status and body that helper writes. Suspension, session
// revocation and the read-only rules of an impersonated session are the
// authenticator's and arrive here as its refusal.
func staffGuard(auth identitykit.Authenticator, denied string) func(http.Handler) http.Handler {
	if denied == "" {
		denied = staffDenied
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if auth == nil {
				httputil.WriteErr(w, http.StatusUnauthorized, "auth unavailable")
				return
			}
			p, code, msg := auth.ProfileFromRequest(r.Context(), r)
			if code != 0 {
				httputil.WriteErr(w, code, msg)
				return
			}
			if p == nil || p.IsAnonymous {
				httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
				return
			}
			if !p.HasAdminPanelAccess() {
				httputil.WriteErr(w, http.StatusForbidden, denied)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// sessionGuard admits a caller whose session resolves, and with account set
// only a signed-in, non-anonymous one. It refuses with the status and wording
// the learner handlers' own owner checks write (the authenticator's verdict
// for a missing, revoked or suspended session, "sign in required" for a guest
// where an account is needed), so a route moving behind it answers a refused
// caller byte for byte as before. The handler keeps its own check, which also
// owns anything finer than "is signed in" (a module grant, a resource owner).
func sessionGuard(auth identitykit.Authenticator, account bool) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if auth == nil {
				httputil.WriteErr(w, http.StatusUnauthorized, "auth unavailable")
				return
			}
			p, code, msg := auth.ProfileFromRequest(r.Context(), r)
			if code != 0 {
				httputil.WriteErr(w, code, msg)
				return
			}
			if p == nil || (account && p.IsAnonymous) {
				httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func wrapJobsAdminRouter(mux httproute.Router) httproute.Router {
	return jobsAdminGuardRouter{
		base:  mux,
		staff: httproute.With(mux, httproute.Access(httproute.Staff)),
	}
}

type jobsAdminGuardRouter struct {
	base  httproute.Router
	staff httproute.Router
}

func (r jobsAdminGuardRouter) WithRouteOptions(opts ...httproute.Option) httproute.Router {
	return wrapJobsAdminRouter(httproute.With(r.base, opts...))
}

func (r jobsAdminGuardRouter) Handle(pattern string, handler http.Handler) {
	if isJobsAdminPattern(pattern) {
		r.staff.Handle(pattern, handler)
		return
	}
	r.base.Handle(pattern, handler)
}

func (r jobsAdminGuardRouter) HandleFunc(pattern string, handler func(http.ResponseWriter, *http.Request)) {
	if isJobsAdminPattern(pattern) {
		r.staff.HandleFunc(pattern, handler)
		return
	}
	r.base.HandleFunc(pattern, handler)
}

func isJobsAdminPattern(pattern string) bool {
	path := strings.TrimSpace(pattern)
	if idx := strings.IndexByte(path, ' '); idx >= 0 {
		path = strings.TrimSpace(path[idx+1:])
	}
	return path == "/api/jobs/admin" || strings.HasPrefix(path, "/api/jobs/admin/")
}
