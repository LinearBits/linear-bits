# Shell

`web/src/shell/` owns host chrome, routing, global providers and layout shells; it holds no feature
verticals. Its place in the layer graph is in [the architecture](../../../docs/ARCHITECTURE.md#learn-web-layers).

## App chrome

Every routed app page shares one header (`src/shell/chrome/AppHeader.tsx`) and one platform
sidebar, the unified rail (`ErpSidebarHost` in `../linear-erp/web/apps/erp/shell`). Both read the
same module registry (`defineModule` manifests), so a new module appears in the rail, the 9-dots
launcher and the header without chrome code of its own. The header shows the app icon, app name
and active section or page title beside the launcher (`AppContextSlot` and `AppContextNav.tsx`).
From 1024px, where the rail replaces the global pills,
the app's sections also run as tabs across the header's centre; below that the name opens a menu
of them, so a phone moves inside an app without opening the rail drawer. Learn Studio links to
Practice when the viewer can open Practice Plans, then groups My Scratch, Learning Analytics and
Certifications under My Tools. The compact menu lists these destinations directly. The global navigation
drawer expands the active destination group and lets each submenu collapse independently. Parent
destinations stay reachable from their own link or button. A module that portals its
own navigation into the header (`AppHeaderModuleNav`, as Jobs does) takes the centre of the
main row between app identity and global actions. On phones the module supplies its own compact
navigation. Pages without an owning app and ERP revisions without app navigation keep the plain
label. A page's own tools (its tabs, pager, filters, progress) go in the header's page bar with
`AppHeaderPageBar`, never in a second bar stacked under the header: Rooms Studio, Memory Alphabet,
Mind Maps, the Memory House HUD, the Full-Stack Hub, the article reader and the Animation Hub
toolbar all do. The page bar leaves the app's section tabs in place, renders in place when
there is no header (tests,
embeds, previews), and is portalled out of the page, so pass the class that carries the page's
CSS tokens (`.rooms-studio-chrome`, `.ma-chrome`, …). An extension that cannot import `shell/`
takes a host callback instead (`toolbarHost` on `AnimationHub`).

## Public landing chrome (`shell/landing/`)

All Level 1 (`/`, `/company`), Level 2 (`/home`, `/jobs/overview`, signed-out `/jobs`, `/erp/site`,
signed-out `/erp`), and Level 3 (`/erp/product/*`, `/erp/solutions/*`, `/erp/pricing`) public
landing pages across `linear-bits`, `linear-job`, and `linear-erp` share one `LandingShell`
(`src/shell/landing/LandingShell.tsx`). It renders a single sticky header (`LandingHeader.tsx`)
with the 3-pillar switcher (`Learn`, `Linear Jobs`, `Open ERP`), `⌘K` search, theme toggle, and
session-aware account controls (`AuthButton` for signed-in members; `Sign in` + workspace CTA for
guests), a 3-level wayfinding bar (`LandingBreadcrumb.tsx`), and a compact 4-column footer
(`LandingFooter.tsx`). `useLandingViewerState` exposes signed-in status, plan tier (`free`/`pro`),
staff role, and feature-flag gates so signed-in members never see guest CTAs, demo forms, or
redundant pricing pitches.

Use the shared `--studio-*` properties in `web/src/index.css` for workspace navigation.
The desktop header is 44px high (40px in ultra mode), with 32px controls, 30px navigation
rows and 28px nested rows. The rail uses `--studio-rail-w` (216px, resizable 180–340px when
pinned open) or `--studio-icon-rail-w` (48px). On phones and coarse pointers the header grows
to 48px and interactive rows and controls to 44px. Keep the current workspace visible when space is
tight, collapse secondary labels first, and retain accessible names for icon buttons.

Both the unified platform rail (`ErpSidebarHost`) and the Admin Console sidebar (`AdminShell`)
share the Supabase-style 3-mode control (`Expanded`, `Collapsed`, `Expand on hover`, defaulting to
`Expand on hover`) anchored in the bottom footer (`SidebarControlMenu` in `@linearbits/design`)
and synced with `Settings → Appearance`. In `Expand on hover` mode the rail reserves only the 48px
icon strip in layout flow and floats open over content after a ~120ms hover-intent delay with zero
layout shift. Pages follow a 4-tier smart collapse policy: marketing and standalone pages hide the
rail (`sidebar: false`); full-canvas and inner-sidebar screens (open coding problems, 3D worlds,
Memory House, Rooms Studio, Tech Encyclopedia, Experiments, Games, Resume Editor, ERP workflow
canvas) hide the persistent rail to 0px (`sidebarHidden: true` or runtime gate) and summon it as a
slide-over drawer from the header toggle or `[`; mid-density focus routes (`sidebar: 'immersive'`:
Articles, Dojos, BigO City reader, Scratch, Mind Maps, Animation Hub, Scene Book) auto-collapse
pinned `Expanded` mode to `Expand on hover`; standard hubs honor the user's saved mode.

The Tech Prep and Career rails are context-aware — showing only the active product's grouped links
with a top `ProductSwitcher`, one compact `Jump to… ⌘K` command trigger, Learn's `Courses & tracks`
disclosure collapsed by default, and Help & Support tucked into the bottom `?` footer popover. On
phones, the same workspace navigation opens from the header.

## Workspace layouts

Use the shared Studio tokens in `src/styles/tokens.css` for rails, selected rows, dividers, focus
and panel corners. Overview cards should use counts from the current user's data and link to the
matching view. The SDK's `EntityTablePage` offers Review alongside the table when it owns record
details. A module supplying `onOpenRecord` keeps its own detail route. On narrow screens, Review
opens the queue first and returns focus to the selected row when the detail view closes.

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
  and `/admin`), backed by `store/collab/collabBridgeStore.ts` (`useCollabSurface` in `hooks/`) so
  cold boot loads 0 KB of Yjs or realtime transport until a session is started, opened (`⌘⇧L`), or
  present in URL parameters (`?room=`, `?guestToken=`, `?canvas=`, `?poker=`).
- `RootCollabBridgeProvider` wraps `<AppFrame />` in `App.tsx` with stable identity slots and lazily
  mounts `GlobalCollabRuntime` as a sibling on demand so route switches preserve live collaboration
  across Problem Studio, Articles, 3D Rooms, Scratch, Canvases, and Interview/Study boards without
  remounting the workspace tree.
