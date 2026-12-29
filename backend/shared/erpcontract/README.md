# Embedded ERP release flags

Release-flag policy for the embedded Linear ERP runtime, whose host contract
is [runtime.go](runtime.go) and [types.go](types.go). The flag contract is
[docs/FEATURE-FLAGS.md](../../../docs/FEATURE-FLAGS.md#embedded-erp-flags).

The unified backend registers two fail-closed (`failureMode: 'closed'`, `client_server`) switches for the embedded Linear ERP runtime (`backend/internal/domains/enterprise/erpbridge`):

- `erp` (`ga`, `derived: true`): master switch for the embedded ERP HTTP surface and Pad↔ERP workspace bridge. Its capability is whether `openERPSubsystem` mounted the runtime, so a server without ERP reports it off and Learn hides the ERP Workspaces pack; operators can only kill it. Turning `erp` off returns `503` + `Retry-After: 60` on `/api/v1/*`, `/api/platform/*`, `/openapi.json`, `/docs`, `/workerz`, `/startupz`, `/metrics`, `/api/erp/workspaces`, `/api/erp/invitations/*`, `GET /api/erp/admin/users/{profileId}/workspaces`, and `/api/ext/erp-hub/*` (leaving `GET /api/erp/status`, `/api/ext/erp-hub/_health`, and platform `GET /api/erp/admin/overview` for owners and `erp-platform` viewers readable for diagnostics). On a server that did not mount the runtime the bridge is still served: `GET /api/erp/status` and `GET /api/erp/admin/overview` answer 200 with `mounted: false` and `enabled: false`, and the routes that need the runtime (including `/api/v1/*` and `/api/platform/*`) answer `503 {"error":"erp_not_mounted"}` with `Retry-After`.
- `erp_self_serve_workspaces` (`preview`, `defaultOn: false`, depends on `erp`): controls whether verified non-owner Pad members may provision new ERP tenant workspaces via `POST /api/erp/workspaces` (or `POST /api/ext/erp-hub/workspaces`). The Pad platform owner may always provision workspaces while `erp` is enabled.
