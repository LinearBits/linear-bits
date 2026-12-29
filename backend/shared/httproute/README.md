# `httproute`

`backend/shared/httproute` is how a module declares its routes. Ownership and the other backend
boundaries are in [the architecture](../../../docs/ARCHITECTURE.md#route-declarations).

## Route options and the route table

Core modules register their routes on `httproute.Router` (`backend/shared/httproute`;
`*http.ServeMux` satisfies it, which is what unit tests pass). `Service.Register` hands each module a
recording router, so `Service.Routes()` is the route table: owning module, method, pattern, and
declared options. A route that needs more than the server defaults says so where it is registered,
as in `httproute.With(mux, httproute.Timeout(httproute.UploadTimeout), httproute.MaxBody(n))`, and
the transport middlewares read that declaration before their URL tables (`server_timeouts.go`,
`server_admission.go`). Put new deadlines and body caps on the route, not in a table; options need a
fixed `METHOD /path` pattern. `cd backend && go run ./cmd/routes` prints the sorted inventory (never
committed), and a test in `internal/transport/http` fails when a URL literal left in a policy table
no longer names a registered route. Who may call a route
is declared the same way: every `/api/admin/` route registers on
`httproute.With(mux, httproute.Access(httproute.Staff))`, and `Service.Register` mounts it behind the
staff guard in `internal/app/route_access.go`, which refuses a caller without a console role before
the handler runs, with the status and body the handler's own check writes. The guard is the coarse
tier only: each handler keeps its check and still decides the module grant. Where a handler answers
something before its access check (a release-flag 503, a 404 for an unknown resource, response
headers), a caller without a console role now gets the guard's refusal instead; those routes are
named in `guardAnswersFirst`. `internal/app/route_access_test.go` fails for an `/api/admin/` route
that declares nothing or is mounted without the guard, for a guard refusal that differs from the
handler's on any other route, and for a `guardAnswersFirst` entry that no longer differs.

### Access levels and default-deny

An `/api` route declares one of five levels where it is registered, with
`httproute.With(mux, httproute.Access(level))`:

| Level       | Enforced before the handler                         | Use it for                                                         |
| ----------- | --------------------------------------------------- | ------------------------------------------------------------------ |
| `Public`    | nothing                                             | a route anyone may call                                            |
| `Delegated` | nothing                                             | a handler that authenticates itself: signed webhook, share token, optional session |
| `Guest`     | a resolvable session, an anonymous guest's included | learner state a guest may keep                                     |
| `User`      | a signed-in, non-anonymous account                  | account data                                                       |
| `Staff`     | a console role                                      | every `/api/admin/` route                                          |

`Guest` and `User` refuse in `sessionGuard` (`internal/app/route_access.go`) with the authenticator's
own verdict, or `sign in required` for a guest on a `User` route, so a route that moves behind the guard
answers a refused caller as its handler did. The handler keeps its check: the guard is the coarse tier, and
the handler still owns a module grant or a resource owner. `TestEveryAPIRouteDeclaresItsAccess` fails for
an `/api` route that declares nothing, with a shrink-only baseline in
`internal/app/testdata/undeclared_api_routes.txt`, so a handler that forgets its check no longer
ships open by omission.

## Entitlements on the route

What the caller's plan must grant is declared on the route too, and denied by default. A route that
saves learning to the account registers on
`httproute.With(mux, httproute.Entitlement(entitlement.FlagPersonalization))`; one that needs no
plan entitlement says so with `httproute.Free()`. `httproute.PaidOperation(message)` marks a route
the entitlement alone does not open (verified credential issuance, hosted model insights), and
`entitlement.RequirePaidPlan` decides it; `httproute.Allowance(meter)` lets a Free allowance of that
meter stand in (certificate claims); `httproute.Waiver(name)` names a check in
`internal/app/route_entitlement.go` that admits some requests without the entitlement (a settings
write that touches only appearance and Jobs keys). `Service.Register` mounts every route that
requires an entitlement behind `entitlementGuard`, which answers 401 to a guest, 402 with
`upgrade required` or the paid operation's message, and 503 when the catalog cannot be read;
admins and dev unlock pass, and every caller passes while the `personalization` row is inactive.
A declared flag or waiver the guard does not enforce fails registration.
`internal/app/route_entitlement_test.go` fails for an `/api/` route of a learner-data module (or of
any module that declares an entitlement) that is not a staff route and declares neither, and
`go run ./cmd/routes` prints each declaration (`entitlement=personalization paid`, `entitlement=none`).
