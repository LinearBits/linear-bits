# Extending LinearBits

LinearBits is structured so thousands of external contributors can add problems,
animations, variants, articles, Memory Rooms, canvas panels, feature flags,
settings tabs, admin modules, database migrations, and backend API modules as
**drop-in files** without editing shared central registries—preventing merge
conflicts when many pull requests are open at once.

## Quick start for contributors

```bash
make community-dev
```

See [Development](DEVELOPMENT.md#standalone-contributor-setup) for local ports,
credentials, and smoke checks.

## Choose an extension path

| You want to add | Use | Core files edited |
| --- | --- | --- |
| A platform module (ERP suite screens, CRUD entity pages, pages, sidebar items, `⌘K` commands/search, notifications, studio drawers, shortcuts, panels, settings, admin tools, scratch languages, hooks) | [In-tree platform module](#in-tree-platform-modules) under `web/src/modules/<domain>/<id>/module.ts` | None |
| A full-stack CRUD module (UI `EntityTablePage` + Go `/api/ext` routes, search, notifications, tables) | [`new-extension -- <id> --entity <slug> "Label" --backend`](#modules-switches-dependencies-and-categories) | None |
| A standalone course pack or workspace extension | [External pack](#6-install-and-author-external-packs) (`../linear-courses/courses/*`, `extensions/*`) or npm package in `web/package.json` | None (auto-discovered) |
| A top-level app page (`/learn/<x>`, `/<x>`) with its flags, plan wall, nav gate, chrome, SEO row, robots rule, redirects, and `⌘K` command | [One route declaration](#add-a-top-level-page), `<id>.route.ts` next to the screen | None (the route tables are generated) |
| A problem, animation, article, or Memory Room | Sections 1 and 3 | None |
| An API endpoint, background worker, health probe, or GDPR-covered table | [Backend module and migration](#5-add-a-backend-api-module--database-migration) | None |
| A Pro feature's page, copy and entry point | [Pro pages](../web/src/surfaces/commerce/pro/README.md#add-a-pro-feature) | `web/src/lib/billing/proFeatures/registry.ts` |
| A change to how existing behavior works | A core pull request | Reviewed by maintainers |

Everything builds on one SDK, `@linearbits/sdk` (`packages/sdk/`). In-tree platform modules use `.`, `./addon`, `./ui`, and `./testing`. Sibling course packs (`../linear-courses/courses/*`), extensions (`extensions/`), and shared libraries (`packages/`) also use the pack contract at `./plugin` (with `./plugin/testing`), the course tooling at `./course-*` and `./micro-coding-authoring`, and `@linear-anim/runtime`. `@linearbits/sdk` (`packages/sdk/LICENSE`) and `@linear-anim/runtime` (`packages/anim-runtime/LICENSE`) retain MIT terms. The [application](../LICENSE-MAP.md#application-code) uses [BSL 1.1](../LICENSE). Check the separate license of each extension and library. The SDK's public declarations are versioned and locked (see [Stability](#stability)), so core can be refactored without breaking modules, and any module can be removed without breaking core or sibling modules.

---

## In-tree platform modules

An in-tree platform module is one folder under `web/src/modules/<domain>/<id>/` that default-exports `defineModule(...)` from `@linearbits/sdk`. `<domain>` is the module's `category` in lower case (`overview`, `learning`, `career`, `sales`, `customers`, `finance`, `people`, `operations`, `automation`, `workspace`); [MODULES.md](MODULES.md#platform-module-domains) maps every module to its domain:

```bash
npm --prefix web run new-extension -- study-buddy "Study Buddy" --panel --settings --admin --nav --command --search --studio-action --shortcut --language --test
```

This writes `web/src/modules/workspace/<id>/` (here `study-buddy`) with `module.ts`
(`defineModule(...)`), a screen served at `/erp/study-buddy`, a hook, and any
requested sidebar entry, `⌘K` command, `⌘K` search provider, Studio masthead
drawer, global keyboard shortcut, sandboxed scratch language, panel, settings
tab, owner-only admin view, and `@linearbits/sdk/testing` unit test (pass
`--erp <suite>` to scope it to an ERP domain suite inside the same `module.ts`).
Learners can search installed packs and filter by active or inactive status at `/ext`. Each status uses the same module switches and dependency checks as the admin workbench. Platform owners inspect core modules, in-tree platform
modules, external course packs, all embedded ERP domain suites, mounted
`/api/ext/*` Go modules, GDPR tables, and `ext_*` switches in one unified
control plane at `Admin → Platform → Modules` (`/admin/extensions`, backed by
`GET /api/admin/modules` and `PATCH /api/admin/modules/flags`). The app
discovers every `src/modules/<domain>/<id>/module.ts` at build time; the folder name must
equal the module ID and the domain folder must equal the lower-cased `category`
(`src/lib/extensions/moduleDomains.test.ts` fails otherwise, and `check:boundaries`
fails on anything under `src/modules` outside a domain folder).
The scaffold picks the domain from `--category` (or the `--erp` suite's category,
else `Workspace`). Folders starting with `_` are not loaded at runtime.
Reference implementations live in `src/modules/workspace/_starter/` (SDK contract fixture)
and `extensions/study-journal/` (full-stack module, with its Go half in
`extensions/study-journal/backend`, via `backend/shared/extcontract` and `backend/shared/extkit`).

### What a platform module can contribute

| Field | Declared in `defineModule({...})` | Rendered or run by |
| --- | --- | --- |
| `pages` | `pages: [{ path, title, load, ... }]` | `moduleHomePath(mod)` (`/erp/<id>/<path>` in ERP suites and `/ext/<id>/<path>` for community modules, with `/apps/*` as an alias), the unified `ErpSidebarHost` rail, and `<AppLauncherSlot>` |
| `entities` | `entities: [defineEntitySurface({...})]` | Ready-made CRUD views via `EntityTablePage` (`@linearbits/sdk/ui`) using `createStateEntityApi` (personal/offline) or `createRestEntityApi` (Go CRUD routes) |
| `recordExtensions` | `recordExtensions: [{ id, slot, entity, title, load, ... }]` | A `panel`, a `tab` or an `action` button on the ERP record pages of another module, for viewers with its `permission` in companies that have the module on. The [ERP app guide](https://github.com/LinearBits/linear-erp/blob/main/web/apps/erp/README.md#extending-another-modules-records) has an example |
| `commands` | `commands: [{ id, title, run, ... }]` | Unified `⌘K` Command & Search Palette |
| `searchProviders` | `searchProviders: [{ id, label, search, ... }]` | Async/sync `⌘K` search result providers (error-isolated with a 1,500 ms per-provider timeout) |
| `notifications` | `notifications: [{ id, label, source, event, ... }]` | Unified header `NotificationCenter` filters & preferences merged with `GET /api/notifications/sources` |
| `studioActions` | `studioActions: [{ id, label, surfaces, load, ... }]` | Problem & Lesson Book masthead chips opening an isolated URL-backed Studio drawer (`?extdrawer=<id>`) |
| `shortcuts` | `shortcuts: [{ id, keys, description, run, ... }]` | Global keyboard chords surfaced in the Shortcuts Help overlay |
| `hooks` | `hooks: [{ id, on: { ... } }]` | Headless platform event handlers |
| `panels` | `panels: [{ id, title, category, modes, loadBody, ... }]` | Canvas panel picker |
| `settingsTabs` | `settingsTabs: [{ id, label, load, ... }]` | Settings dialog |
| `adminModules` | `adminModules: [{ id, title, path, load, ... }]` | Admin console, owner-only |
| `featureFlags` | `featureFlags: [{ key, label, defaultOn, ... }]` | Admin flag console and `host.isFlagEnabled()` |
| `languages` | `languages: [{ id, label, extensions, ... }]` | Editor metadata, lazy CodeMirror 6 highlighting (`loadLanguageSupport`), and optional sandboxed scratch execution |

IDs use the `ext-<module-id>-` prefix and flag keys use `ext_<module_id>_`.
Pages, commands, search providers, studio actions, and shortcuts accept
`access` (`'signed-in'`, `'admin'`, `'adminTier'`, `'jobs'`) and `featureFlag`,
which hides or idles the contribution while off.

### Modules: switches, dependencies, and categories

Four fields on `PlatformModule` make modules composable without touching core:

| Field | Effect |
| --- | --- |
| `featureFlag` | Module switch: one of the module's own `featureFlags` keys. While it is off, every page, command, search provider, studio action, shortcut, hook, panel (including one restored from a saved layout), and settings tab of the module is hidden or idle. Admin modules stay reachable so operators can inspect a module that is off. |
| `requires` | Modules this one builds on: module IDs or [core module](#core-modules) IDs. A module turns off whenever any module it requires is off. |
| `category` | One of the canonical `PLATFORM_CATEGORIES` (`Overview`, `Learning`, `Career`, `Sales`, `Customers`, `Finance`, `People`, `Operations`, `Automation`, `Workspace`) used by `PlatformSidebar` and `Admin → Platform → Modules`. |
| `backendApiModule` | The paired Go module name, served at `/api/ext/<backendApiModule>/`. The admin workbench flags a module whose backend is not mounted. (`backendModules` lists ERP tenant module codes for workspace-scoped ERP modules.) |
| `apiScopes` | Extra `/api/<area>/` prefixes (lowercase, trailing slash, e.g. `/api/learning/`) that `host.fetch` may reach besides `/api/ext/<backendApiModule>/`. Never bare `/api/` or `/api/ext/`; `validateModule` rejects them. Omit unless the module genuinely calls another API area: `host.fetch` carries the viewer's session, so every other path is refused with an error naming the module. |

Scaffold a full-stack module in one command:

```bash
npm --prefix web run new-extension -- crm-invoices "Invoices" --category Operations --requires crm-core --backend --privacy --nav
npm --prefix web run new-extension -- reading-list "Reading List" --entity items "Reading Item" --backend --privacy --nav
```

`--entity <slug> "<Label>"` generates an `EntityTablePage`-powered screen wired
to `createRestEntityApi('/api/ext/<id>/<slug>')` (plus `--entity` CRUD routes on
Go `backend/shared/extkit` when combined with `--backend`), or `createStateEntityApi`
for UI-only personal modules (`host.entityApi(entity)` also backs Personal Mode
with `createStateEntityApi`). `--backend` runs `new-backend-module` with `--flag`
(and `--privacy` / `--entity` when given), so the frontend `ext_crm_invoices_enabled`
switch and the Go module's `FeatureFlagKey` are the same key: one toggle in
`Admin → Platform → Modules` turns the whole module on or off. It also passes
`--category` on, turns each requirement with a Go side into a Go requirement (a core
module's primary subsystem, or another module's `backendApiModule`), and makes
the Go flag depend on each required core module's switch, so both halves turn off
together. See [Backend API module](#backend-api-module) for the Go side.

Core surfaces decide visibility through one gate,
`isExtensionEnabled(owner, flag, flags)` in
`web/src/lib/extensions/contributions.ts`. A new surface in core must
call it instead of reading a contribution's flag directly.

### Core modules

LinearBits' own features form the base of the module graph. A module or pack
builds on one by naming it in `requires`, and turns off whenever that core
module's switch is off. Core module IDs are reserved, so no module can take one.

| ID | Module | Switch | API subsystems |
| --- | --- | --- | --- |
| `learn` | Courses, problems, plans, Memory Rooms, articles | `learn` | `learning`, `content`, `prep`, `games`, `problem-canvases`, `credentials`, `orbit` |
| `certifications` | Certification tracks | `certifications` | `certifications` |
| `dojo` | Practice games and recall drills | `dojo` | `games` |
| `pattern-verse` | BigO City | `pattern_verse` | — |
| `tech` | Tech Encyclopedia | `tech` | `tech-skills` |
| `mobile` | Mobile deck | `mobile` | — |
| `interview` | Interviews, interview canvas, scheduling | `interview` | `interview`, `scheduling`, `company`, `canvas`, `collab` |
| `jobs` | Jobs, applications, résumés | `jobs` | `jobs`, `resume` |
| `billing` | Plans, pricing, checkout | `billing` | `billing` |
| `games` | Games arcade at `/games` (live rooms, shared timer) | `games` | `games` |
| `experiments` | Experiments Lab | `experiments` | — |
| `erp` | Embedded Linear ERP workspaces & operations engine | `erp` | `erp` |

The frontend catalog lives in
[`coreModules.ts`](../web/src/lib/extensions/coreModules.ts); every
gated route belongs to exactly one core module, which a test enforces. A page
names its module with `core` in its [route declaration](#add-a-top-level-page). The API
subsystems are the Go core modules in
[`core_modules.go`](../backend/internal/app/core_modules.go): one entry there
mounts a subsystem's routes, wires its feature gate, and lists it in the admin
console, and a Go extension module can require any of them by name (see
[Backend API module](#backend-api-module)). The two catalogs use their own
names: a frontend module requires `learn`, while its Go module requires
`learning` or `content`. `Admin → Platform → Modules → Core Modules` shows both
halves, which API subsystems this deployment mounts, and which modules/packs
build on each.

### The unified host API, UI kit, and test harness

Components call `usePlatformHost()` from `@linearbits/sdk` for platform services
and `usePlatformContext()` for reactive route/studio context (`route`,
`problemId`, `lessonId`, `courseId`, `language`, `theme`). Hooks receive `host`
as their second argument.

| Member | Purpose |
| --- | --- |
| `viewer` | `signedIn`, `accountId`, `displayName`, and `staff` |
| `workspace` | `{ mode: 'personal' | 'company', tenantId, companyId, role }` |
| `context` | Snapshot of `{ route, path, search, problemId, lessonId, courseId, language, theme, canvasMode }` (call `usePlatformContext()` in React components for live updates) |
| `navigate(path)` | In-app navigation through the shared URL store, which drives the app router when one is mounted; external origins are ignored |
| `notify(message, tone)` | Toast with `info`, `good`/`success`, or `bad`/`error` tone |
| `can(permission)` | `resource:action` ERP RBAC hint; the server authorizes every call |
| `isFlagEnabled(key)` | Reads a module feature flag or a [core module](#core-modules) switch |
| `isModuleActive(id)` | Whether a platform module, ERP backend code, pack, or core module is on |
| `on(event, handler)` | Subscribes from a component; returns an unsubscribe function |
| `fetch(path, init)` | Authenticated same-origin fetch for `/api/*` endpoints |
| `callFunction(name, args)` | Calls an ERP business function (`POST /api/v1/functions/<name>`) |
| `entityApi(entity)` | Generic entity CRUD (`list`, `get`, `create`, `update` with optimistic lock, `remove`) — backed by `/api/v1/entities` in workspace mode and `createStateEntityApi(host.state, entity)` in Personal Mode |
| `state` | Local-first + PostgreSQL synced state store (`getLocal`, `setLocal`, `removeLocal`, `readCloud`, `writeCloud`, `deleteCloud`, `scheduleWrite`, `hydrate`, `keys`) backed by `public.extension_account_storage` |
| `courseStudy` | Installed course packs' study kits: `kits` (id, title, package, course map path, the course's browse `categoryIds`, and the editor `language` a language course teaches, for matching `context.courseId` and `context.language`), `load(kitId, 'toolkit' \| 'flashcards' \| 'glossary' \| 'cheatsheet')`, `loadEncyclopediaDeck()`, `loadEncyclopediaEntries()` (names, aliases, and reader paths), and `itemPath(itemId)`. Every part is a lazy import |

Import token-bound UI primitives (`Card`, `Btn`, `Button`, `Badge`, `Callout`,
`Chip`, `EmptyState`, `Notice`, `StatCard`, `Tabs`, `Select`, `Field`,
`TextInput`, `TextArea`, `DataTable`, `EntityTablePage`, `Sheet`, `ConfirmDialog`,
`Pager`, `Meter`, `Skeleton`, `chromeText`, `cn`) from `@linearbits/sdk/ui` and
client helpers (`moduleHomePath`, `createStateEntityApi`, `createRestEntityApi`,
`queryEntityRecords`) from `@linearbits/sdk` so every module matches LinearBits
themes without importing internal `@/design` modules. In unit tests, import
`createTestPlatformHost`, `createPlatformTestWrapper`, and `assertValidModule`
from `@linearbits/sdk/testing`.

Use `host.state` (or `createModuleStateStore` for core/ERP modules) for
lightweight per-user preferences, pins, bookmarks, and saved views. Cloud sync is
`available` for signed-in members, with keys of 1–128 characters (`A-Z a-z 0-9 . _ : -`,
not `.` or `..`), max 32 KiB per value, max 100 keys per module, and GDPR Art. 20
export / Art. 17 erasure coverage. The client store writes a larger value as up to
16 parts under `<key>:chunk:<n>` behind a manifest at `<key>` and joins them on
read; each part counts toward the key and account limits, and `keys` leaves the
parts out. For relational or queryable business data, add
a [backend module](#5-add-a-backend-api-module--database-migration) or ERP suite
entity with its own table.

The cloud store's optional `GET /api/extension-storage/{extension}/{key}?optional=true`
returns `{"value":null}` for an unset key. A direct `GET` without that option returns `404`.
For a conditional write, send the stored value's `ETag` from GET as `If-Match` on PUT.
An optional read of a missing key returns `ETag: "absent"`. Use that tag or `If-None-Match: *`
to create the key only if it is still missing. A failed comparison returns HTTP 412 under the same
account lock as the quota checks. Clients can reread and reconcile their changes before retrying.

### Events

| Event | Payload | When |
| --- | --- | --- |
| `route.changed` | `{ route, path }` | At startup and on every page change |
| `viewer.changed` | `{ signedIn }` | At startup and on sign-in or sign-out |
| `workspace.changed` | `{ tenantId, companyId }` | Active workspace changes |
| `problem.opened` | `{ problemId, courseId }` | Learner focuses a problem in Studio |
| `problem.solved` | `{ problemId }` | A problem latches its first verified passing run |
| `lesson.completed` | `{ lessonId, courseId }` | A lesson reading is marked complete |
| `language.changed` | `{ language }` | Active programming language changes |
| `theme.changed` | `{ theme }` | Light or dark theme changes |
| `run.completed` | `{ problemId, language, ok, verified }` | A scratch or verified code run finishes |
| `learning.recorded` | `{ itemId, source, correct, scorePct }` | A run, quiz, recall, or review is recorded |

Events are delivered after the core work that produced them, with frozen
payloads. A handler that throws or rejects is logged with its module ID and
cannot affect core or other modules.

### Isolation rules

- No module under `src/modules/<domain>/<id>/` may import any sibling module (`src/modules/<domain>/<other>`, in any domain), `src/shell/`, or `src/surfaces/`.
- Pure `@linearbits/sdk` modules (e.g., `study-journal`, `course-workbench`, `_starter`, and any module scaffolded with `new-extension` or `new-panel`) may import ONLY their own folder, `@linearbits/sdk`, `react`, and `lucide-react`. `npm --prefix web run check:boundaries` enforces both rules.
- Every module component renders inside its own error boundary. A crash replaces only that screen, panel, settings tab, or admin view with a notice.
- A module that needs an extra third-party npm dependency ships as an [external pack](#6-install-and-author-external-packs).

Verify a module with:

```bash
npm --prefix web run check:boundaries
npm exec --workspace web -- vitest run src/lib/extensions src/shell/extensions
```

If `PlatformHost` lacks a capability your module needs, propose an additive
change to `@linearbits/sdk` in a separate pull request instead of reaching into
core internals.

### ERP domain modules

ERP domain modules use the exact same `defineModule(...)` contract. The shipped ones live in
`../linear-erp/web/modules/<domain>/<id>/module.ts`; the scaffold writes a new one to
`web/src/modules/<domain>/<id>/module.ts` in this repository. Each sets `suite` (`kernel`,
`commerce`, `supply`, `finance`, `people`, `crm-ops`, `analytics`,
`automation`), `scope: 'workspace'` (or `'both'`), `backendModules`, and
declarative `entities` (`defineEntitySurface(...)`, including `presets` for create-form starter
templates, `starterTemplates` for 1-click setup galleries, and field-level `defaultValue`,
`defaultFrom`, `suggestions`, `autoSelect`, and `refValueField`) or lazy `pages`. Scaffold
one with `npm --prefix web run new-extension -- <id> --erp <suite>`.
`VITE_ERP_SUITES` filters included suites at build time, and per-tenant
enablement overrides live in `Admin → ERP Platform Ops → Tenant Modules`. See
[the ERP module contract](https://github.com/LinearBits/linear-erp/tree/main/web/apps/erp/README.md) for entity
surface options and backend schema sync checks.

---

## Add a top-level page

A top-level page is one file: `<id>.route.ts` next to its screen, default-exporting
`defineRoute(...)` from `@linearbits/sdk`. Module pages under `/erp/<id>` or
`/ext/<id>` stay `pages` on a [platform module](#in-tree-platform-modules).

```ts
// web/src/surfaces/learning/tools/streak-badge.route.ts
import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'streak-badge',
  path: '/streak-badge',
  label: 'Streak Badge',
  title: 'DSA Streak Badge Generator', // aria-label of the main region
  load: () => import('./StreakBadgePage').then((m) => ({ default: m.StreakBadgePage })),
  analytics: 'guide',
  chrome: { sidebar: false, tabs: false, marketing: true },
  nav: { navigators: { enterStreakBadge: '' } },
  seo: {
    index: {
      key: 'streak-badge',
      title: pageTitle('DSA streak badge generator'),
      description: 'Generate a shareable coding streak badge for your profile.',
      summary: 'Interactive DSA streak badge generator.',
      changefreq: 'monthly',
      priority: 0.7,
      section: 'product',
    },
  },
  commands: [{ id: 'nav:streak-badge', title: 'Generate Streak Badge', hint: 'action' }],
});
```

Then run `npm --prefix web run build:route-manifest` (and `npm --prefix web run
build-seo-assets` when the page has an SEO row) and commit what they write.
`check:route-manifest`, part of `check:generated`, fails while they are stale.

| Field | What it generates |
| --- | --- |
| `id`, `path`, `label`, `hashKeySegments` | `ROUTE_DEFS` (`AppPage`, `PAGE_SEGMENTS`, tab labels) and the production server's `public/spa-routes.json` |
| `load`, `eager`, `router`, `title` | The screen in `routeTable.generated.tsx`: `lazy` by default, a static import for thin shell wrappers (`eager`), `routedApp` for a page that owns a React Router app (`router`) |
| `flags`, `plan`, `access`, `disabledRedirect`, `sync`, `catalog` | The route guard: flag gate (also the nav and SEO gate), plan wall (`{ feature, wall: false }` records the feature without a wall), `admin`/`adminTier` audience, learner sync, catalog |
| `nested`, `redirects` | Sub-paths the page owns, exact legacy aliases, and moved sub-trees (`subtree: true`, optional `to` under the page) |
| `core`, `analytics` | The owning [core module](#core-modules) and the analytics surface (required) |
| `chrome` | `header: false`, `sidebar: false \| 'rail' \| 'immersive'`, `tabs: false`, `marketing: true` |
| `nav` | Gated nav ids (`items`; each needs its `navGate()` pill in `navItems.ts`, which `featureFlags.invariants.test.ts` checks), plain `enter*` navigators, `learnMode` |
| `seo` | Sitemap/llms rows (`index`), robots rules (`disallow`, legacy aliases included), the noindex `<title>` the server stamps, and `crawlable` noindex pages |
| `prefetch` | A cold-load warm-up recipe from `prefetchLearnChunks.ts` (`boot`, `bootSubtree`) |
| `commands`, `slots` | `⌘K` commands that open the page, and components for named shell slots |

Declarations are build-time sources: no browser module imports them. The generator
copies each `load` into the route table as source, with the imports it uses, so a
page's SEO copy and nav metadata stay off the boot graph. A page that needs
shell-only behaviour (an audience check, a sealed app's lazy edge) points `load`
at a wrapper in `web/src/shell/routing/pages/`. Where the page sits in the nav
tree (`navItems.ts`) and navigators that do more than open it
(`useAppNavigation.ts`) are still written by hand.

### Checklist for a learner-facing page

Learner routing is custom URL state (`AppRoute`), not React Router. A self-contained feature that
needs only the host API can be an [in-tree platform module](#in-tree-platform-modules) instead,
which skips every step below.

1. Put UI in `src/surfaces/learning/learn/<feature>/` or another surface declared in `SURFACE_SLICE_DIRS`.
2. Declare the slice and any new `SHELL_SLICE_EDGES` in
   [`web/scripts/lib/layers.mjs`](../web/scripts/lib/layers.mjs).
3. Put pure logic in `domain/learn` or `lib/<module>/`; HTTP in `platform/api`.
4. Declare the page in one `<id>.route.ts` next to its screen with `defineRoute` from
   `@linearbits/sdk` (see [Add a top-level page](#add-a-top-level-page)): path, tab
   label, `load`, and where they apply `flags`, `plan`, `sync`, `chrome`, `nested`, `redirects`,
   `core`, `analytics`, `nav`, `seo`, `prefetch`, and `commands`. Then run
   `npm --prefix web run build:route-manifest` and commit what it writes: `ROUTE_DEFS` (and so
   `AppPage`, `PAGE_SEGMENTS`, `ROUTE_FLAG_GATES`), the `ROUTES` screens, `SIMPLE_ROUTES`, nested
   families and redirects, `NAV_ITEM_ROUTE`, the chrome sets, analytics surfaces, core-module
   routes, boot warm-up paths, `⌘K` commands, the SEO rows and robots rules, and
   `public/spa-routes.json`, which the production server reads its path list from (a page missing
   from it cold-loads with HTTP 404). Run `npm --prefix web run build-seo-assets` when the page has
   an SEO row.
5. A navigator that does more than open the page still needs a custom `enter*` in
   `src/store/workspace/useAppNavigation.ts`; plain ones come from `nav.navigators`.
6. A page that needs shell-only behaviour (an audience check, a sealed app's lazy edge) points its
   `load` at a wrapper in `src/shell/routing/pages/`.
7. If the surface is flag-gated, follow [FEATURE-FLAGS.md](FEATURE-FLAGS.md): add the flag to
   `FEATURE_FLAGS` and name it in the declaration's `flags`.
8. Add a chrome item in `src/shell/chrome/navItems.ts` when it belongs in the nav, with the
   `nav.items` id the declaration gives it.
9. Warm a cold load with `prefetch.boot`, a recipe in `src/shell/routing/prefetchLearnChunks.ts`.
   Do not import plugin or canvas barrels from `App` or chrome (`check-boot-imports`).
10. Write the URL only through `pushAppUrl`, `replaceAppUrl`, or `writeAppUrl` in
    `src/lib/navigation/appRoute.ts`, never bare `history.pushState`/`replaceState`. Components that
    read the URL during render subscribe with `subscribeAppLocation`, so Back, Forward, fragment
    links, and app writes all re-render them.

`sync: true` mounts learner sync. A surface that belongs inside Learn Studio reuses the existing
`learn` / `plans` / `workspace` route entries.

---

## 1. Add a problem, curated animation & variants

Each curated algorithm plugin lives in its own directory under
`packages/anim-animations/src/<kebab-id>/`, and its course placement lives in
its own drop-in file under `web/src/content/community/entries/<id>.ts`.

Scaffold both in one command:

```bash
npm --prefix web run new-problem -- array-maximum "Array Maximum" --course arrays
```

What this creates (under `<id>`, here `array-maximum`):

- `packages/anim-animations/src/<id>/index.tsx` — `definePlugin(...)` trace, `View`, and `Inspector`
- `packages/anim-animations/src/<id>/practice.ts` — quiz questions and code-piece drills
- `packages/anim-animations/src/<id>/cases.ts` — worked examples
- `web/src/content/community/entries/<id>.ts` — drop-in course contribution (`defineCommunityItems` or `defineCommunityCourse`)

The starter traces an array maximum. When adapting it to another problem, update the trace, solution, examples, and quiz together. Use `--dry-run` to inspect the proposed files.

Optional per-problem animation variants live in
`packages/anim-animations/src/<id>/variants.json` (instead of editing the
central `problemVariants.json`).

**No generated registry conflicts:** `packages/anim-animations/manifest.json`,
`curated.generated.ts`, `publicCurated.generated.ts`, and
`web/src/plugins/_generated/{pluginMeta,pluginMetaSummary,courses}.ts`
are gitignored and refreshed automatically on `npm install`, `dev`, `build`,
`typecheck`, and `test` via `scripts/ensure-content-sync.mjs`. Never commit edits
to central course or manifest registries in a problem PR.

Verify:

```bash
npm run test:animations
npm exec --workspace web -- vitest run src/content/community/index.test.ts src/content/curatedQuizSpecificity.test.ts src/content/curatedCodeStudioParity.test.ts
```

---

## 2. Add a canvas panel

Canvas panels ship as isolated `@linearbits/sdk` platform modules under
`web/src/modules/learning/<kebab-id>/` instead of editing central registry
files.

Scaffold a new panel module:

```bash
npm --prefix web run new-panel -- pattern-hints "Pattern Hints" --category Practice
```

This creates (for `<id>`, here `pattern-hints`):

- `web/src/modules/learning/<id>/module.ts` — declares `defineModule` with a `panels` entry (`ext-pattern-hints-panel`, title, category, modes, icon, layout size, tier, accent, and lazy body loader)
- `web/src/modules/learning/<id>/PatternHintsPanelBody.tsx` — lazy-loaded panel React component using `@linearbits/sdk/ui`

Verify panel registry completeness and boot-graph hygiene:

```bash
npm exec --workspace web -- vitest run src/core/panelRegistryCoverage.test.ts src/surfaces/learning/panels/PanelBodyRouter.test.ts src/surfaces/learning/panels/extensions/index.test.ts
npm --prefix web run check:boundaries
npm --prefix web run check-orphans
```

---

## 3. Add an article or 3D Memory Room

### Drop-in articles

Scaffold an article with isolated per-article arc and cover storyboard JSON
files (without editing `article-arcs.json` or `article-visuals.json`):

```bash
npm --prefix web run new-article -- spatial-mind cache-lines "Why Cache Lines Matter"
```

This creates:

- `web/content/articles/<series>/<NN>-<slug>.md`
- `web/content/articles/<series>/scenes/<slug>.json`
- `web/content/articles/<series>/arcs/<slug>.json`
- `web/content/articles/<series>/visuals/<slug>.json`

Complete the article, scene descriptions, and artwork before importing. The [article authoring guide](../web/content/articles/AUTHORING.md) defines the required assets and review criteria. Then validate with:

```bash
npm --prefix web run articles:import
npm --prefix web run articles:check
```

### Drop-in 3D Memory Rooms

Hand-built 3D rooms under
`web/src/surfaces/learning/rooms-studio/rooms/<palace-id>/<room-id>/room.tsx`
are auto-discovered by `rooms/index.ts` via `import.meta.glob('./*/*/room.tsx')`.

Export `roomSpec` (or `default`) using `authoredRoom(...)` from your `room.tsx`
file without editing `rooms/index.ts`. Verify with:

```bash
npm --prefix web run rooms:check
npm exec --workspace web -- vitest run src/surfaces/learning/rooms-studio/rooms.test.ts src/surfaces/learning/rooms-studio/RoomScene.test.tsx
```

For Memory Room grammar and article authoring rules, see
[the article authoring guide](../web/content/articles/AUTHORING.md) and
[Memory Room Grammar v3.1](https://github.com/LinearBits/linear-memory-language/blob/main/docs/memory-room-grammar-v3-human-inference.md).

---

## 4. Add feature flags, settings tabs, or admin modules

Declare `featureFlags`, `settingsTabs`, and `adminModules` directly on your
module's `defineModule(...)` in
`web/src/modules/<domain>/<id>/module.ts`. All contributions are validated at startup,
isolated from sibling modules and core internals, and wrapped in per-module
error boundaries.

---

## 5. Add a backend API module & database migration

### Backend API module

Go API extensions live in `backend/internal/domains/<group>/ext_<name>/` (`--domain`, default
`enterprise`; `internal/archtest` admits only the declared domain groups), implement `app.Module`
(`Name()` and `Register(*http.ServeMux)`), and register in
`backend/internal/app/ext_<name>.go`:

```go
app.RegisterModule(app.ModuleSpec{
	Name:     "invoices",
	Category: "Operations",
	FlagDef: &featureflags.Definition{
		Key:         "ext_invoices_enabled",
		Description: "Invoices module.",
	},
	Requires: []string{"contacts", "billing"},
	Factory:  newInvoicesModule,
})
```

Setting `FlagDef` auto-registers the `ext_*` flag and defaults `Flag` to `FlagDef.Key`.
`app.RegisterModuleFactory(name, factory, requires...)` is the same without a
switch or category. Modules can use `backend/shared/extkit` (`HandlerKit`,
`RegisterResourceRoutes`, `PGKVStore`, `MemoryDocumentStore`) for auth/flag
gating and REST CRUD boilerplate, and optionally implement:

- `app.ClosableModule` (`Close() error`) for resource teardown on shutdown
- `app.WorkerModule` (`StartWorkers(ctx, run)`) for supervised background loops drained by `Service.Close`. Core subsystems use the same contract: a core handler that implements `StartWorkers(ctx, run)` (`app.WorkerSource`, by convention in the package's `workers.go`) has its loops started in `coreModules()` order, and a standalone worker object is listed on its module's `workers:` field in `core_modules.go`. `worker.go` lists only loops no core module owns
- `app.HealthModule` (`CheckHealth(ctx) error`), which automatically mounts `GET /api/ext/<name>/_health`; `/readyz?detail=1` and `Admin → Platform → Modules` run every module's check concurrently with a two-second limit, and a failing module never fails core readiness
- `app.PrivacyModule` (`PrivacyPlan() privacy.Plan`, by convention from the module's own `privacy_plan.go`), which the loader registers in the account-data plan (`backend/internal/platform/privacy`) when the module mounts, confined to its `public.ext_<module_snake>*` tables and `ext_<module_snake>` export keys, so GDPR Art. 17 erasure and Art. 20 portability cover them without editing core plans
- `app.SearchableModule` (`Search(ctx, query, limit) ([]extcontract.SearchHit, error)`) to contribute extension hits to unified `GET /api/search` whenever the module switch is on
- `app.NotifyModule` (`NotificationSpec() extcontract.NotificationSourceSpec` + `SetNotifier(extcontract.Notifier)`) to register its source in `GET /api/notifications/sources` and emit persistent notifications into `NotificationCenter`

`Requires` names the modules this one builds on: other registered modules or
core modules from [`core_modules.go`](../backend/internal/app/core_modules.go)
such as `billing`, `jobs`, or `learning`. Core names are reserved for core
modules. A required name that is neither fails startup, as does a cycle or a
`Flag` that is not a registered feature flag. Factories run after the factories
of the modules they require. When a required module is not mounted (its
factory returned `nil`, it was skipped itself, or a core subsystem is not
configured), the dependent factory never runs, so it cannot subscribe to events
or start work. `Admin → Platform → Modules` lists such a module as not
mounted, with the reason.

The module switch is `Flag` together with the switch of every module it
requires: an extension module's own chain, and a core module's product flag
(`learning` follows `learn`, `jobs` follows `jobs`, `billing` follows
`billing`, …). While the switch is off, the host answers every route of the
module except `_health` with 404, and `deps.Enabled(ctx)` reports false; check
it in event handlers and worker loops, which the host cannot pause for you.
A factory that returns `nil` to stay unmounted must decide that before it
subscribes to events or starts anything: the bus has no unsubscribe.
`deps.Required(name)` returns a mounted module named in `Requires`, so a module
can call the module it builds on in-process through an interface that module
exports. Extension modules close in reverse mount order, so a module closes
before the extension modules it requires.

`ModuleDeps` supplies `DB`, `Config`, `Sessions` (`app.SessionResolver`), `Gate`
(`featureflags.Gate`), `Catalog`, `Events` (`*domainevents.Bus`), `Enabled`,
and `Required`. Resolve the
signed-in member with `deps.Sessions.ProfileFromRequest(ctx, r)`: answer a
non-zero status with the status and message it returned, and treat a profile
with `IsAnonymous` set as a guest, not a member. See
`extensions/study-journal/backend/` for a complete full-stack reference module.

Each module receives its own `ServeMux`, mounted under `/api/ext/<name>/`.
Patterns outside that prefix are never reached, so a module cannot shadow or
collide with a core route. A panic in a module handler returns HTTP 500 and is
logged with the module name. The registered name must match `Name()` and use
lowercase letters, digits, `-`, or `_`. Frontend extensions call these routes
with `host.fetch('/api/ext/<name>/...')`. `host.fetch` reaches only the module's own
`/api/ext/<backendApiModule>/` (the module `id` when `backendApiModule` is omitted) and any
manifest `apiScopes`; any other path rejects before a request is made.

```bash
npm run new-backend-module -- study_streaks --privacy --flag --category Learning --requires learning
npm run new-backend-module -- reading_list --entity items "Reading Item" --privacy --flag --category Workspace
```

The scaffold writes `backend/internal/domains/enterprise/ext_<name>/{handler.go,handler_test.go}`,
`backend/internal/app/ext_<name>.go` (setting `ModuleSpec.FlagDef` when `--flag` is set so
the `ext_*` switch is registered automatically, published in `GET /api/config/site`, and
toggleable in `Admin → Platform → Modules`), and with `--entity`, CRUD resource routes
backed by `backend/shared/extkit` (`PGKVStore` with Postgres + in-memory fallback), plus
(with `--privacy`) the module's `privacy_plan.go` plus the
migration that creates `public.ext_<name>_entries` in `backend/db/migrations/`;
run `make backend-sqlc-generate` only when you add or
change a query in `backend/db/queries/` (a migration alone no longer changes the
generated models). `--category` and `--requires` go into the
`ModuleSpec`; the scaffold warns about a required name that no core or
extension module has yet and refuses a core module name as the module's own.
The backend and migration scaffolds reject unknown options, missing option values,
and extra names before writing files; `--dry-run` previews their output.
`new-extension --backend` passes its `--category` on, and turns each pack
requirement that has a Go side (a core module's primary subsystem, or another
module's `backendApiModule`) into a Go requirement.

### React to core events

Subscribe at startup with the typed topics in `backend/internal/platform/domainevents`.
The scaffold subscribes in `NewHandler`; subscribing in the factory works too.
Check `deps.Enabled(ctx)` in the handler so a switched-off module ignores
events:

```go
func newStudyStreaksModule(deps app.ModuleDeps) (app.Module, error) {
	h := ext_study_streaks.NewHandler(deps.Sessions, deps.Events, nil)
	domainevents.Subscribe(deps.Events, domainevents.ProblemVerified, "study-streaks",
		func(ctx context.Context, event domainevents.Event[domainevents.ProblemVerifiedPayload]) {
			if deps.Enabled(ctx) {
				h.RecordSolve(ctx, event.Payload)
			}
		})
	return h, nil
}
```

| Topic | Payload | When |
| --- | --- | --- |
| `account.created` | `Method` (`password`, or `provider` for OAuth, phone, and wallet) | A sign-up creates an account; signing in, linking a provider, and accounts seeded at startup do not |
| `learning.recorded` | `AttemptID`, `ItemID`, `Kind`, `Correct` | Each attempt stored through `POST /api/progress/attempts` and each review grade |
| `problem.verified` | `ProblemID`, `Language`, `ContentVersion` | A hosted run is accepted as a verified pass; a replayed result is not republished |
| `lesson.completed` | `LessonID`, `CourseID` | A lesson reading is recorded complete |
| `course.completed` | `CourseID` | A course enrollment reaches verified completion |

Core publishes after its own write commits. Delivery is asynchronous and
best-effort on a bounded worker pool: a subscriber cannot slow or fail the
request, a panic is logged with the subscriber name, each call has a 10-second
context, and a full queue drops events instead of blocking. On shutdown the bus
delivers what is queued for up to five seconds, then discards the rest. A client
that retries an attempt batch can republish attempts that were already stored,
so deduplicate `learning.recorded` by `AttemptID`. Treat events as
signals and keep authoritative state in your own tables, reconciling from the
database when exactness matters. Payloads hold identifiers only; read anything
else from the database. In tests, create `domainevents.New(domainevents.Options{})`,
publish, and call `bus.Wait()` before asserting.

Adding a topic or a payload field is compatible. Renaming or removing one is
breaking and needs a deprecation period documented in this guide.

#### Durable topics

`account.created`, `credential.issued`, `ticket.replied`, `lesson.completed`
and `course.completed` are published with `domainevents.PublishDurable`: the
event is written to `platform.event_outbox` first, and a relay worker
(`event-outbox`, leased so every replica can run it) hands it to the same
subscribers. A full queue or a crash therefore delays these events instead of
losing them. The cost is **at-least-once delivery**: after a crash between a
subscriber running and the relay acknowledging, the event arrives again, so a
subscriber of a durable topic must be idempotent (key on `CredentialID`,
`CommentID`, `CourseID`, or the profile and lesson). An event that fails ten
leases, names an unknown topic, or no longer decodes is dead-lettered
(`dead_lettered_at`, `last_error`) for an operator; delivered rows are pruned
after seven days, and account erasure deletes the rows for the profile. Mark a new core topic durable in
`DurableTopics` (`topics.go`) and publish it with `PublishDurable`; a topic
that is not registered there still publishes best-effort. To make an event
commit or roll back with your own transaction, build the record with
`domainevents.EncodeRecord` and write it with `outboxpg.EnqueueTx(ctx, tx, rec)`.

### Conflict-free database migration

New migrations use a UTC timestamp prefix (`YYYYMMDDHHMMSS_<lower_snake_case>.sql`)
instead of competing for sequential numbers. Existing numbered migrations retain
their filenames and sort ahead of timestamped migrations.

```bash
npm run new-migration -- learn community_bookmarks
```

This writes `backend/db/migrations/learn/<YYYYMMDDHHMMSS>_community_bookmarks.sql`. List each new
table under its owning unit in `backend/db/ownership.yaml` (see
[DATABASE.md](DATABASE.md)). Verify with:

```bash
bash scripts/check-migrations.sh
GOWORK=off go -C backend test ./internal/domains/enterprise/ext_study_streaks ./internal/domains/identity/profile ./internal/app ./internal/platform/database ./internal/archtest
GOWORK=off go -C backend vet ./...
```

---

## 6. Install and author external packs

To scaffold a new standalone ("from-scratch") course pack with the unified
`PackCurriculum` + `PackLessonBook` contract, standard package exports (`.`,
`./curriculum`, `./navigation`, `./review`), `linearPad.pack` metadata, and
runnable lab verification, run inside the sibling
[LinearBits Courses](https://github.com/LinearBits/linear-courses) checkout (`../linear-courses`):

```bash
npm --prefix ../linear-courses run new-course-pack -- <pack-id> "Display Name" --lang python
```

Use `--dry-run` to preview the generated files, `--section "<Track Section>"`
to set the sidebar/catalog track section, `--lang <go|java|python>` for the
starter runnable lab language, and `--out <dir>` to override the default
output directory (`../linear-courses/courses/<pack-id>`).

Packs build against `@linearbits/sdk` (the pack contract at `./plugin` and the
course tooling at `./course-*`) and the animation runtime. The SDK is a
repository workspace and is not published to npm; the former
`@linearbits/plugin-sdk` npm package is retired. Sibling packs under
`../linear-courses/courses/` resolve `@linearbits/sdk` to `packages/sdk`
(`../linear-courses/scripts/prepare-linear-bits.mjs`, `web/vite.config.ts`,
`web/tsconfig.json`, and the `node_modules` links created by
`scripts/ensure-content-sync.mjs`), and `scripts/sync-installed-packs.mjs`
discovers both sibling courses and packs installed in `web/package.json`.

Both packages build compiled ESM with declarations in `dist`, so plain Node,
Vitest, and `nodenext` TypeScript consumers can import them. Their `build`
scripts run `tsc` and then add the explicit `.js` extensions Node requires to
relative imports (`scripts/add-import-extensions.mjs` for the SDK,
`packages/anim-runtime/scripts/add-import-extensions.mjs` for the runtime).
In-repo code never needs the runtime build: the runtime's exports carry a
`linearbits-source` condition that `tsconfig.base.json` enables through
`customConditions`, and the SDK and animation Vitest configs alias the runtime
to `packages/anim-runtime/src`.

npm publishes `@linear-anim/runtime` as `@linearbits/runtime`.
`packages/anim-runtime/` in this repository is the source of truth for the
public
[LinearBits/linear-runtime](https://github.com/LinearBits/linear-runtime)
mirror. Verify runtime changes with `npm run build --workspace @linear-anim/runtime` and the runtime tests. The npm package remains independent of the other workspaces. Package publication is a separate maintainer operation.

Course packs ship only by sibling pin: LinearBits builds the
`../linear-courses` commit named in `.github/workspace-revisions.json`, and
`linear-courses` pins the `linear-bits` commit whose SDK its packs
build against (`../linear-courses/scripts/source-revisions.json`, updated with
`npm run pin:linear-bits`). Neither side publishes packs or the SDK to npm or
installs tarballs, and each pack's `@linearbits/sdk` peer range stays within
the SDK's current major. To try an unreleased SDK change against the packs,
build them from your checkout with `node scripts/ensure-content-sync.mjs --force`.

A pack is a trusted npm package whose default export is declared with
`definePluginPack({ id, apiVersion: 1, version, ... })` and whose `package.json`
declares `@linearbits/sdk` in `dependencies`/`peerDependencies` (or
`"linearPad": { "pack": true }`). Installing the package in `web` is
all that is required: `scripts/sync-installed-packs.mjs` (run automatically by
`scripts/ensure-content-sync.mjs` on `npm install`, `dev`, `build`, and
`typecheck`) discovers every installed pack (`.`, `./navigation`, `./curriculum`,
and `./continuity`) and generates the gitignored manifests in
`web/src/lib/_generated/` and
`web/src/plugins/_generated/discoveredCurricula.ts` with zero manual
bridge files. Any dependency that exports all four study entries (`./toolkit`,
`./flashcards`, `./glossary`, `./cheatsheet`) is also listed in
`web/src/lib/_generated/discoveredStudyKits.ts` as a study kit, named by its
cheatsheet's `courseId` and `courseTitle`, and served lazily through
`host.courseStudy`.

Packs supply lazy animation loaders (`problems`, `variants`) and editor language
adapters (`languages`, including sandboxed `executeScratch` runners). Pages, nav
items, `⌘K` commands, search providers, Studio masthead actions, shortcuts,
hooks, canvas panels, settings tabs, admin modules, and client flags belong to
[in-tree platform modules](#in-tree-platform-modules) (`defineModule`). Use IDs with the
`ext-<pack-id>-` prefix. Published pack
exercises use normal Learn animations and server-graded checkpoints. Hosted
code-verification continues to use the attested corpus.

`npm --prefix web run build-plugin-meta` records each pack problem's title, difficulty and
variants, each pack's `trackSection`, and each pack language with the flags its
pack needs, in `web/src/lib/_generated/`. The sidebar, course map, editor,
scratch runner, problem registry, and problem briefs read those records instead
of importing packs, and load a pack only when one of its problems opens. A pack
problem's full metadata (summary, tags, complexities) sits in its own lazily
loaded `web/src/lib/_generated/packProblemMeta.ts`, so first-paint JavaScript
does not grow with pack size; the live catalog loads it beside its content
requests to give pack problems their tags and summaries. A pack that declares
`languages` is still imported with the editor.

For a content pack, export a separate descriptor typed as `PackCurriculum`
from your package's `./curriculum` entry (auto-discovered whenever `./curriculum`
is listed in your package's `exports`). Keep reference solutions
and checkpoint answers in this entry. Use the same pack ID and version in both
entries, place each canonical problem once, and use pack-owned IDs for courses,
topics, lessons, checkpoint items, and variants. Bump a checkpoint's
`contentVersion` when changing its questions or answers.

For a practice problem, the browser entry registers its public metadata and
lazy animation. The private curriculum entry places it in a topic and holds
the statement, prerequisites, reference solution, and optional `doodles`.
Set `requiredForCompletion: false` for supplementary exercises. Declare
`study.doodles` on its animation entry when the explainer is available, and
list related pack problems in `study.similar`. Use `study.brief` for the
problem book's authored statement and input/output example. The API serves the explainer
through the problem's solution access check. The catalog validates every
doodle scene and requires the last step to show the primary solution verbatim.

A topic can also list `lessons`: readings typed as `PackLesson`, each with a
`contentVersion` and at least one `PackLessonBlock`. Each topic shows its
lessons first, then its problems, then its checkpoints. A course made only of
lessons and checkpoints needs no animations, so its pack can declare just
`id`, `apiVersion`, `version`, and `displayName`. Lessons can use `heading`,
`prose`, `callout`, `code`, `list`, `steps`, `keyPoints`, `divider`, `image`
(HTTPS only), and `table` blocks. The catalog build rejects any other block kind.
Lesson text can include TeX math as `$…$` inline or `$$…$$` on its own line;
write `\$` for a literal dollar sign. A `code` block with `run` still offers
type-along practice. Hosted Run requires the lesson's snippet ID, language,
and source to match the attested runner corpus. The first-party Go, Java,
Python, and Mathematics packs contribute their labs to that corpus.

#### The lesson book standard

Every lesson, built-in or from a pack, opens in the same two-page notebook book
as a problem. The left page is the lesson's text and the right page is its
code. The right page starts at the lesson's practice heading: a `heading`
followed directly by a `code` block with `run`. Without one, it starts at the
heading before the first `code` block. The masthead has the problem's study
row: Animate, Memory Room, Games, Similar, Doodles, and the quiz. Each chip
shows only when the lesson has that feature. The `notebook_skin` flag switches
all lessons back to the classic reading view. To opt out a single lesson, add
it to `NOTEBOOK_SKIN_EXCLUDED_LESSON_IDS` in `notebookSkin.ts`.

A pack lesson must have a `prose` block for its text page and a `code` block
for its code page. End it with a level-2 heading starting with "Practice",
then the runnable `code` block, then `keyPoints`. A `prose` block renders as
one paragraph, so put each paragraph in its own block and bullets in a `list`
block. Add the study row with the optional `book` field (`PackLessonBook`):

| `book` field | Shows as |
| --- | --- |
| `definition` | Definition box around the lesson's first paragraph |
| `anatomy` | Annotated code-anatomy lines with token breakdown callouts |
| `nestedCircles` | Concentric scope/layer ring figure |
| `verbFlow` | Step-by-step action/verb flow figure |
| `comic` | Two-panel comic over the lesson's first `warn` callout |
| `quiz` | Quiz chip on the masthead, with 3 to 6 questions |
| `animation` | **Animate**: one doodle step with 2 or more frames (`array`, `grid`, `graph`, or `plot`) that plays on open |
| `doodles` | **Doodles**: 5 to 12 doodle steps, ending on one of the lesson's code blocks verbatim |
| `game` | **Games**: a Dojo game ID |
| `similar` | **Similar**: 1 to 6 item IDs from the pack or the catalog |

Courses built with `withCoursePractice` (Go, Java, Python) author their
`PackLessonBook` figures via `buildAuthoredCourseCurriculum` and add Animate and
Games by passing the result through `withCourseLessonStudy(curriculum, study)`
from `@linearbits/sdk/course-practice`, where `study` maps lesson IDs to
`{ animation, game }`. It refuses a key that names no lesson.

**Memory Room** appears when a room is published for the lesson's ID. Doodle
steps use the problem doodle engine. Its `plot` scene draws sampled curves,
holes, secant and tangent lines, Riemann bars, and shaded areas for math
courses. The catalog build checks every lesson against this standard and every
doodle step against the engine's layout limits. The API files `book` into the
lesson body as `notebookContent`, `notebookComic`, and `lessonBook`. The
Mathematics pack (`../linear-courses/courses/math`, `@linearbits/course-math`) is the reference implementation.

Lessons, problems, and checkpoints can list `prereqs`: IDs of other items in the
same pack that a learner finishes first. An item can require one declared later
in the pack. The catalog build and the API both reject a prerequisite outside
the pack.

The pack's courses appear in the sidebar under one track named after
`displayName`. Set `trackSection` on the pack, for example `'Mathematics'`, to
list that track under a section with that label. A label matching a built-in
section joins it, and any other label gets its own section. Without it, the
track appears under Courses. On the learner **Courses** page (`/learn/map`) that
track is one course and its catalog courses are the course's topics, shelved
under the same section label; `/learn/map/<track-id>` lists the topics and
`/learn/map/<course-id>` is a topic's syllabus. Content Studio's **Courses** tab
lists every catalog course by track with the pack that installed it, its live
counts, drafts and health.

`make community-dev` builds and applies the catalog automatically. For a
self-hosted production installation, generate the private artifact alongside
your frontend build from the same locked inputs:

```bash
mkdir -p .local/packs
(cd web && ../node_modules/.bin/vite-node scripts/generators/build-pack-catalog.mts ../.local/packs/catalog.json)
```

Mount the JSON on the Go API with `PAD_EXTENSION_CATALOG` set to its absolute
path and run the normal database migration and content-seed lifecycle. Build
the UI with the same package entries. When uninstalling a pack, uninstall the
npm dependency from `web` and regenerate the catalog. Applying an empty
catalog archives all pack-owned content and retains learner progress.

### Ship a first-party course pack

First-party course packs live in the sibling [LinearBits Courses](https://github.com/LinearBits/linear-courses)
repository (`../linear-courses/courses/*`) and are linked into `node_modules` by
`scripts/ensure-content-sync.mjs` for `web` and `backend/packs/catalog.json`. To add a pack or
update an existing course in `../linear-courses`:

1. Update or add the workspace under `../linear-courses/courses/<slug>/` and verify it with `npm run check` in `../linear-courses`.
2. Pin the updated `linear-courses` commit in `.github/workspace-revisions.json`, run `node scripts/ensure-content-sync.mjs --force`, and regenerate `backend/packs/catalog.json` via `npm --prefix web run build-pack-catalog`.
3. Commit the updated `../linear-courses` changes, and in `linear-bits` commit `.github/workspace-revisions.json`, `backend/packs/catalog.json` and `backend/packs/released-ids.json`.

`ensure-content-sync` rebuilds a sibling pack when a digest of its `src`,
`scripts`, `package.json` and `tsconfig.json` changes, and `--force` rebuilds
every one. The content generators (`build-pack-catalog`, `export-content-sql`,
`export-browse-taxonomy`, `pull-content-snapshot` and `export-tech-skills`)
refuse a sibling checkout that is not at its pinned commit or has uncommitted
changes, so committed artifacts always come from the pinned sources. Set
`LINEARBITS_ALLOW_UNPINNED_SIBLINGS=1` to turn that into a warning while you
draft a change, and regenerate from the pinned commit before committing.

For language packs, `buildLanguageCurriculum` from `@linearbits/sdk/plugin` combines an
authored source, pack ID and version, chapter checkpoints, migrations, practice
references and lesson study data. Set `chapterOptions.useQuestionCountAsMinutes`
to time chapter checkpoints by question count. Otherwise the checkpoint estimate
or a five-minute default applies.

For third-party registry packs outside `../linear-courses`:

```bash
npm install @linearbits/<package>@<version> --workspace web
npm --prefix web run build-pack-catalog
```

The Learn image builds the workspace tree directly, and the API image copies
the committed catalog and sets `PAD_EXTENSION_CATALOG` to it, applying it at startup when its digest changes. `check-pack-catalog`, part of
`check:generated` and of the `make ship` preflight for both services, fails when
the committed catalog no longer matches the installed packs. Nightly full CI runs
it with the other content checks against the pinned siblings (the
`content-pipeline-gates` job in `.github/workflows/nightly-full-ci.yml`, also
triggered by the `run-full-ci` PR label), and
`node scripts/release/content-gates.mjs --base <ref>` runs the same checks before a
release whenever the pins, catalog, seeds or content sources changed since
`<ref>`. The build also
refuses a checkpoint whose questions changed under the same `contentVersion`,
prerequisite cycles, and anything else the API would refuse at startup. To
remove a pack, remove its directory or dependency and its README row, then regenerate
the catalog: the next API start archives the pack's content and keeps learner
progress.

Go, Java, Python, and Mathematics are all auto-discovered from
`../linear-courses/courses/*` (and `web/package.json` for external registry packs) by
`scripts/sync-installed-packs.mjs`. All four
packages expose `.`, `./curriculum`, `./navigation`, and `./review`, own their
lessons, `PackLessonBook` study figures, practice problems, replay diagrams,
doodles, related items, reference fixtures, and checkpoint banks, and are seeded
solely through `backend/packs/catalog.json`.

Each course in `../linear-courses` builds its README syllabus, study exports
(`./cheatsheet`, `./flashcards`, `./glossary`, and domain `./toolkit` authored
with `@linearbits/sdk/course-toolkit`; LinearBits' Course Workbench
renders all four, with the Tech Encyclopedia deck, through `host.courseStudy`),
CLI (`npm run cli` via `@linearbits/sdk/course-cli`), and interactive
local study suite from the same source. Use `npm run docs:build` after changing the course and
`npm run pages:build` to build its local course, chapter, lesson, problem,
checkpoint, flashcard, mock-exam, roadmap, glossary, bug-clinic, lab, and
domain-workbench pages in `preview/`. `npm run preview` serves
them on loopback. Set `LINEAR_COURSE_APP_ORIGIN` for the pages' Learn links.
Use `npm test` to execute the course's reference programs and check its pages.

Data Structures, Algorithms, and Design live alongside them in
`../linear-courses/courses/`. They declare
their tracks, topics, lessons, quizzes and course presentation in separate
package entries. The Algorithms repository also owns Algorithm Patterns and
the Two-Pointer Memory Class, plus the tool for authoring new Pattern lessons.
The Math repository holds the supplementary Essentials of Mathematics for CS notes.
Shared practice problems retain their canonical IDs, and the course repos
reference them from their curricula. The Interview Preparation view combines
the Data Structures, Algorithms and Design categories.

Each of the seven course packages exposes a `./review` inventory of its
lessons, practice problem IDs, available study materials, replay IDs, Similar
targets and checkpoints. `npm --prefix web run check:course-review`
compares these inventories with the installed curricula and records every
course-owned practice replay through the Learn runtime. Course previews use
the corresponding assets and resolve shared problems by their catalog IDs.

Keep course-authored content with its course. Language and Calculus practice
packs own their problem briefs, reference cases, replays, Doodles and Similar
lists. The interview courses own their reviewed relations, memory cards and
course-specific diagram and replay declarations. Shared simulator and playback
code, the canonical problem library and computed cross-course similarity are
composed in LinearBits. If a lesson links a practice problem in a `problemRef`
block, that authored link also appears in the notebook Similar menu unless
the course supplies a separate Similar list.

Pin their `linear-courses` commit as above. Run `npm --prefix web run export-content-sql`,
`npm --prefix web run export-browse-taxonomy` and the offline snapshot
checks when the underlying course data changes. These sources keep the existing
course, topic, item and assessment identities and continue through the normal
content seed. The seed refreshes an item an editor has not changed whenever
its source changes, lesson body included, and archives (never deletes) a
built-in item whose source is gone; the committed seed records those IDs so
later seeds keep them archived. Their packs' `navigation.json` aliases reach
the API's alias resolver (`backend/internal/platform/itemalias/foundation.go`,
pinned to `FOUNDATION_ITEM_ALIASES` and the seed's `public.item_aliases` rows).
The repositories provide `npm run pages:build` for offline review.

The Tech Encyclopedia uses the pinned `@linearbits/encyclopedia` package.
After updating it, run `npm --prefix web run export-tech-skills` to
sync the Go API catalog and, when the sibling `linear-mobile` checkout is
present, the native offline snapshot, which is committed there. Its repository
builds standalone category and entry pages from the same content. Its
`./course-links` table (`LESSON_LINKS`) adds "Learn it in a course" lesson links
to each entry and a chip row of entries to each linked lesson;
`web/src/content/encyclopediaLessonLinks.test.ts` fails when a link names an
entry or a lesson that the installed packs do not have.

The ERP's first-party add-ons (`@linearbits/label-templates`, `@linearbits/locale-egypt`, and `@linearbits/industry-packs`, declared with `defineAddon` and `linearbits.kind = "addon"`) live in `../linear-erp/addons/*`. The ERP suite mounts each one's `src/` by package name (`web/scripts/lib/siblingSuites.mjs`), and `../linear-erp/scripts/generators/build-erp-packs.mjs` embeds the locale and industry packs in the ERP's Go build (`npm run workspace:sync` runs it). An npm add-on installed in `web/package.json` is discovered into `DISCOVERED_ADDON_PACKS`. Scaffold one with `npm --prefix web run new-addon -- <addon-id> "Display Title" --target <module-id> --kind <templates|locale|industry-preset> --out <dir>`.

PriceTag Studio's built-in label templates use the `@linearbits/label-templates` package (`../linear-erp/addons/label-templates`). That package owns the template
catalogs, the label schema they are written in (re-exported by
`../linear-erp/web/modules/sales/price-tags/types.ts`) and their layout tests. Custom
templates, gallery preferences, rendering and the stock size catalog stay in
the module. After updating the package, run the module's tests:
`templates/catalogContract.test.ts` fails when the package's `STOCK_SIZES`
disagree with `catalog/sizes.ts` or a template's shapes would change when a
saved design loads.

Put course-specific upgrade declarations in the course repository's
`src/migrations/` and include them in the private curriculum descriptor.
An `adopt-course` declaration takes ownership of authorized built-in rows
without changing their IDs. A `move-course-progress` declaration maps
historical items, chapters, and editor drafts to the pack that replaced them.
The API verifies the declared owner and commits the migration alongside the
catalog update. A `rename-items` declaration maps a released lesson or
checkpoint ID of one course to the lesson or checkpoint that replaced it: the
API moves reads, results, bookmarks, notes, drafts and enrollment positions to
the new ID, archives the old row and resolves the old ID as an alias. Problem
and course IDs are permanent. `build-pack-catalog` keeps every ID a committed
catalog has published in `backend/packs/released-ids.json` and fails when a
released ID leaves its pack without a `rename-items` declaration; removing a
whole pack is still allowed. Export every `move-course-progress` and
`rename-items` declaration from the pack's `./continuity` entry as well: Learn
reads them there to send old routes and item IDs to their replacements, and
`build-pack-catalog` fails when that entry and the curriculum disagree. Keep released migration declarations intact, and add a
new declaration for a future upgrade. Shared database migrations follow
[Database](DATABASE.md).

After updating a language pack, regenerate the API catalog and check browse
taxonomy, the derived content seed, the offline snapshot, and runner
compatibility using the commands in [Build](BUILD.md) and [Testing](TESTING.md).

Content Studio shows pack-owned courses, topics, and items but refuses to edit
them: change them in the pack's repository and ship a new release. The pinned
pack sources and the catalog hold the pack's checkpoint answers. Keeping them out of the browser
bundle is what "private" means here. Both files are committed, so they are part
of this repository's source, including its source export, like the built-in
checkpoint answers in `backend/db/seeds/content_seed.sql`.

---

## Stability

`@linearbits/sdk` is the only contract between LinearBits and its extensions. Everything else, including `@/` modules, stores, and the per-kind
drop-in directories, is core and can change in any release.

- `HOST_API_VERSION` names the pack contract (`@linearbits/sdk/plugin`). Packs declare `apiVersion`, and the
  host rejects versions outside `SUPPORTED_API_VERSIONS` with a clear error.
- Additions keep the version: new optional fields and new exports.
- Removing or changing an existing field, export, event, or payload field is
  breaking. It requires a new `HOST_API_VERSION`, and the previous version stays
  in `SUPPORTED_API_VERSIONS` for at least one minor release so extensions can
  migrate. Document the migration in this guide.
- Type-only changes the SDK inherits from `@types/react` keep `HOST_API_VERSION`
  but bump the SDK minor version.
- `LINEARBITS_SDK_VERSION` (v3) names the platform module contract (`.`,
  `./addon`, `./ui`, `./testing`). The same rules apply: additions keep it,
  removals and changes bump it. See [Moving to SDK version 3](#moving-to-sdk-version-3).
- `packages/sdk/api/linearbits-sdk.api.d.ts` records the public declarations
  of every entry point, platform and pack alike. `npm run check:linearbits-sdk-api`
  fails when the SDK drifts from it. Accept an additive change with
  `node scripts/check-linearbits-sdk-api.mjs --update`; a removal or change
  additionally needs `--breaking` after the matching version bump.
- In 1.1.0 the former `@linear-pad/plugin-sdk` package merged into
  `@linearbits/sdk`: `@linear-pad/plugin-sdk` became `@linearbits/sdk/plugin`,
  its `./testing` became `./plugin/testing`, and its `./course-*` and
  `./micro-coding-authoring` subpaths kept their names under `@linearbits/sdk/`.
- Before the first release, the pack contract dropped its deprecated platform UI
  fields (`pages`, `navItems`, `commands`, `searchProviders`, `studioActions`,
  `shortcuts`, `hooks`, `panels`, `settingsTabs`, `adminModules`,
  `featureFlags`, and the `flag` module switch that named one of them), the
  `ExtensionHost` runtime (`useExtensionHost`, `useExtensionContext`, the
  extension events), `./plugin/ui`, and the `./plugin/testing` host harness,
  keeping `HOST_API_VERSION` 1 because no pack used them. Platform UI is
  declared with `defineModule`.

### Moving to SDK version 3

Version 3 removes parts of `@linearbits/sdk/ui` that no LinearBits page used, with
their helpers and types. The pack contract keeps `HOST_API_VERSION` 1, so course
packs need no change. A module that imports one of these names stops compiling:

| Removed | Use instead |
| --- | --- |
| `AnimatedCounter`, `interpolateCounter` | The number as plain text |
| `CountdownTimer`, `getCountdownParts`, `describeCountdown`, `formatCountdownCompact` | Nothing in the kit |
| `DocsButton` | `TextLink` |
| `Dropzone`, `validateDropzoneFile`, `formatDropzoneBytes` | Nothing in the kit |
| `FilterBar` | One `FilterPopover` for each field |
| `InputGroup`, `InputGroupAddon`, `InputGroupButton`, `InputGroupInput`, `InputGroupText` | `DataInput` for a value to copy or hide, otherwise `TextInput` in a `Field` |
| `InputOTP`, `sanitizeOtp`, `OTP_PATTERN_DIGITS`, `OTP_PATTERN_DIGITS_AND_CHARS` | `TextInput` with `autoComplete="one-time-code"` |
| `KeyValueFieldArray`, `SingleValueFieldArray`, `createFieldRow`, `createSingleValueRow`, `findDuplicateKeys` | Nothing in the kit |
| `LoadingOpacity`, `ShimmerLine` | `LoadingLine` |
| `MultiSelect` | `FilterPopover` for filters, or `ToggleGroup` with `type="multiple"` for a few choices |
| `MultipleCodeBlock` | Nothing in the kit |
| `PasswordStrengthBar`, `scorePasswordStrength`, `PASSWORD_STRENGTH_LABELS` | Nothing in the kit |
| `SelectionListState` | `Skeleton`, `AlertError` and `EmptyState` |
| `StateDot`, `StatusIcon` | `Chip` with a `tone` |
| `SteppedFlow`, `SteppedFlowHeader` | Nothing in the kit |
| `TraceWaterfall`, `buildTraceRows`, `formatTraceDuration` | Nothing in the kit |
| `TreeView`, `flattenTreeNodes` | Nothing in the kit |
| `useConfirmOnClose`, `DiscardChangesDialog` (gone since 2026-12-24, before the version changed) | `Sheet` with `dirty` and `busy`, and `SheetCancel` in its footer |

To keep a removed part, copy its file from `packages/design/src/ui/` at commit
`6378cf8ec` into your module, with its header, the small helpers it imports and the
[Supabase attribution](../ATTRIBUTIONS.md#supabase-studio--ui-patterns). The
`animate-shimmer-x` class went with `ShimmerLine`.

---

## 7. Before opening a pull request

Run the contributor preflight CLI to select fast checks for committed changes since the target branch diverged and for local edits:

```bash
npm run contributor:check
npm run contributor:check -- --base upstream/main --plan
```

Use `--base` for a different target ref, `--plan` to preview the commands, and `--all` to run every contributor check. Changes to Learn, `packages/shared/`, or the SDK include the Learn typecheck; backend changes run the tests of each changed Go package, and migrations also run the account export and erasure plan tests. The CLI also lists changed files outside the extension zones; pull requests that change them receive the `touches-core` label and need maintainer review. The CLI selects all checks when a shallow clone or source archive has no comparison base. Install the dependencies for optional app packages before checking changes to those packages. For feature behavior, add the affected focused checks from [Testing](TESTING.md#1-focused-iteration).
