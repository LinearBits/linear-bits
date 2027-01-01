# Admin console (in `web`, at `/admin`)

The learning product's back office runs inside the learner app at `/admin`. It is the console that
used to be the standalone `linear-admin` SPA on port 4322, ported into
`web/src/surfaces/platform/admin/` and trimmed to the modules this product owns.

The standalone News ops console (formerly `linear-apps/linear-admin`) is archived outside the
active workspace. Jobs, which now runs inside Learn at `/jobs`, is operated from this console's **Jobs** module. This
document is only about Learn’s in-app `/admin`.

## Reaching it

- **URL:** `/admin`, and `/admin/<module>` for a module directly (`/admin/content`,
  `/admin/billing-catalog`, …). Article publishing opens separately at `/admin/articles`.
- **In the app:** the header's **Dev** menu shows _Admin panel_ to an operator who may open it.
- **Deep links** survive a reload: `/admin/*` resolves to the console route, and the console's own
  router takes the rest of the path.
- **Mode switcher:** the shared green logo opens LinearBits, LinearJob (when available), and Admin
  (for authorized operators). It also appears in the collapsed sidebar and mobile header; leaving
  Admin preserves the console's unsaved-changes confirmation.

## Signing in

The console reuses the learner app's session. One sign-in, one cookie, one `/api/auth/me` — an
operator who is already signed in walks straight in.

A signed-out visitor sees **Sign in with LinearBits**, which opens the app's one sign-in panel
(`openAuthDialog({ tab: 'login', source: 'admin' })`), so Google and every other provider the app
offers work here too, and an OAuth round trip returns to the same `/admin/...` path. The console's
own password and phone-code form stays behind **Use password or phone** as a fallback. The
session-expired retry, the not-an-admin refusal and the viewing-as-user exit are unchanged.

The backend grants the sole `owner` role to the exact address in `PLATFORM_ADMIN_EMAIL`. The staff
domain defaults to `linearbits.com` and a fork can set its own with `PLATFORM_ADMIN_DOMAIN`. The
client reads the verified staff domain from the authenticated profile. The owner reaches every
module and manages scoped `admin` grants (including 1-click role presets) in **Admin Access** (`/admin/access`). Only verified
accounts on the configured staff domain can receive grants, and new admins start without module
access. Existing `support` and `editor` roles on that domain retain fixed nonfinancial scopes. A
bare legacy `is_admin=true` flag resolves to scoped `admin`. Revenue, Billing Catalog, Company Plans, Free Access, Growth, System, Modules, Admin Access, and Database remain owner-only; Audit log, Docs, and ML Lab may be delegated as **view-only** (`view`, never `manage`). Go handlers enforce module and
action boundaries on every request.

Every active platform staff account (`owner`, `admin`, `support`, and `editor`) receives zero-paywall
platform entitlements by default, whatever their stored plan: entitlement checks ask
`Profile.HasStaffEntitlements` (`hasStaffEntitlements` in `@linearbits/shared/permissions` on the
client), so paywalls, meters, checkout prompts, and the Pro catalog open for them without a
subscription, and `/api/billing/me` reports `is_admin: true`. Admin/operator UI and APIs remain
strictly gated by exact role and module grants.

A non-admin account is refused. A session currently _viewing as_ another user is refused until the
operator restores their own session.

## Environment

Set these in `web/.env` (see `.env.example`):

| Variable           | Required | What it does                                                |
| ------------------ | -------- | ----------------------------------------------------------- |
| `VITE_ADMIN_EMAIL` | no       | Pre-fills (and opens) the console's password fallback form. |

`VITE_ADMIN_EMAIL` does not control access. It is a build-time convenience: on Railway it is a
Dockerfile build arg (root `Dockerfile`), and `make ship-prod` forwards
`ADMIN_CONSOLE_EMAIL` from the deploy environment into `VITE_ADMIN_EMAIL`.

Local and deployed environments both use the shared sign-in panel, with the password field as the
fallback. Never add an admin password as a `VITE_` variable: Vite inlines those values into the
public client bundle.

