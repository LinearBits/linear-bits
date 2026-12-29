# Shell

`web/src/shell/` owns host chrome, routing, global providers and layout shells; it holds no feature
verticals. Its place in the layer graph is in [the architecture](../../../docs/ARCHITECTURE.md#learn-web-layers).

## App chrome

Every routed internal app page shares one static global header (`src/shell/chrome/AppHeader.tsx`)
and one persistent platform sidebar, the unified rail (`ErpSidebarHost` in
`../linear-erp/web/apps/erp/shell`). The global header renders only the sidebar drawer toggle, the
Brand mark, `AppLauncherSlot`, and a static workspace label on the left; `HeaderQuickActions` in the
center of internal workspace routes (no scroll listener, no dynamic context breadcrumbs, no module
tab bar, no second subbar); and global utilities (`⌘K` search trigger, theme/density, and
`AuthButton` + trailing `AppHeaderActions`) on the right. Global navigation and destinations live in
the persistent left rail (`TechPrepRail`, `AppSidebarLearnSections`, `ErpSidebarContent`, and the
admin rail).

The Tech Prep header (`AppHeader` with `data-learn`) is shorter still, because its rail already names
the place and lists the destinations: the brand, one Start button, and icon buttons for search,
collaboration, the AI coach and notifications beside the account. It has no workspace label,
launcher, theme switch or GitHub link; the last two are in Help & Support, and the theme is in the
account menu as well. Where a page hides the rail and has no Back button, the header shows a
`Tech Prep / <page>` breadcrumb instead. Learn's horizontal nav pills (`AppHeaderNav`) and global
mobile drawer render only when `productMode === 'learn'`; `AppHeader` is not mounted on `/` or
`/home` (`LandingShell`), `/jobs/overview` or signed-out `/jobs` (`LandingShell`), shared
résumés (`/jobs/r/:slug`), company customer pages (including `/erp/stop-emails`), or ERP public
and guest flows (which render either `LandingShell` or headerless `PublicSiteFrame` /
`CompanyPage`). `WorkspaceFallbackNavigation`, guest account-menu copy, Help support actions, and
app-level overlays follow the same mode and external-page boundaries.

`HeaderQuickActions` offers what to do next in the current app and the focus timer. In Tech Prep it
is one split button (`HeaderStartMenu`): the best next step (resume, else due reviews, else a random
problem) with the other steps and the timer lengths in its menu. Due reviews keep their own button
beside it, and the timer shows only while one is set. Leave an action out where the page or sidebar
on screen already offers it, give each a `rank` so labels collapse to icons as the header narrows,
and keep it off phones, where the navigation drawer carries Continue and Reviews. The ERP adds its permission-aware `New` menu through `AppHeaderActions`, and the admin
console header shows the operator's recent modules in the same strip.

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

On `/home`, the Two Sum demo passes its first answer to the welcome dock. A direct room visit
starts the full tour. Learners can go straight from recall to the [course map](../surfaces/learning/learn/map/README.md)
or set their study pace first. The timed mock returns to the practice plan after checkout.
Only the learner’s Start action begins a new timer.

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

The Tech Prep and Career rails are context-aware — showing only the active product's grouped links
(for Tech Prep: Dashboard, Learn, Practice and Progress, from `learnRail.ts` in linear-erp) with a top `ProductSwitcher`, one compact `Jump to… ⌘K` command trigger, Learn's `Courses & tracks`
disclosure collapsed by default, and Help & Support tucked into the bottom `?` footer popover. On
phones, the same workspace navigation opens from the header. Every rail row answers a two-key shortcut,
`g` then its letter, shown in the row's tooltip and in the floating hint that `g` opens.

## Workspace layouts

Use the shared Studio tokens in `src/styles/tokens.css` for rails, selected rows, dividers, focus
and panel corners. Overview cards should use counts from the current user's data and link to the
matching view. The SDK's `EntityTablePage` offers Review alongside the table when it owns record
details. A module supplying `onOpenRecord` keeps its own detail route. On narrow screens, Review
opens the queue first and returns focus to the selected row when the detail view closes.

## Résumé insight (`shell/resume-insight/`)

Hovering over a term on any résumé says what it is, what to ask or be ready to answer, and where the
résumé uses it. Learn's interview console and every Jobs résumé view share this slice.

- `ResumeInsightLayer` wraps any drawing of a résumé and owns the one card. Give it the mapping and
  an `audience` (`candidate` or `interviewer`). Set `eager` where hovering is the point of the page;
  otherwise the encyclopedia loads on the first hover. `renderCard` replaces the card.
- `InsightText` marks terms in text you draw. Text that must stay untouched needs no marks: with
  `textHover` the layer reads the word under the pointer. `data-text-runs` on a container tells it
  that lines are split into runs, as a PDF's are.
- `ResumeDocument` is a plain reading view with all of this in place.
- `vocabulary.ts` knows skill names. An alias that is also an ordinary word belongs in
  `ORDINARY_WORDS`, or prose will read as software.

Nothing here calls a model. Explanations come from the encyclopedia while `tech` is on, and
otherwise from the `glossary` the upload's reading saved
([Reading an upload](../../../../linear-job/docs/ARCHITECTURE.md#reading-an-upload)).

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
