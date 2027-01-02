# Shell

`web/src/shell/` owns host chrome, routing, global providers and layout shells; it holds no feature
verticals. Its place in the layer graph is in [the architecture](../../../docs/ARCHITECTURE.md#learn-web-layers).

## App chrome

Internal Learn, Jobs, ERP, and Admin pages share one single-place chrome split: **Header** owns
identity, the 9-dots Product & App Launcher (on desktop; inside the mobile drawer on phones),
slash-separated context breadcrumbs (`[Workspace ▾] / [Company ▾] / Module` on ERP, `Tech Prep /
Page` on Learn, `Linear Jobs / Area` on Jobs, `Admin · Env / Module` on Admin), global `⌘K`
search, product context actions, a guest-only Theme toggle, notifications, and the Account menu
(owning Theme and Sign out). **Sidemenu** owns navigation and discovery: inline local filter,
`Home`, `Pinned`, product groups/categories/screens, and a footer with `SidebarControlMenu` and
Help (`?`, owning Keyboard shortcuts, Feedback, Tours, About/Company/GitHub — never Theme).

Learn places its primary destinations in the sidemenu (`TechPrepRail` + `AppSidebarLearnSections`)
and keeps `Start`, `CollabHeaderCapsule`, `AI Coach` (`⌘J`), and the focus timer Learn-only in the
header. Non-rail Learn pages retain `AppHeaderNav` pills.

Jobs puts `Track a job`, `Mock interview`, credits, and its streamlined settings/right-dock menu in
the header (`JobsAreaTabs` sits in the workspace body) and keeps work areas plus an inline filter
in the rail. ERP publishes `[Workspace ▾] / [Company ▾ (>1)] / Module` through
`AppHeaderContextPortal`. On workspace screens, `AppHeaderActions` hosts **Recent screens**,
**Quick calculator**, `+ New` and waiting approvals. Below 1024px these share the **Workspace
actions** menu. The ERP rail keeps the screen filter, collapse-all toggle, `Home`, `Platform Admin`
(when authorized), pinned screens and the app tree with expandable screen groups.
Admin moves Account (with Theme & Sign out) to
the header, removes recent-module pills and the focus timer, adds an inline module filter to the
rail, and keeps Shortcuts and `Back to LinearBits` in the footer Help (`?`) popover.
`HeaderQuickActions` uses ranked actions so labels can collapse on narrow desktop layouts.

Public landing pages, shared résumés, customer pages and ERP guest flows use their existing
landing or public shells. `WorkspaceFallbackNavigation` provides navigation when the ERP
suite is detached.

Individual workspace pages own at most one static single-row page header rendered inside the page
using `WorkspacePageHeader` from `@linearbits/design` (`icon`, static `<h1>`, concise `subtitle`,
optional `meta`, `eyebrow`, and `tools`, one compact tab row using `<nav aria-current="page">` for route links or ARIA
`role="tablist"` for in-page views, and trailing `actions`). `ErpPage`, the SDK `PageFrame`, the
Admin `ModuleHeader`, and the Jobs `JobsCommandRow`, `JobsSectionBar`, and settings shell all render
that header; add to it instead of drawing a new title row. Use `variant="section"` inside a page body
and `variant="inline"` inside a row that already has its own surface.

Learn Studio links to Practice Plans, My Scratch, Learning Analytics, and Certifications cleanly
through the persistent rail and tool menus. Extension toolbars (such as `AnimationHubRoute`) and
specialized reader chrome (such as `TechReaderToolbar` and `ReaderBar`) render directly inside the
page frame rather than portaling into `AppHeader`.

## Public landing chrome (`shell/landing/`)

The Learn home (`/`), company site (`/company`), Job overview (`/jobs/overview`, signed-out `/jobs`),
ERP overview (`/erp/site`, signed-out `/erp`), and ERP product, solutions, and pricing pages
across `linear-bits`, `linear-job`, and `linear-erp` share one `LandingShell`
(`src/shell/landing/LandingShell.tsx`). In the sticky header (`LandingHeader.tsx`), the logo
shows the current mode. Open it on desktop or mobile to switch between LinearBits Learn
(`/`), LinearBits Job (`/jobs/overview`), and LinearBits ERP (`/erp/site`). The company
landing uses Learn navigation. The center of the header provides a shortcut to Practice,
Find Roles, or Modules. On wide screens the other links for that product appear beside it.
The header also provides `⌘K` search, a theme toggle, and
session-aware account controls. Members see `AuthButton` and a workspace link. Guests see
`Sign in` and a product-specific action. The shell adds a 3-level wayfinding bar
(`LandingBreadcrumb.tsx`) and a compact 4-column footer (`LandingFooter.tsx`).
`useLandingViewerState` exposes signed-in status, plan tier (`free`/`pro`),
staff role, and feature-flag gates so signed-in members never see guest CTAs, demo forms, or
redundant pricing pitches.

The legacy `/home` address redirects to the Learn home, preserving queries and fragments.
The Learn landing presents the "Never forget an algorithm. Recall in seconds." hero with the
Memory Artist leaning over the live binary search console, followed by the live Triptych,
Recall Engine, Memory Language, Interview Prep loop, Animation Studio, Handcrafted Gallery,
and course catalog. A direct room visit starts the full tour. Learners can go straight from
recall to the [course map](../surfaces/learning/learn/map/README.md) or set their study pace
first. The timed mock returns to the practice plan after checkout. Only the learner’s Start
action begins a new timer.

Use the shared `--studio-*` properties in `web/src/index.css` for workspace navigation.
The desktop header is 40px high, with 30px header controls, 30px navigation
rows and 28px nested rows. The rail uses `--studio-rail-w` (216px, resizable 180–340px when
pinned open) or `--studio-icon-rail-w` (48px). On phones and coarse pointers the header grows
to 48px and interactive rows and controls to 44px. Keep the current workspace visible when space is
tight, collapse secondary labels first, and retain accessible names for icon buttons.

Both the unified platform rail (`ErpSidebarHost`) and the Admin Console sidebar (`AdminShell`)
share the Supabase-style 3-mode control (`Expanded`, `Collapsed`, `Expand on hover`, defaulting to
`Expand on hover`) anchored in the bottom footer (`SidebarControlMenu` in `@linearbits/design`)
and synced with `Settings → Appearance`. Their content is one anatomy from
`@linearbits/design/ui/SidebarFrame`: `SidebarFrame` (header, tools, labelled `nav`, footer),
`SidebarGroup`, and `sidebarRowClass` / `SidebarRowIcon` / `SidebarRowLabel` for each link. In `Expand on hover` mode the rail reserves only the 48px
icon strip in layout flow and floats open over content after a ~120ms hover-intent delay with zero
layout shift. Pages follow a 4-tier smart collapse policy: marketing and standalone pages hide the
rail (`sidebar: false`); full-canvas and inner-sidebar screens (open coding problems, an open
Memory room or world, Rooms Studio, Tech Encyclopedia, Experiments, Games, Resume Editor, ERP workflow
canvas) hide the persistent rail to 0px (`sidebarHidden: true` or runtime gate) and summon it as a
slide-over drawer from the header toggle or `[`; mid-density focus routes (`sidebar: 'immersive'`:
Articles, Dojos, the Memory System tabs, Scratch, Animation Hub) auto-collapse
pinned `Expanded` mode to `Expand on hover`; standard hubs honor the user's saved mode.

Tech Prep and Career group destinations for the active product. Both provide sidebar display
controls and Help in the footer. On phones, workspace navigation opens from the header.
The `g` shortcut opens a list of destinations with their second-key shortcuts.

On the Learn rail, **Find a page** searches the available destinations by name, description and
group. Enter opens a single match. Escape closes the finder. Pin a page to keep it visible in the
rail. The finder lists up to six recent destinations and hides entries that the viewer cannot access.
Pins and recent pages follow the sidebar's personalization settings.

## Workspace layouts

Use the shared Studio tokens in `src/styles/tokens.css` for rails, selected rows, dividers, focus
and panel corners. Overview cards should use counts from the current user's data and link to the
matching view. The SDK's `EntityTablePage` offers Review alongside the table when it owns record
details. A module supplying `onOpenRecord` keeps its own detail route. On narrow screens, Review
opens the queue first and returns focus to the selected row when the detail view closes.

## Résumé insight

[Linear Job](https://github.com/LinearBits/linear-job/tree/main/web/apps/jobs/shell/resume-insight)
owns the résumé reader, term matching and hover cards. The interview console consumes its
`ResumeDocument` through the host adapter. The skill catalog and its loading hook remain available
through `shell/resume-insight/` so both products read the same live vocabulary.

## Page scrolling

`App.tsx` keeps the header, banners, and navigation inside `.app-viewport`, which inherits
the dynamic viewport height from `index.css`. Page roots own vertical scrolling; their flex
ancestors must allow shrinking with `min-height: 0` and `min-width: 0`. Keep reading pages
in one vertical scroller, reserving nested scrollers for bounded panels such as tables and
editors. Section links and back-to-top controls target that page scroller. Loading failures,
missing pages, and disabled features use `.page-status-scroll` so their controls remain
reachable on short screens. Center oversized content with automatic margins rather than
centering it beyond the start of a scroll container.

Public and CMS pages restore the position belonging to each browser history entry. New
pages start at the top, while section links retain their anchor behavior. Restoration waits
for deferred content and stops when the visitor scrolls, touches, clicks, or uses the keyboard.
Application workspaces retain their own navigation policies.

Bound dialogs by their whole viewport footprint, including headings, tabs, and actions.
When a short screen cannot leave a usable body area, use one dialog scroller so every
control remains reachable; do not clip the footer behind a fixed-height body.

## Extension host

`shell/extensions/` hosts the course packs `scripts/sync-installed-packs.mjs` discovers and the
platform modules `lib/extensions/inTreeModules.ts` discovers: the unified `PlatformHost` runtime,
`/ext` catalog & `/ext/*` pack routes (`/apps/*` aliases to `/ext/*`), the 9-dots `AppLauncherSlot`,
`SettingsDialog`, `NotificationCenter`, URL-backed Studio masthead drawers
(`ExtensionStudioActions`, `?extdrawer=<id>`), unified `⌘K` palette commands & 1,500 ms
timeout-isolated search providers (`useExtensionSearch`), per-module error boundaries, and the hook
runner.

## Cross-surface collaboration chrome

- `AppHeader` mounts `CollabHeaderCapsule` in its LinearBits utility cluster (omitting `/erp`, `/jobs`,
  and `/admin`) as the single navigation entry point to the unified Collaboration Hub dialog
  (Overview, Boards & Rooms, Scheduling, Room & Share, People & Access, Chat & Feed, Comments, and
  Toolkit & Saved). It is backed by `store/collab/collabBridgeStore.ts` (`useCollabSurface` in
  `hooks/`) so cold boot loads 0 KB of Yjs or realtime transport until a session is started, opened
  (`⌘⇧L`), or present in URL parameters (`?room=`, `?guestToken=`, `?canvas=`, `?poker=`).
- `RootCollabBridgeProvider` wraps `<AppFrame />` in `App.tsx` with stable identity slots and lazily
  mounts `GlobalCollabRuntime` as a sibling on demand so route switches preserve live collaboration
  across Problem Studio, Articles, 3D Rooms, Scratch, Canvases, and Interview/Study boards without
  remounting the workspace tree.
