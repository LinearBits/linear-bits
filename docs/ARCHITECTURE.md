# Architecture

This document holds boundaries and ownership: which repository, layer, module and table owns what,
and the checks that hold those lines. Feature behaviour lives in a `README.md` next to the code it
describes ([the index](README.md#feature-readmes)); procedures live in the canonical documents
indexed by [the docs index](README.md).

## Product boundary

LinearBits runs as one unified single-environment application (`linearbits-app`, built from the repository root `Dockerfile`) backed by a single PostgreSQL database and optional ML (`linearbits-ml`) and AI Apply worker (`ai-apply-worker`) sidecars, with workspace packages and extensions consolidated in-repo, while courses (`../linear-courses`), Tech Encyclopedia (`../linear-encyclopedia`), Enterprise/ERP (`../linear-erp`), Linear Jobs (`../linear-job`), and native mobile (`../linear-mobile`) live in sibling repositories inside `linearbits/`:

```text
Browser
  -> linearbits-app (root Dockerfile: Web supervisor + Go API + optional ERP + Hocuspocus /collab)
       -> same-origin /api -> Go modular API (internal/domains/* + shared/ + optional -tags erp_embedded & ext_study_journal) -> PostgreSQL
       -> /collab -> supervised Hocuspocus child -> PostgreSQL
       -> /api/* ML / AI Apply -> optional linearbits-ml unified FastAPI gateway (ml/services/gateway/) & ai-apply-worker
       -> animations from packages/anim-*; catalog art via same-origin /catalog (assets Worker)
       -> same-origin trusted judge -> authenticated Linode Piston
```

| Repository               | Responsibility                                                                                                                                                                                          |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `linear-bits`            | Unified core platform (`backend/` modular Go API & canonical `backend/db/`, `web/` shell/surfaces/modules, `ml/services/gateway/` unified ML API, `linear-services/`, workspace `packages/*`, `extensions/*`, build & verification scripts) |
| `linear-courses`         | Curriculum monorepo (`https://github.com/LinearBits/linear-courses`, `courses/{algorithms,data-structures,design,go,java,math,python}`) built on `@linearbits/sdk` |
| `linear-encyclopedia`    | Tech Encyclopedia sibling repository (`https://github.com/LinearBits/linear-encyclopedia`, `@linearbits/encyclopedia`) |
| `linear-learn`           | Standalone Linear Learn repository (`../linear-learn`): visual memory rooms, courses, game dojos, code studio, study journal extension, and Go backend (`learn.*` schema) |
| `linear-mobile`      | App-of-apps native iOS and Android Expo suite (`../linear-mobile/apps/`: `linear-learn`, `linear-jobs`, `linear-erp`, and `drive-companion`), co-located inside `linearbits/` with per-app lockfiles |
| `linear-erp`             | Enterprise/ERP sibling repository (`github.com/LinearBits/linear-erp` Go module injected via `-tags erp_embedded` (`!no_erp`), `@erp/*` & `@erp-platform/*` web modules and `../linear-erp/web/apps/erp`, the ERP data add-ons in `../linear-erp/addons/*`, and ERP ML service), with BSL 1.1 application code and separate terms for Canvas and other components |
| `linear-memory-language`        | Memory Language sibling repository (grammar, book, room specs, Designed-Asset catalog, Big O City, and the `@memory/*` and `@memory-platform/*` web UI) |
| `linear-job`             | Linear Jobs sibling repository (`github.com/LinearBits/linear-job` Go module injected via `-tags jobs_embedded` (`!no_jobs`), `@jobs/*`, `@jobs-platform/*` admin console, and `../linear-job/web/modules/career`), with BSL 1.1 application code and separate terms for Canvas and other components |
| `linear-browser-extension` | Chrome extensions for Creators and LeetCode, plus release packaging for Job Companion |
| `linear-mcp`             | `@linearbits/mcp` command-line bridge to the hosted MCP endpoint, the client installer, and editor plugin manifests (see [LinearBits MCP](#linearbits-mcp)) |
| `linear-runtime`         | Standalone home of the `@linearbits/runtime` animation library, kept in step with `packages/anim-runtime` |
| `../../archived/cleanup-2026-12-03/*` | Archived legacy and retired single-purpose checkouts excluded from active builds and deployment |

Each area's source entry points are in [the contributor stack](MODULES.md#contributor-stack).

## Frontend boundaries

### Learn web layers

`web/src/` uses downward-only dependency layers. The allow list lives in
[`web/scripts/lib/layers.mjs`](../web/scripts/lib/layers.mjs) (`LAYER_ALLOW`).
`check-boundaries.mjs` and eslint-plugin-boundaries both read that file.

| Layer | Responsibility |
| --- | --- |
| `lib` | Shared non-UI utilities; new files go in a declared `LIB_MODULES` directory (UI kit lives in `@linearbits/design`). |
| `domain` | Pure learning logic behind `src/domain/learn/ports.ts`. |
| `core` | Plugin and canvas registries. |
| `content` | Catalog, lessons, and access rules; no page chrome. |
| `components` | Composed shared UI (`@linearbits/design` holds tokens and primitives; `components/ui` is forbidden). |
| `effects` | Visual effects. |
| `platform` | Typed HTTP clients and session services (`platform/session` holds the auth context). |
| `store` | Client state. |
| `plugins` | Problem-specific behavior. |
| `hooks` | React bindings; peer of `shell`, not beneath it. |
| `shell` | Host chrome, routing, global providers, and layout shells (no feature verticals). |
| `surfaces/<d>/<s>` | Domain-grouped product verticals (`account`, `career`, `collaboration`, `commerce`, `labs`, `learning`, `marketing`, `platform`) and sealed apps (`admin`, `jobs`, external `linear-erp`) sharing one app router. |
| `modules/<domain>/<id>` | Unified drop-in platform modules grouped by manifest category (`overview`, `learning`, `career`, `sales`, `customers`, `finance`, `people`, `operations`, `automation`, `workspace`); zero cross-module imports and zero `modules -> shell/surfaces` leaks. |

```mermaid
flowchart BT
  domain["domain/learn"]; surfaces["surfaces/<domain>/<slice>"]; admin["surfaces/platform/admin"]
  jobs["../linear-job/web/apps/jobs"]; components[components]
  design --> lib --> content & core & domain
  content & core & domain & platform --> store --> shell --> surfaces & admin & jobs
```

Cross-slice imports inside `shell/` and `surfaces/` are constrained by `SHELL_SLICE_EDGES`. Shared behavior belongs in `lib`, `domain`, `content`, or `@linearbits/design` rather than a new shell-to-shell edge. Import a specific file; most slices have no barrel.
`SHELL_BARREL_ONLY_ZONES` (`canvas` and `extensions`) names the barrels that must stay the only entry.
`LAYER_ALLOW` is strictly acyclic (`LAYER_CYCLE_EXCEPTIONS` and `RELOCATED_MODULES` are both empty). `check:boundaries` fails on any upward layer edge, any cross-module import between `src/modules/<domain>/<A>` and another module folder, any entry under `src/modules` outside a `MODULE_DOMAINS` folder, or any `modules -> shell` / `modules -> surfaces` import; shared code belongs in `lib`, `platform`, `store`, `components`, or `@linearbits/design`. Tests mock the canonical module directly (`@/platform/session/authContext`, `@/lib/erpPlatform/*`).
The `modules` layer depends on the SEO hook; the shell owns route access and sign-in handling. App chrome, page scrolling and the extension host are described in
[the shell README](../web/src/shell/README.md).

#### Account session and server state

`web/src/lib/session/accountSession.ts` is the one record of who the tab is acting for, and
`AuthProvider` is its only writer. Server state goes through one TanStack Query client in
`src/platform/api/query`; screens do not fetch in effects or keep module caches. Every key starts with
the account identity, `publishAccountSession` empties the client before any subscriber runs, and
`identityEpoch` is the only session epoch. `check:boundaries` runs
`web/scripts/gates/check-server-state.mjs`, a shrink-only count per file of module-level state and of
effects that guard their own request. The rules are in
[the query layer README](../web/src/platform/api/query/README.md).

#### HTTP client and response validation

`platformFetchResult` (`web/src/platform/api/platformClient.ts`) and the shared client
(`packages/shared/src/api/client.ts`) take an optional `schema`: anything with `parse(input): T`, which a
Zod schema already is. A 2xx body that fails it returns a typed failure (`code: 'invalid-response'`,
`error: INVALID_RESPONSE_ERROR_MESSAGE`) and is reported with the failing paths and issue codes, never the
values. `createRestEntityApi(fetch, entity, basePath, { schema })` does the same for module entity
backends and rejects with `EntityResponseError`. Boundary schemas live in
`packages/shared/src/api/responseSchemas.ts` for `/api/auth/me` and sign-in, `/api/billing/me` and
`/api/billing/catalog`, and the `/api/progress` and `/api/reviews/due` sync reads. They are key checks, not
copies of the wire type: list the keys a screen dereferences unguarded, keep unknown keys (`z.looseObject`),
and the caller receives the original body. `platformAuthRequest` without a schema returns `data: null` for a
204 instead of inventing `{}`.

Learn has one HTTP client. Games, the Article Studio and the résumé reader call `platformFetchResult`
(or `platformFetch`), so a 401 reaches the session signal and a 5xx the outage banner on every surface.
`check:boundaries` runs `web/scripts/gates/check-raw-fetch.mjs`, a shrink-only count per file of raw
`fetch`/`window.fetch` calls (baseline `web/scripts/lib/rawFetchRatchet.json`); what remains there is the
client itself, third-party and same-origin asset loads, boot code, and calls not yet migrated.

#### Product surfaces (`src/surfaces`)

A product vertical large enough to own its sub-layers lives under `web/src/surfaces/<domain>/<slice>/`:
`surfaces/learning/{learn,dojo,panels}`, `surfaces/career/{interview,calendly}`,
`surfaces/commerce/billing`, `surfaces/collaboration/{canvas,collab,board}`, `surfaces/platform/admin`,
and `surfaces/labs/experiments`. Sealed sub-applications include the in-tree admin console
(`surfaces/platform/admin`, alias `@admin`, `/admin`, declared in `SEALED_APPS`), the external Linear Jobs
suite (`../../linear-job/web/apps/jobs`, alias `@jobs`, `/jobs`, and `@jobs-platform` for the admin console, backed by OSS stubs in
`web/src/lib/jobsPlatform/unavailableJobs/` when detached), and the external Linear ERP (`../../linear-erp/web/apps/erp`,
alias `@erp`, `/erp`, backed by OSS stubs in `web/src/lib/erpPlatform/unavailableErp/` when detached):

- A surface or sealed app may import learner seams (`@/lib`, `@/platform`, `@/design`, `@/shell/<slice>`). Nothing
  outside a sealed app may import it, except the lazy `import()` calls in its one route entry under
  `src/shell/routing/` (`src/shell/routing/pages/AdminEntryRoute.tsx` for the console). That keeps each app's dependency
  tree out of every learner chunk.
- Sealed apps never import each other. Code two apps share moves down into `src/lib`, `@linearbits/design`, or
  `@linearbits/shared`.
- `SEALED_APPS` and the surface directories are verified in both directions by `check:boundaries`.

Linear ERP lives in the external `../linear-erp` sibling repository (`github.com/LinearBits/linear-erp`), sharing `@linearbits/design`
primitives, portable ERP calculation/RBAC/policy modules in `../linear-erp/packages/erp-shared/`, and
the tenant workspace / `/erp/site` routes (`/admin/erp` hosts ERP Platform Ops).
It reaches the in-process ERP runtime (`../linear-erp/backend`, compiled with `-tags erp_embedded` and mounted at `/api/v1/*` and `/api/platform/*`)
directly via the LinearBits session cookie (`credentials: 'include'`) and `X-Tenant-ID` /
`X-Company-ID` scope headers, with no second sign-in or intermediate SSO handoff. Each ERP
domain declares one of the 8 canonical suites (`ErpSuiteId` from `@linearbits/sdk`: `kernel` plus
`commerce`, `supply`, `finance`, `people`, `crm-ops`, `analytics`, `automation`) and can be filtered via `VITE_ERP_SUITES`. See
[the ERP module contract](https://github.com/LinearBits/linear-erp/tree/main/web/apps/erp/README.md).

Learn, Jobs and the ERP share one database, but each owns its tables: Pad code reaches ERP data only
through exported `erpcontract` methods, and the ERP never reads Pad's tables. The cross-module flows
over that seam (learning at work, platform revenue, hiring) run from
`backend/internal/domains/enterprise/erpbridge`; see
[its README](../backend/internal/domains/enterprise/erpbridge/README.md).

A sibling suite (Jobs, ERP, Memory Language) mounts from one record in
[`web/scripts/lib/siblingSuites.mjs`](../web/scripts/lib/siblingSuites.mjs), which the Vite, Vitest,
ESLint and knip configurations and the dead-code gates read. Adding a sealed surface and mounting a
suite are step lists in [the surfaces README](../web/src/surfaces/README.md).

### Platform modules and the SDK

`src/modules/` is the single canonical home for in-tree drop-in platform modules (studios, imported
tools, and pure `@linearbits/sdk` modules), grouped as `src/modules/<domain>/<id>/` by manifest
category (the [domain map](MODULES.md#platform-module-domains)); a sibling suite keeps its modules
in the same layout under its record's `modulesDir` (the ERP domains in `../linear-erp/web/modules`).
Sibling modules never import one another, and pure `@linearbits/sdk` modules may import only their
own folder, `@linearbits/sdk`, `react`, and `lucide-react`. `scripts/sync-installed-packs.mjs`
auto-discovers `@linearbits/sdk` npm course packs from `web/package.json` into `lib/_generated/` and
`plugins/_generated/discoveredCurricula.ts`, `lib/extensions/inTreeModules.ts` discovers
`@linearbits/sdk` platform modules (`src/modules/` plus in-tree workspace extensions), and
`shell/extensions/` hosts both: the runtime and chrome listed in [the shell
README](../web/src/shell/README.md#extension-host). Core publishes platform events from
`lib/extensions/events.ts`. Lightweight per-user module state (`host.state` and
`createModuleStateStore`) reads and writes `/api/extension-storage/{module}/{key}`
(`backend/internal/domains/enterprise/extstorage`).

### Adding a learner-facing feature

Learner routing is custom URL state (`AppRoute`), not React Router. Every top-level page is one
`<id>.route.ts` declaration next to its screen, written with `defineRoute` from `@linearbits/sdk`.
`npm --prefix web run build:route-manifest` generates the route tables from those declarations
(`ROUTE_DEFS`, the `ROUTES` screens, nav gates, SEO rows, warm-up paths and `public/spa-routes.json`,
the production server's path list), and `check:route-manifest` in `check:generated` fails while they
are stale. Declarations are build-time sources no browser module imports. The URL is written only
through `pushAppUrl`, `replaceAppUrl` or `writeAppUrl` in `src/lib/navigation/appRoute.ts`. The
step-by-step list is [the learner-facing page checklist](EXTENDING.md#checklist-for-a-learner-facing-page).

Dialogs and drawers keep their open state in the URL through `src/lib/navigation/overlayRoute.ts`;
the rules are in [the navigation README](../web/src/lib/navigation/README.md#url-backed-overlays).
Admin modules follow a different registry — see
[ADMIN-CONSOLE.md](ADMIN-CONSOLE.md#adding-a-module).

## Backend boundaries

### Composition and modules

On the LinearBits Go API, `backend/internal/app/` is the composition root: focused domain subsystems
(`service.go`, `boot_checks.go`, `subsystem_identity_billing.go`, `subsystem_learning.go`,
`subsystem_collab_career.go`, `subsystem_engagement_admin.go`, `subsystem_erp.go`, `service_gates.go`,
`service_routes.go`) and the module kernel (`module.go`, `worker.go`). Extension modules register in
`backend/internal/app/ext_<name>.go` through `RegisterModule` / `RegisterModuleFactory` (an `ext_*`
switch through `ModuleSpec.FlagDef` or `featureflags.MustRegisterExtensionFlag`) and may add workers,
health checks (non-blocking in `/readyz`), privacy rules, search and notification sources; core
subsystems declare background loops through the same `WorkerSource` contract, started by iterating
`coreModules()`. All of them, with the 57 embedded ERP domain modules, appear in
`Admin → Platform → Modules`. The contract is in [Extending](EXTENDING.md#backend-api-module).

### Import layers and ratchets

`backend/internal/` uses downward-only import layers: `transport` (edge), `app` (composition root),
domain packages, then platform packages (`database`, `identitykit`, `aikit`, `featureflags`, `telemetry`,
`entitlementkit`, `audit`, `httproute`, `itemalias`, `aispend`, `domainevents`, `media`, `observability`,
`padml`, `config`, `opsalert`, `notificationemail`). The map and the shrink-only list of remaining domain-to-domain imports live in
[`backend/internal/archtest/imports_test.go`](../backend/internal/archtest/imports_test.go).
Shared vocabulary sits below the domains: `platform/identitykit` (profile, roles, `Authenticator`),
`platform/aikit` (AI providers) and `platform/entitlementkit` (entitlement keys and read types). A domain
that needs more declares an interface that `internal/app` fills; the
[identity README](../backend/internal/domains/identity/README.md#package-layout) has the layout.
Only `internal/platform/config` reads the environment: `cmd/server` loads and validates its `Config` once
and passes it down, and code that still reads lazily uses that package's section loaders.
[`env_reads_test.go`](../backend/internal/archtest/env_reads_test.go) holds the shrink-only list of files
that still call `os.Getenv`, `os.LookupEnv` or `os.Environ`; `backend/shared/config` keeps the
classification the sibling modules share. Within a domain a handler calls a service and only a store
runs SQL. A dependency is a constructor argument (`New(Deps) (*X, error)`), not a `Set*` method or a
`db == nil` fallback. State lives on instances, not in package-level mutexes, `sync.Once` or atomics, and a
response is a struct rather than `map[string]any`. [`layering_test.go`](../backend/internal/archtest/layering_test.go)
counts each of these per file in a shrink-only baseline; record a drop with `UPDATE_LAYERING_BASELINE=1`. It also counts `config.Load*()` calls in `internal/domains`: load a section once at boot and inject it. [`package_size_ratchet_test.go`](../backend/internal/archtest/package_size_ratchet_test.go) freezes the packages past 60 production files or 100 `Handler` methods, and [`bare_http_client_ratchet_test.go`](../backend/internal/archtest/bare_http_client_ratchet_test.go) freezes bare `http.Client{}` literals: outbound HTTP is built with `shared/egress` (`egress.NewClient`), which propagates the request id and records per-upstream call metrics in `shared/metrics`. Write
audit rows with `internal/platform/audit`, not `internal/domains/admin/admin`. Account erasure and export
rules are the `internal/platform/privacy` registry: each domain declares a `privacy.Plan` for the tables
it owns in its own `privacy_plan.go`, and `internal/app/privacyplan` registers them in execution order
at boot. The details are in [Database](DATABASE.md#account-data-export-erasure-and-retention).

### Table ownership

Every table the migrations in `backend/db/migrations/` create has one owner in
[`backend/db/ownership.yaml`](../backend/db/ownership.yaml): a backend unit (`domains/<group>/<pkg>`,
`platform/<pkg>`, `app` or `shared/<pkg>`, the units `imports_test.go` uses) or a sibling repository
(`repo:linear-erp`, `repo:linear-job`, `repo:linear-video`). A schema may name a default owner; tables
in explicit schemas (`identity`, `platform`, `learn`, `collab`, `video`) list their owners individually,
while `public` holds only extensions and `public.schema_migrations`. Only the owner reads or writes its tables, and everyone else calls the owner.
[`table_ownership_test.go`](../backend/internal/archtest/table_ownership_test.go) enforces it, with
today's cross-owner pairs frozen shrink-only in
`backend/internal/archtest/testdata/table_ownership_baseline.txt`; a new table needs an entry before
its migration passes. [`OWNERSHIP.md`](../backend/db/OWNERSHIP.md) explains the less obvious
placements, and [Database](DATABASE.md#schemas-and-ownership) lists the schemas.

### Route declarations

Core modules register their routes on `httproute.Router` (`backend/shared/httproute`), so
`Service.Routes()` is the route table: owning module, method, pattern and declared options. Each
route declares what it needs where it is registered: deadlines and body caps, who may call it (every
`/api/admin/` route declares `httproute.Access(httproute.Staff)` and mounts behind the staff guard),
and what the caller's plan must grant, denied by default (`httproute.Entitlement` or
`httproute.Free()`, behind `entitlementGuard`). `cd backend && go run ./cmd/routes` prints the
inventory with each declaration, and `route_access_test.go` and `route_entitlement_test.go` in
`internal/app` fail for a route that declares nothing. The full rules are in
[the httproute README](../backend/shared/httproute/README.md).

## Runtime ownership

| State                                                       | System of record                                                                                                            |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Accounts, entitlements, learning progress, content, billing | Go API + PostgreSQL                                                                                                         |
| Jobs applications, résumés, employer data                   | Embedded Linear Jobs (`../linear-job/backend` via `backend/shared/jobcontract`) + PostgreSQL `jobs` schema                                                        |
| Live collaborative document state                           | Hocuspocus/Yjs + PostgreSQL (`collab.yjs_documents`), reached at the Go API `/collab` websocket when `COLLAB_RELAY_EMBEDDED=true`  |
| Browser preferences and recoverable guest progress          | Client storage, migrated after sign-in                                                                                      |
| Problem and lesson source                                   | TypeScript content sources plus generated SQL/catalog artifacts                                                             |
| Animation modules                                           | `packages/anim-runtime` (which also exports `@linear-anim/runtime/loader`) and `packages/anim-animations`, shipped inside the Learn bundle |
| Scene art                                                   | Same-origin `/catalog` on the Learn hub (proxied to the assets Worker)                                                      |
| Code execution                                              | Same-origin Learn proxy to pinned Linode Piston runtimes                                                                    |

Course completion follows the server's evidence on every client (`courseEvidenceQuery` in
`backend/internal/domains/learning/learning/typealong.go`; `web/src/domain/learn/completion.ts`):
a lesson is read, a checkpoint is graded at 100%, and a problem has a verified run at its current
content version or a passed Recall Dojo (`GET /api/assessments` returns those as
`completedRecallProblemIds`). Type-along progress is cosmetic and gates nothing. A guest's checkpoint
answers are kept on the device (`guestCheckpointAnswers.ts`) and posted to the grader under the new
account at sign-in; a score the account could not grade stays "unverified — retake to save" and
counts toward nothing. The grader answers pass or fail only, so the checkpoint result shows the
verdict, not a count; a 429 tells the learner how long to wait (its `Retry-After`). Where a course
looks done locally but the server does not count it yet, the course credential button lists what
each open item still needs (`GET /api/enrollments/{courseId}/evidence`). A signed-in learner's
reference reveals in Run Studio (the peek and its diff highlights, the inline ghost, type-along) wait
on `GET /api/content/problems/{id}/solutions`, which records the view: the learner is told first
that a later passing run will be marked assisted, and a verified pass made after it says so. The
reveal still renders the solutions in the problem payload, and Learning Studio's type-along and
assemble modes, the puzzle drill, Copy, the overview and method guide, memory rooms, printable plans
and the mobile-web deck read that payload with no recorded view, so the server keeps sending it.

### People and hiring across Learn, Jobs and the ERP

One LinearBits account is one person in every module. Its Pad profile is canonical; ERP accounts
point at it through `users.pad_profile_id` (else match its **verified** email, as signing in to a
workspace does), and Jobs keys candidates and hiring teams by profile ID. `backend/internal/domains/identity/people`
reads a person across the three without owning a table: each product reports through a port the app
wires (`internal/app/crossmodule_adapters.go`), so the package imports no other domain.

What a member and staff see of a person, the ERP record links, and enterprise search, notifications
and tenancy are in [the people README](../backend/internal/domains/identity/people/README.md) and
[the enterprise README](../backend/internal/domains/enterprise/README.md); Jobs ↔ ERP hiring is in
[the ERP bridge README](../backend/internal/domains/enterprise/erpbridge/README.md#hiring).

## Build and release

Generated manifests, SQL, judge bundles, runner cases, problem briefs, memory indexes, and SEO
assets must be changed through their owning generator.
`npm --prefix web run check:generated` rejects drift. Database SQL migrations and seeds live in
`backend/db/` and are embedded directly by the Go API.

`LINEARBITS_PROFILE` decides what the API links: `full` builds with the `erp_embedded
ext_study_journal jobs_embedded` tags and needs `../linear-erp` and `../linear-job` at their pins;
`oss` builds with `no_erp ext_study_journal no_jobs` from this repository alone, against the OSS
stubs. A checkout with only one sibling stops `make`. See [Build profiles](BUILD.md#build-profiles).

`server --migrate-only` applies pending migrations from the new image and exits. Railway runs it as
the app service's pre-deploy command, before any traffic moves; a failure stops the deploy and the
previous release keeps serving. With `RUN_MIGRATIONS=false` the server only checks the ledger and, in
production, refuses to start while a migration is pending. Migrations and seeds live only in
`backend/db/` and run through `scripts/migrate-db.sh`. The restore point and approval gate are in
[Database](DATABASE.md#migrations-are-a-release-step) and
[Deployment](DEPLOYMENT.md#production-database-gate).

## LinearBits MCP

One [Streamable HTTP](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http)
endpoint at `POST /api/mcp` serves the platform (returning `application/json` by default, or
streaming `notifications/progress` SSE frames when `Accept: text/event-stream` and a
`progressToken` are provided). Public setup, one-click deeplinks (Cursor, VS Code, VS Code Insiders,
Claude, ChatGPT, Claude Desktop `.mcpb`), and tool reference live at `/mcp`, while signed-in members
manage tokens, connected OAuth assistants, external HTTPS MCP servers for AI Coach, the interactive
Playground, and the persistent audit log in **Profile → Integrations → LinearBits MCP Hub**. Review
callback origins and grant permissions on `/connect` (with `/jobs/connect` kept as an alias).

The companion public repository [`LinearBits/linear-mcp`](https://github.com/LinearBits/linear-mcp)
(`../linear-mcp`) ships `@linearbits/mcp` (a zero-dependency stdio↔Streamable HTTP OAuth bridge and
universal client auto-installer) plus ecosystem manifests for the Official MCP Registry (`server.json`
under `com.linearbits/linearbits`), Claude Code (`.claude-plugin/`), Claude Desktop (`.mcpb`),
Gemini CLI (`gemini-extension.json`), Antigravity (`plugins/antigravity/`), Smithery (`smithery.yaml`),
and Glama (`glama.json`). Machine-readable discovery endpoints live at
`/.well-known/mcp/server-card.json` (and `/.well-known/mcp.json`),
`/.well-known/oauth-protected-resource/api/mcp`, `/.well-known/oauth-authorization-server`,
`/.well-known/openid-configuration`, and `/.well-known/mcp-registry-auth` (configured via
`MCP_REGISTRY_AUTH`).

| Permission | Tools |
| --- | --- |
| `profile:read` | `get_my_profile` (name, email, verification status, account ID, roles, plan, entitlements, and safe preferences; also unlocks contact email/phone/address on `get_resume` when paired with `jobs:read`). |
| `learn:read` | `search`, `fetch` (ChatGPT Connectors / Deep Research compatible), `search_learning`, `get_learning_progress`, `get_course_evidence`, `list_credentials`, `get_course_overview`, `get_lesson`, `get_problem`, `get_problem_solutions`, `get_skill_mastery`, `list_study_plans`, `get_study_plan` |
| `learn:write` | Includes `learn:read`. Adds `save_problem_bookmark`, `create_study_plan`. |
| `workspace:read` | `search_workspace`, `list_canvases`, `get_canvas`, `list_bookings`, `get_availability` (open times and link for one booking link; never books), `list_tickets` (omitting private notes and room codes from search). |
| `workspace:write` | Includes `workspace:read`. Adds `create_canvas`, `append_canvas_note`. |
| `erp:read` | `list_erp_workspaces`, `search_erp`, `list_erp_entities`, `describe_erp_entity`, `list_erp_records`, `get_erp_record` (requires a verified email; strictly enforces ERP company roles, entity visibility, secret-field stripping, and system/auth entity blocklist). |
| `erp:write` | Includes `erp:read`. Adds `create_erp_record`, `update_erp_record` (routes through ERP `entityaccess` with RBAC, field stripping, lifecycle guards, hooks, validation, and audit logs; no hard deletes). |
| `jobs:read` | `get_job`, `list_matches`, `list_applications`, `get_application`, `get_pipeline_summary`, `get_preferences`, `get_credits`, `get_setup_status`, `list_unread_mail`, `list_resumes`, `get_resume`, `list_cover_letters`, `list_answers`, `list_contacts`, `get_contact`, `list_application_timeline`, `list_application_reminders`. |
| `jobs:write` | Includes `jobs:read`. Adds `save_job`, `decide_match`, `update_application_note`, `create_application` (external/manual job tracking with duplicate detection), `update_application`, `log_follow_up` (records outside outreach, marks done, or snoozes; never sends emails), `create_contact`, `update_contact`, `log_contact_touch`, `create_application_timeline_event`, `create_application_reminder`. Approving a match queues AI Apply and spends one credit. |
| `jobs:private:read` / `jobs:private:write` | Admin-only scopes (excluded from AI Coach and ordinary `jobs:read`/`jobs:write` grants, rejected during impersonation) gating `get_private_follow_ups`, `get_private_reminders`, and `save_private_follow_ups` for the configured private workspace administrator. |

The server supports `server/discover` (2026-07-28), the `initialize` handshake (2025-11-25,
including `websiteUrl` and `icons`), cursor pagination, `logging/setLevel`, structured
`outputSchema`, `resources/list`, `resources/templates/list`, `resources/read`
(`linearbits://learn/...`, `linearbits://workspace/...`, `linearbits://erp/...`,
`linearbits://jobs/...`), and `prompts/list` / `prompts/get` with `completion/complete`, gated by the
caller's scopes and active product flags.
Clients should treat returned text and URLs as data and request confirmation before each write.

The server lists a prompt only when every tool it needs is on and in scope:

| Area | Prompts |
| --- | --- |
| Learn | `continue_learning`, `debug_problem`, `build_study_plan`, `weekly_learning_recap`, `recall_quiz`, `explain_concept`, `compare_problems`, `mock_interview`, `lesson_flashcards` |
| Jobs | `plan_job_search`, `find_roles`, `tailor_application`, `prepare_for_role`, `prepare_interview_stage`, `draft_follow_up`, `thank_you_note`, `weekly_pipeline_review`, `negotiation_notes` |
| ERP | `daily_business_check`, `overdue_invoices`, `low_stock_reorder`, `month_end_checklist`, `customer_call_brief` |

A prompt is one [`mcp.PromptTemplate`](../backend/shared/mcp/prompt_template.go) entry: its tools, arguments,
suggested values, defaults and text. Learn and ERP entries live in `backend/internal/app/mcp_prompts*.go`,
and Jobs entries in `../linear-job/backend/jobs/mcp_prompts.go`. Arguments are cleaned, capped at 300
characters and quoted, and every prompt ends with the same rules on facts, record text and confirmation.
`mcptest.CheckPrompts` holds each prompt to the tools in the catalog.

The [shared transport](../backend/shared/mcp/) handles JSON-RPC, schema validation,
SSE progress, and outbound SSRF-hardened Streamable HTTP client calls (`ValidateExternalURL`).
The platform host module ([`domains/enterprise/mcp`](../backend/internal/domains/enterprise/mcp/))
owns OAuth 2.1 (public PKCE S256 + optional confidential DCR `client_secret_basic`/`client_secret_post`
+ refresh rotation), Client ID Metadata Documents (CIMD), scoped Personal Access Tokens, encrypted
External MCP Server registrations (`mcp_external_servers`), the interactive Playground, and
`mcp_audit_logs`—so `/api/mcp`, `/mcp`, and `/connect` work platform-wide even in `-tags no_jobs`
builds. Bearer-only CORS on `/.well-known/*`, `/api/oauth/*`, and `/api/mcp` allows browser-based
MCP clients (Claude, ChatGPT, MCP Inspector, Smithery) while refusing cookies and malformed origins.
[Host adapters](../backend/internal/app/mcp.go) wire Learn, Workspace, and ERP capabilities and
receive Jobs tools/resources/prompts through
[the connector contract](../backend/shared/jobcontract/mcp.go) when `jobs_embedded`, `jobs`,
and `jobs_connectors` are active. Inside Learning AI Coach (`POST /api/learning/ai`) and the platform-wide conversational AI Coach
drawer (`/api/ai-coach/*`, `Cmd/Ctrl+J`, and `linear-mobile`'s `apps/linear-learn` `/coach` screen), MCP tools default on
for signed-in members: a dynamic tool router exposes the entire authorized catalog (Learn,
Workspace, ERP, Jobs, Profile, and `allowInCoach` external servers — never truncating at 32) via
domain/keyword selection plus `discover_mcp_tools`, `list_mcp_resources`/`read_mcp_resource`, and
`list_mcp_prompts`/`get_mcp_prompt`. Internal read-only tools run automatically; write tools and all
external MCP tool/resource calls pause for explicit user confirmation and resume losslessly from
persisted `learn.ai_coach_threads` / `learn.ai_coach_messages` transcripts. LLM resolution follows
the dedicated `coach` per-feature route, active BYOK provider, other BYOK routes, legacy key, then
ordered platform fallback (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, respecting
`disabledProviders` and plan quotas).

Run `go -C backend/shared test ./mcp ./llm` for shared transport and tool-loop tests,
`go -C backend test -tags jobs_embedded ./internal/domains/enterprise/mcp/...` for host OAuth/PAT/Hub/Audit tests,
`go -C backend test -tags jobs_embedded ./internal/app -run '^TestPlatformMCP'` for end-to-end host adapter coverage,
and `go -C backend test ./internal/transport/http -run 'TestMCP|TestWellKnown'` for bearer-only CORS coverage.

## Jobs

Jobs (`/jobs`) is LinearBits' tech job search, owned by the sibling `../linear-job` repository.
Its product behavior (eligibility rules, ingest, résumés, AI Apply, Telegram, MCP/OAuth, design
system) is documented in
[the Linear Jobs architecture](https://github.com/LinearBits/linear-job/blob/main/docs/ARCHITECTURE.md).
This repository keeps only the integration contract:

- **Web:** `../linear-job/web/apps/jobs/` (`@jobs/*`) is a sealed app surface with its own router
  under `/jobs`, reached only through the lazy imports in `web/src/shell/routing/pages/JobsRoute.tsx`. It
  renders inside Learn's chrome with Learn's session, design tokens, toasts, analytics and checkout,
  and scopes its styles under `.jobs-app`. The operator console is `@jobs-platform/*`
  (`../linear-job/web/jobsPlatform/`) mounted by
  `web/src/surfaces/platform/admin/modules/jobs/JobsWorkbench.tsx`. Without the sibling checkout,
  the aliases fall back to `web/src/lib/jobsPlatform/unavailableJobs/`.
- **API:** `../linear-job/backend` (`github.com/LinearBits/linear-job`) is injected with
  `-tags jobs_embedded` through `backend/shared/jobcontract` and
  `backend/internal/app/subsystem_jobs_embedded.go`; the host never imports Jobs packages
  elsewhere.
- **Data:** Jobs owns the `jobs` schema, migrated from `linear-job/backend/db/migrations/jobs/`
  (registered via `backend/shared/migrate`; see [DATABASE.md](DATABASE.md)).
- **Standalone readiness (Learn, ERP, Jobs):** All three scopes share `backend/shared/`
  (`logging`, unified top-level RFC 7807 `Problem` errors in `httputil`, `safe`, `ratelimit`,
  `serviceauth`, `migrate`), co-located migrations, and `/api/internal/v1/*` transport-agnostic HTTP
  ports (`shared/erpcontract/httpport`, `shared/jobcontract/httpport`) so each scope can run
  independently or embedded in the unified `linearbits-app` binary.
- The optional Jobs private workspace receives its own download-only object store, verified
  admin email and encryption key through `shared/jobcontract.PrivateWorkspace`. Its
  `JOBS_PRIVATE_*` settings are independent of the media bucket. Incomplete settings or
  a shared bucket disable this feature. Impersonation guards cover the full private route
  prefix. Jobs stores the designated administrator's tracker and reminder history in
  `jobs.private_follow_ups` as a revisioned ciphertext, separate from the shared
  pipeline and notification outbox. The two private follow-up and reminder routes accept
  `X-Jobs-Profile` to detect session changes. The dedicated object store remains read-only.
- **Host seams Jobs may import:** `@/lib`, `@/platform`, `@/design` and `@/shell/<slice>`
  (enforced by `../linear-job/scripts/check-arch.mjs`). Jobs pages remount on a session or
  account change so in-memory data never crosses accounts.
- The Job Companion extension lives in `../linear-job/browser/extensions/job-companion/` and the self-hosted AI Apply worker in `../linear-job/browser/services/ai-apply-worker/`.

## Security boundary

The browser receives only public `VITE_*` values. Railway runtime secrets, Stripe keys, signing
keys, runner tokens, OAuth secrets, database URLs, and session cookies must never enter source,
documentation, frontend bundles, logs, or chat output. Cloudflare owns canonical-host routing and
edge proxying; Railway readiness still validates the origin service.