## What is in it

Twenty-six built-in modules (plus any `adminModules` a platform module contributes), grouped
as the sidebar groups them (`ADMIN_MODULE_GROUPS` in `src/surfaces/platform/admin/shell/adminRegistry.tsx`):

| Group      | Modules                                                                          |
| ---------- | -------------------------------------------------------------------------------- |
| Content    | Content Studio, Pages & Docs                                                     |
| Operations | Interview ops, Jobs, Feedback, Community                                         |
| Customers  | Accounts, People, Revenue, Billing Catalog, Company Plans, Free Access, Growth   |
| Insights   | Product Analytics, ML Lab                                                        |
| Settings   | Site Config, Feature Flags, Templates, Admin Access                              |
| Platform   | System, Modules, Database, Audit log, Error reporting, Docs, ERP Platform Ops    |

Revenue, Billing Catalog, Company Plans, Free Access, Growth, System, Modules, Admin Access, and Database
are platform-owner only; Audit log, Docs, and ML Lab can be delegated read-only (`view`). Jobs opens with a Site Config **manage** grant (see
[Jobs operations](../web/src/surfaces/platform/admin/modules/jobs/README.md)). People rides the
Users grant and shows ERP accounts only to the owner or an `erp-platform` grant (see
[People and hiring](ARCHITECTURE.md#people-and-hiring-across-learn-jobs-and-the-erp)).

The News Command Center was **not** ported: it runs against another backend
(`VITE_NEWS_API_SERVER_URL`) and belongs to another product, so it stays in `linear-admin`, and
registry tests reject a `news` module id here. Job Operations moved the other way: Jobs runs on
Learn's own API, so `linear-admin`'s Job Ops panel (which proxied the retired standalone service) is
replaced by the native [Jobs module](../web/src/surfaces/platform/admin/modules/jobs/README.md).

### Module documentation

What each module does lives in a `README.md` beside its code. The shared chrome (header row, fixed
views, details sidebar, navigation, ⌘K), console-wide CSV exports, and the table of every operator
kill switch
([switching things on and off](../web/src/surfaces/platform/admin/README.md#switching-things-on-and-off))
are in the [console shell README](../web/src/surfaces/platform/admin/README.md).

| Module | Behaviour reference |
| --- | --- |
| Content Studio | [content](../web/src/surfaces/platform/admin/modules/content/README.md): record details, uploads, live defaults and staff controls on learner pages, Memory Rooms, catalog rules |
| Articles | [content/articles](../web/src/surfaces/platform/admin/modules/content/articles/README.md) |
| Pages & Docs | [pages](../web/src/surfaces/platform/admin/modules/pages/README.md) |
| Interview ops | [interview](../web/src/surfaces/platform/admin/modules/interview/README.md) |
| Jobs | [jobs](../web/src/surfaces/platform/admin/modules/jobs/README.md) |
| Feedback | [feedback](../web/src/surfaces/platform/admin/modules/feedback/README.md) |
| Community | [community](../web/src/surfaces/platform/admin/modules/community/README.md) |
| Accounts | [users](../web/src/surfaces/platform/admin/modules/users/README.md) |
| Revenue, Billing Catalog | [billing](../web/src/surfaces/platform/admin/modules/billing/README.md): Revenue, Billing Catalog, Content access, token prices |
| Company Plans | [companies](../web/src/surfaces/platform/admin/modules/companies/README.md): seat prices, companies, invoice-billed companies |
| Free Access | [comps](../web/src/surfaces/platform/admin/modules/comps/README.md) |
| Growth | [growth](../web/src/surfaces/platform/admin/modules/growth/README.md) |
| Product Analytics | [analytics](../web/src/surfaces/platform/admin/modules/analytics/README.md) |
| ML Lab | [ml](../web/src/surfaces/platform/admin/modules/ml/README.md) |
| Site Config | [config](../web/src/surfaces/platform/admin/modules/config/README.md) |
| Feature Flags | [flags](../web/src/surfaces/platform/admin/modules/flags/README.md) |
| Templates | [templates](../web/src/surfaces/platform/admin/modules/templates/README.md) |
| System | [system](../web/src/surfaces/platform/admin/modules/system/README.md), including the AI spend guards |
| Modules (`/admin/extensions`) | [extensions](../web/src/surfaces/platform/admin/modules/extensions/README.md) |
| Database | [data](../web/src/surfaces/platform/admin/modules/data/README.md) |
| Audit log | [audit](../web/src/surfaces/platform/admin/modules/audit/README.md) |
| Error reporting | [errors](../web/src/surfaces/platform/admin/modules/errors/README.md); the server collector and scrubbing in [clienterror](../backend/internal/domains/admin/clienterror/README.md) |
| Docs | [docs](../web/src/surfaces/platform/admin/modules/docs/README.md) |
| ERP Platform Ops | [erp](../web/src/surfaces/platform/admin/modules/erp/README.md) |
| Operations overview | [dashboard](../web/src/surfaces/platform/admin/modules/dashboard/README.md) |

### Growth: promo codes and referrals

`/admin/growth` is owner-only, reads and writes alike. Promo codes give a free first period (a
Stripe trial, not a coupon; the billing side is in [BILLING-ENGINE.md](BILLING-ENGINE.md#promo-codes)),
and referrals give a week, get a week. The tabs, fraud controls, audit actions and the learner side
are in [modules/growth/README.md](../web/src/surfaces/platform/admin/modules/growth/README.md).

### What each role actually sees

Module grants in `packages/shared/` (`@linearbits/shared`) mirror the Go guards. The fixed `ADMIN_PERMISSIONS` table covers
the support and editor scopes.

| Role      | Modules                       |
| --------- | ----------------------------- |
| `owner`   | Every module and Admin Access |
| `admin`   | Granted nonfinancial modules  |
| `support` | Accounts, Feedback, Community |
| `editor`  | Content Studio, Pages & Docs  |

Boundaries in that table that are easy to get wrong, written down:

- **Support manages Accounts, Feedback, and Community.** It has no Revenue or Billing Catalog
  access. Linear Apps Admin opens the Learn feedback inbox, carrying report and queue links into the
  same triage flow.
- **Accounts and Revenue are separate.** The Accounts grant permits user lookup. Revenue, billing
  records, plan overrides, refunds, and manual billing grants require the platform owner.
- **Account actions follow the admin tiers.** Suspending, reactivating and signing out an account
  follow the admin tiers (owner > admin > support and editor): an operator may act on their own tier
  and below, never above, so support cannot lock the owner out. Accounts → _XP_ follows the same
  tiers ([details](../web/src/surfaces/platform/admin/modules/users/README.md#suspension-sign-out-and-xp)).
- **Reading an account leaves a trail.** Opening an account's learning view, sign-in sessions or
  activity writes a `view` row to the audit log (resource `profiles`, the account as record,
  `after_json.block` = `learning`, `sessions` or `activity`), at most once per operator, account
  and block every 30 minutes, so reloads do not flood it. The rows show in the account's activity
  feed. A read whose row cannot be written is refused, as an export is.
- **An erased learner's comments stay down.** Account erasure overwrites the words with
  `[erased]` and clears the author from the comment and from its moderation audit rows; Community
  lists such a comment as deleted and refuses to restore it.
- **ERP Platform Ops is the one ERP platform admin.** `/admin/erp` opens for the platform owner and
  delegated admins with the `erp-platform` grant (`view` read-only, `manage` read-write); platform
  admins are granted only there, in **Admin Access**. Both the platform owner and delegated
  `erp-platform` staff also receive automatic access to the platform owner's ERP workspace (the
  seeded `LINEARBITS` workspace with its companies when present, or the internal **LinearBits
  Platform** system workspace `00000000-0000-4000-8000-000000000001` otherwise) at `/erp` with role
  permissions matching their grant (`tenant_admin` for owner / `erp-platform:manage`, `viewer` for
  `erp-platform:view`) and zero plan or trial limits. A delegate gets operator claims only on platform routes and the console's own
  operator calls; saving plans, granting tenant admin, editing SystemSetting, deleting a workspace,
  and browsing or exporting a workspace's records across tenants stay with the owner
  ([details](../web/src/surfaces/platform/admin/modules/erp/README.md)).
- **Staff controls on learner pages ride Content Studio.** Record details and the **Staff
  controls** button (verification, room status and defaults) appear only to the owner and admins
  with Content Studio view; changing anything needs manage, and the Free/Pro **Access** switch is
  owner-only. The live room and illustration default actions need Content Studio manage and are
  hidden during impersonation. Legacy editor and support roles get none of them
  ([details](../web/src/surfaces/platform/admin/modules/content/README.md)).
- **Admin Access.** A teammate first signs in to create an account on the configured staff domain
  and verifies it; an unverified address cannot be promoted. The owner can then add that account as
  a scoped admin, assign or revoke nonfinancial module grants, and remove its access. The sole
  platform admin is read-only in this editor. Each teammate links to their Audit log activity, and
  the selected teammate's panel lists role and module-grant changes.

## Adding a module

`AdminConsole` builds routes from `adminModules`. The sidebar, Home, and the command palette read
`ADMIN_MODULE_GROUPS` and `visibleAdminModules`. There is no second route table.

A **grantable** module (an `admin` role can receive view/manage):

1. Extend `AdminModuleId` and `ADMIN_MODULE_CATALOG` in `packages/shared/src/permissions.ts`.
2. Mirror the id in `AdminModuleIDs` in `backend/internal/platform/identitykit/roles.go` and gate the API
   handlers: reads at `view`, every write at `manage` (`CanEditPages`, `CanEditUsers`,
   `CanManageModule`). `CanManageUsers` and `CanManagePages` are view-level despite their names.
   List each new mutating route in `writeRoutes` in `backend/internal/domains/admin/admin/route_grants_test.go`;
   that matrix fails for an unlisted route and for any write a `view` grant can reach (the Feedback
   inbox applies the same rule in `backend/internal/domains/enterprise/feedback`, tested in `admin_grants_test.go`).
   `TestAdminModuleIDsMatchSharedCatalog` and `packages/shared/` `permissions.crossrepo.test.ts` keep
   those two lists equal.
3. Add a workbench under `src/surfaces/platform/admin/modules/<name>/`. The workbench must not import the
   registry (that cycle already bit Pages).
4. Add the module to `registeredModules` and to its group's `ADMIN_MODULE_GROUPS[].moduleIds` in
   `src/surfaces/platform/admin/shell/adminRegistry.tsx`. Group `moduleIds` are typed as registry ids; the
   exported `adminModules` is derived from them in sidebar order.
5. Update `src/surfaces/platform/admin/shell/adminRegistry.test.tsx` (group membership and order) and
   `src/surfaces/platform/admin/modules/access/accessGrants.test.ts` (catalog and registry stay in sync).

An **owner-only** module (`access`, `companies`, `comps`, `growth`, `system`) skips the grant catalog and the Go
grant id, sets `ownerOnly: true`, and uses the extra union on `AdminModule.id`. Financial modules
(`billing`, `billing-catalog`) keep their catalog ids for shared parity, but their `ownerOnly` flag
prevents a scoped grant from opening them. A view that rides another module's grant (`audit` →
`database`) sets `viaModule` instead; `canOpenAdminModule` checks that module, at `viaLevel` when it
is set (`jobs` rides `config` at `manage`, because every Jobs operator route needs Site Config
manage).

In-module controls use `useAdminPermission(moduleId, action)` for list, create, edit, and delete. It
checks the module grant and the support/editor action limit together. Use
`useAdminModulePermission(id, 'manage')` for a gate without distinct action types. Several modules
share the legacy `resource` (`config`, `data`); that axis is the support/editor fallback, not the
grant boundary.

`id` and URL `path` can differ (`database` → `data`). Lookup is by path (`getAdminModule`). Module
**titles** and catalog **labels** can differ on purpose (`Accounts` vs `Users`, `Revenue` vs
`Subscriptions & Revenue`) — update both when the operator-facing name should match. ⌥1–9 and ⌥0
open the first ten modules the signed-in operator can see, in sidebar order, from any console route
(`src/surfaces/platform/admin/shell/moduleShortcuts.ts`); the Home cards show the same positional keys.

## How it is wired

| Seam            | File                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------- |
| Route entry     | `src/shell/routing/pages/admin.route.ts` → `AdminEntryRoute.tsx` (`chrome.header: false`)   |
| Path parsing    | `src/lib/navigation/appRoute.ts` → `admin` page, nested family                              |
| Console root    | `src/surfaces/platform/admin/AdminConsole.tsx` — inside the app router (`AppRouter`, no basename)        |
| Sign-in gate    | `src/surfaces/platform/admin/shell/AdminGate.tsx`                                                        |
| Access rules    | `src/lib/adminAccess.ts` (re-exported to the console as `src/surfaces/platform/admin/shell/adminEnv.ts`) |
| Session adapter | `src/surfaces/platform/admin/shell/adminAuth.ts` — the app's auth plus `isAdmin`                         |
| Theme adapter   | `src/surfaces/platform/admin/shell/useTheme.ts` — delegates to the app's appearance store                |

Two rules keep the port isolated:

- The console may import from the app (`@/…`) through the seams above.
- **The app must never import from `@admin/…`.** The only edge from app to console is the one lazy
  `import()` in the route table, which is what keeps the whole back office — the Editor.js stack,
  the flow canvas, every workbench — out of a learner's bundle. `src/lib/adminAccess.ts` lives on
  the app side for exactly this reason: the app's nav needs the same access rule, so the rule cannot
  live inside `@admin`.

`eslint.config.js` enforces both halves: `no-restricted-imports` covers static specifiers in every
spelling (aliased and deep-relative), and an `import/no-restricted-paths` zone covers `import()` —
with `src/shell/routing/pages/AdminEntryRoute.tsx` exempted from that zone alone, so the single lazy edge stays single.

Admin-only API clients live in their own shared leaves — `packages/shared/src/api/adminUsersApi.ts`,
`packages/shared/src/billing/adminApi.ts` and `packages/shared/src/feedback/adminFeedbackApi.ts` —
and the console imports those subpaths directly. Learner code must not import them, so they stay out
of learner chunks (the `shared-boot` pin carries `billing/api`, not `billing/adminApi`).

### Two traps this port already fell into

Both are guarded now; both are easy to reintroduce.

1. **The barrel edge.** `EducatorCoachingPanel` imported the coaching client through the
   `@linearbits/shared` barrel. Because the panel was that module's only importer, rollup placed the
   shared module in the _Content Studio_ chunk — after which the barrel chunk statically imported
   the console, and the whole Editor.js stack (~124 KiB gzip) landed on the learner's first load.
   Fixed by a focused subpath plus a `shared-boot` chunk pin in `vite.config.ts`. The gates are
   `npm --prefix web run check-boot-imports` and `npm --prefix web run check:bundle-budget`; verify
   with `npx vite build` in `web/` and confirm no `ContentWorkbench-*` in `dist/index.html`.
2. **Shared class names.** The standalone SPA styled `.canvas-console` and `.studio-rack__channel`;
   the learner app owns both (`src/index.css`), and the console's stylesheet stays loaded after the
   operator navigates back — so a shared name silently restyles learner surfaces for the rest of the
   session. Console selectors are now `admin-`-prefixed or scoped to `.admin-console-bar`.

`/admin` is disallowed in `robots.txt` (generated — run `npm --prefix web run build-seo-assets` after
touching `src/lib/seo/routes.ts`, and `npm --prefix web run check:generated` catches a stale one) and excluded from the
service worker's navigation fallback, so it is neither indexed nor served from the offline shell.
The learner's global search and feedback hosts unmount on `/admin` so their ⌘K binding cannot fight
the console's command palette.

Release evidence belongs with the exact deployed commit; follow
[RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md).
