# Admin console shell

The console's boundaries, sign-in, access model and wiring are in
[docs/ADMIN-CONSOLE.md](../../../../../docs/ADMIN-CONSOLE.md). This file covers the chrome every
module shares (`shell/`), console-wide exports, and the operator switches the console exposes. Each
module's own behaviour is in the `README.md` beside it under `modules/`.

## Console chrome

- **One header row.** Every module renders `shell/ModuleHeader.tsx`: icon, title, subtitle, view
  tabs and page actions in a single 44px row. Canvas modules get it through `AdminConsoleBar`.
- **Fixed views.** A canvas module (`shell/console/AdminConsoleCanvas.tsx`) shows its panels in
  fixed views; nothing on the page rearranges them — no panel menu, collapse, maximize, reorder or
  layout reset. A preset earns a view tab only when it shows a panel the default and every earlier
  view do not (`distinctAdminViews`); presets that only reorder the same panels are not offered, and
  their help text joins the view that shows their panels. A module left with one view draws no tab
  strip, and that view's help joins the module's "About" card. The open view is remembered per
  module under the old layout key (any other state stored there is ignored). A panel keeps its state
  across a view switch only when it stays in the same column, so a switch that would remount a panel
  holding unsaved edits asks first. Lists use `shell/AdminTable.tsx` (sticky header, sortable
  columns, row selection); every CSV export goes through `lib/csv.ts`, which neutralises formula
  leads.
- **Details sidebar.** `AdminShell` mounts one `shell/detail/AdminDetailHost.tsx` around every
  module: a docked, resizable right column on `lg` and wider (width remembered per browser), a
  drawer over the content below that. Clicking an `AdminTable` row opens the record there — every
  column, the ones hidden at the current width included, plus Copy as JSON — unless the table passes
  `detail={false}`. A `detail` spec shapes the title, badges, body and footer actions; with
  `onRowClick` and no spec, the module's own surface opens instead. A table with `onRowClick`,
  `activeKey` and a spec lets the module's selection lead: the sidebar follows `activeKey`, and J/K
  select through `onRowClick`, so a refused selection (a cancelled discard prompt) never parts the
  two. J/K and the header arrows walk the list (not while a modal, popover or menu is open), Esc
  closes (except in a field outside the sidebar), a refetch re-renders the open record, and a route
  change, a tab switch, the list unmounting or the record leaving the list closes it. The width is
  capped at 45% of the viewport. Hand-built tables and card lists use `useAdminDetail()` from
  `shell/detail/adminDetailContext.tsx`. Sheets and dialogs mount `AdminDetailSuppress`, so a table
  inside a modal never opens a sidebar behind its scrim. A control inside a row (link, button,
  switch, a portalled menu) keeps its own click.
- **Eye buttons.** Explanatory copy lives behind `shell/InfoPopover.tsx` rather than in the layout.
  `ModuleHeader` shows the module's registry description and capabilities beside its title; every
  `AdminTabs` option carries `info`, and the eye after the tab strip explains the selected tab with
  the others in a collapsed list; cards and panels use `InfoButton`. `AdminDisclosure` collapses
  secondary content (raw payloads, long notes, advanced fields) until asked.
- **Metric cards.** `shell/StatCard.tsx` is the console's KPI card: toned icon tile, value, delta
  chip, and optional `TrendLine`, `BarStrip` or `ProgressRing` SVG, a link target and an eye button.
- **Where rows open.** Modules that already had a right-hand surface keep it: Accounts (the account
  workspace, whole-row click), Interview sessions and bookings, the Feedback reading pane, the
  Content catalog and structure editors, Templates' preview, Audit's entry sheet and the Database
  record sheet. Everything else opens the details sidebar, including Revenue's ledgers, customer
  payments and plan cards, Free Access gifts (period-used ring, Copy ID / Resend / Revoke),
  credential trust, community comments and reactions, Analytics record rows ("Filter to this…"),
  client error groups (triage in the footer), System alerts (Acknowledge), Site Config pending
  changes, flag history (Revert), calibration and prerequisite-audit rows, scene cards, the Free
  Practice list and Templates registry health notes. Hand-built lists use
  `shell/detail/useDetailRows.ts` (`rowProps` for rows, `cardProps` + `recordCardClass` for
  self-styled cards).
- **Navigation.** The header carries the application switcher, environment (Local,
  Dev/Staging/Preview, or a red Production), and search at every screen size. The sidebar lists
  Home, the owner's Operations overview, then the modules in six groups: Content, Operations,
  Customers, Insights, Settings, Platform. Below 1024 pixels the sidebar opens as a drawer. On
  larger screens it collapses to an icon rail, remembered per browser. Stars from Home appear as a Pinned
  group. The account button at the foot opens one menu: light/dark mode, keyboard shortcuts, back to
  LinearBits, and sign out (guarded against unsaved edits).
- **Home.** Home at `/admin` lists each operator's granted modules in the sidebar's six groups
  (Content, Operations, Customers, Insights, Settings, Platform), each card with its live one-line
  statistic and a View only mark where the grant cannot manage. A search narrows Home to one flat
  result list; a card's star pins the module to the top of the sidebar. The full operations
  overview at `/admin/overview` is platform-admin only (see
  [modules/dashboard/README.md](modules/dashboard/README.md)).
- **App-level links.** The console router follows app-level URL writes that stay under `/admin`
  (`navigateToAppUrl`, an extension's `host.navigate`), so a link from an extension panel to
  `/admin/erp` opens the module in place.
- **⌘K.** An empty query lists recent modules and commands (audit log, theme, shortcuts, back to the
  app, sign out). Record hits for accounts, feedback and interview sessions open in their own module
  when the viewer can open it, otherwise in Database. Record search needs Database view.
- **`?`** opens the keyboard shortcut list anywhere except in fields and on Feedback, which has its
  own list.
- **Scrollbars** are thin across the console (`.admin-app-shell`), so "always show scrollbars" no
  longer draws grey bars between the sidebar, rails and editors.

## Exports

Pages & Docs, Plan templates, and Admin Access export CSV of the listed rows; every export writes
the audit row first and makes no file if it fails. The surface list is `consoleExportSurfaces` in
`backend/internal/domains/admin/admin/console_export_audit.go`, each gated exactly as the list it
exports. Additional audited CSV surfaces cover `analytics_telemetry` (`Analytics` view),
`billing_plan_features`, `billing_usage_limits` (`BillingCatalog` view), and
`billing_content_access` (`ContentAccess` view).

## Switching things on and off

Every operator kill switch the console exposes, and where it lives:

| What                                                                                                                               | Where                                    | Effect                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Product surfaces (21+ release flags)                                                                                               | Feature Flags                            | See [FEATURE-FLAGS.md](../../../../../docs/FEATURE-FLAGS.md); reason required, audited, reset-to-default per flag.                                                                         |
| AI Coach access for customers                                                                                                      | Feature Flags → AI Coach customer access | Starts off for customer accounts; an authorized Flags manager can open it after live admin testing. The Cloud AI coach master switch still closes access for everyone.                     |
| Which plan includes a feature (Dojo, arcade, boards, scheduling, scenes, memorization, runner, saved learning, extra solutions, …) | Billing Catalog → Pro features           | One switch per plan and add-on offer over the plan grant rules; reason required, one audited save per feature. The API, `/api/billing/me`, the learner app and the pricing page follow it. |
| Free solution languages                                                                                                            | Site Config → Solution languages         | Languages every viewer reads; the rest belong to the Extra solutions feature. At least one stays free.                                                                                     |
| Which courses and problems are Pro                                                                                                 | Billing Catalog → Content access         | Course and problem `premium_content` paywalls in one audited save with a reason; a Pro course makes its problems Pro except the curated free set. Offer-only walls are read-only there.    |
| A metered token action                                                                                                             | Billing Catalog → Token prices           | Off takes the action off the meter and its surface returns to pre-token gating; cost edits apply live.                                                                                     |
| A usage limit (runs, debug traces, packs, assessments, boards, board guests, booking links, AI coach, certificate claims)          | Billing Catalog → Usage limits           | Per-plan and per-add-on amount, reset period, and on/off; one audited save per meter. Off returns the surface to its plan gate.                                                            |
| Plans, offers, services, paywalls                                                                                                  | Billing Catalog (each row's _Active_)    | Inactive rows stay listed so they can be switched back on.                                                                                                                                 |
| An account                                                                                                                         | Accounts → Suspend / Reactivate          | Reason required, sessions revoked on suspend.                                                                                                                                              |
| Content items, pages, scenes, rooms                                                                                                | Content Studio / Pages & Docs            | Publish / unpublish; plan templates archive / restore.                                                                                                                                     |
| Daily platform report                                                                                                              | Site Config                              | Pause, reschedule, recipients, send now (owner only).                                                                                                                                      |
| Job board ingest (a company board, a feed)                                                                                         | Jobs → Sources                           | Board polling on/off keeps its roles without refreshing them; a feed off stops its polls. Only United States feeds can be switched on.                                                     |
| A Jobs posting on the board                                                                                                        | Jobs → Moderation                        | Hide takes it off for good; Restore puts it back under a chosen role category. Neither is undone by the IT-only sweep.                                                                     |

Token prices, learn-token wallets and their seeding rules are in
[modules/billing/README.md](modules/billing/README.md#token-prices-and-learn-token-wallets).
