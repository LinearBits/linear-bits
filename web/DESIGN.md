# LinearBits Learn — Design System (`Unified Crisp Studio`)

This document defines the committed visual language for `web/` and its mounted Learn sibling suites.

## Visual Direction

**Unified Crisp Studio** — calm, high-contrast, flat IDE/editorial chrome inspired by Linear and Supabase Studio:

- **Elevation budget:** 1 primary surface elevation (`--surface` card with crisp `1px` `--border` hairline over `--bg`). No nested card-inside-card stacks, no decorative `backdrop-filter` glassmorphism, no neon zero-offset glows, and no floating infinite drift animations.
- **Notebook separation:** The hand-drawn stationery/comic notebook look (`Excalifont`, ruled paper, wobble radii) stays strictly scoped to opt-in lesson **Study Spread** views — never leaking into workspace hubs, analytics, modals, or navigation chrome.
- **Color & themes:** All 21 generated presets (`src/styles/themes/raw/` → `scripts/generators/generate-themes.mjs`) flow through semantic tokens (`--bg`, `--surface`, `--surface-2`, `--border`, `--border-strong`, `--text`, `--text-2`, `--text-3`, `--accent`, `--accent-contrast`, `--good`, `--warn`, `--bad`, `--focus`). The default theme mode and preset are dark **`mint-saas`** (`DEFAULT_THEME = 'dark'`, `DEFAULT_THEME_PRESET = 'mint-saas'` in `src/styles/themes/themePresets.ts`, inlined in `index.html`), aligned to Supabase Studio's OKLCH palette (dark obsidian `#131413` canvas / `#181a19` card / `#1e201f` secondary, translucent `7.5%` hairline borders, neutral `13.5%` `--border-strong`, `#edefee` primary text, `#4acd8b` emerald accent, `#006338` `--primary-solid` CTA plate; light `#fdfdfd` / `#ffffff`, `#030303` ink, `#0e7e4e` emerald). Alternate presets including `archival-diorama` remain selectable; bespoke `.diorama-surface` grain, `.diorama-plate` shadowbox framing, and `Fraunces` display typography stay strictly scoped to **Memory Language surfaces** and the **My Learning dashboard** (`src/styles/archival-diorama.css`), while code editors and dense data views stay razor-sharp. Never hardcode Tailwind pastel shades (`text-emerald-400`, `text-violet-300`, `text-cyan-300`) without semantic tokens — they fail in light mode.
- **Contrast floor:** WCAG AA ≥ 4.5:1 for body and secondary UI text, ≥ 3:1 for large text and focus indicators.
  - `--text-2` and `--text-3` are separate levels in every preset, and `--text-3` is already the faintest readable text: do not fade it further (`text-ink3/70`, `color-mix(… --text-3 …)`) for words or numbers.
  - **More contrast** (`data-contrast="more"` on `<html>`, in Settings and the account menu) strengthens small text and borders in every preset. It follows the system's contrast setting until the person chooses. `check:tokens` measures it.
  - Light `archival-diorama`: `--text-3: #645b50` (6.0:1 on `#f6f2e9`, 6.4:1 on `#fdfbf5`).
  - Dark `archival-diorama`: `--text-3: #9c9282` (5.5:1 on `#201c17`, 5.0:1 on `#2a241d`).
  - Light `mint-saas`: `--warn: #ac5800` (5.06:1 with `#ffffff`, 4.56:1 on `#f3f3f3`).
  - Dark `mint-saas`: `--text-3: #929292` (5.38:1 on `#1e201f`), kept consistent between boot (`mint-saas.css`) and deferred (`tokens.css`).
- **First-paint syntax & semantic tint layer:** `src/index.css` (boot) and `src/styles/tokens.css` (deferred) stay synchronized on `--code-bg`, `--code-foreground`, `--code-highlight-bg`, `--code-line-num`, `--code-block-1..5`, `--code-token-{keyword,function,string,number,type,property,comment,operator,punctuation}`, semantic category tints (`--tint-{emerald,sky,violet,amber,coral}` with `-bg` and `-line`), and elevation helpers (`--surface-rim`, `--shadow-floating`). Public code surfaces render multi-hue syntax tokens via `<HighlightedCodeLine />` (`src/shell/landing/LandingCode.tsx`, backed by `src/shell/landing/landingCodeColor.ts`) instead of monochrome text or fallback green.

## Typography

- UI sans: `var(--sans)` (`Inter` with deduplicated system fallbacks).
- Code & tabular metrics: `var(--mono)` with `font-variant-numeric: tabular-nums`.
- **Readable floor:** `>= 12px` for UI text, controls, chips, and badges. Root font size stays at `100%` (`16px`) across desktop and touch, with the Supabase Studio scale (`text-xs` = `12px`, `text-sm` = `13px`, `text-base` = `15px`). Reserve smaller sizes strictly for non-interactive dense diagram micro-labels. `check:small-text` counts the fixed sizes under 12px and fails when the count grows.
- Single semantic heading hierarchy: one visible `<h1>` per page (noun title inside `WorkspacePageHeader`, never a hidden `sr-only <h1>` paired with a visible `<h2>` or a marketing slogan).

## Geometry, Layering & Motion

- **Radius:** Default control/card radius is `var(--radius)` (`0.375rem` / `6px` in `mint-saas`), `rounded-lg` (`8px`) for top-level shells/modals. Avoid mixing `20px` bubbles and `6px` controls on the same screen.
- **Z-index:** Always use `--z-*` tokens from `index.css` (`--z-chrome: 40` … `--z-modal: 100`). Modals must sit at `z-[var(--z-modal)]`, never `z-50`. Anchored popovers and toggletips portaled to `<body>` use `z-[var(--z-popover)]` (`400`) so they stay above the modal or toast that hosts their trigger; in-flow dropdowns use `--z-dropdown`.
- **Focus:** Every interactive element must show a crisp `2px` `--focus` / `--ring` `:focus-visible` indicator with offset. Never suppress `outline` without an explicit high-contrast replacement.
- **Breakpoints:** Prefer standard `640px`, `768px`, `1024px`, and `1280px` breakpoints; keep interactive controls ≥ `44px` on phones and coarse pointers.
- **Motion:** Honor `prefers-reduced-motion: reduce`; keep transitions short (`140–180ms`), functional, and tied to state change. Gate CSS motion with `motion-safe:`; JS-driven motion (rAF tweens, stroke drawing) checks `prefersReducedMotion()` from `@linearbits/design`. Dialogs enter with `animate-dialog-in`, and side panels with `animate-sheet-in-right` / `-left`.

## Page Recipes

Pick one of four page types. `PageContainer` sets the width; do not invent another.

| Type      | `PageContainer size` | Header                           | Main button                 | Shape                                                                 |
| --------- | -------------------- | -------------------------------- | --------------------------- | --------------------------------------------------------------------- |
| Settings  | `small` (48rem)      | Title and one line of help       | In the card's footer        | One column of `FormCard`s                                             |
| List      | `default` (75rem)    | Title, then the filter row       | Right end of the filter row | Search and filters at the left of that row, then the table            |
| Detail    | `default` (75rem)    | Title, status and key facts      | Beside the title            | The record, with related work beside it                               |
| Workspace | `full`               | None; the top row names the page | On the top row              | A board, editor, canvas or wide data table that uses the whole window |

`large` (100rem) is for a dashboard or list whose columns do not fit in 75rem. Root text is 100% (`16px`), so 48, 75 and 100rem resolve to 768, 1200 and 1600px.

- **ERP width is the person's choice.** ERP pages open centred at 86rem; Shift W or View options switches to full width, and a saved choice wins. Do not fix a width on an ERP page, except the settings column.
- **One main button per page,** in the place its type gives it.
- **Tabs, by job.** Tabs under the page title change the address, so Back, reload and shared links work (`useQueryParam`; put ids or numbers there, never private names). `Tabs` inside a panel split one record. `ToggleGroup` changes how the same content looks. Never stack two rows of tabs.
- **Settings cards.** One `FormCard` per group: label and help on the left, control on the right, Save in the footer. Save waits for a change, and Cancel shows only then. A switch may save at once. Site config is the exception: it publishes one version of everything, so its panels share one Publish button and have no Save of their own.
- **Three empty states.** First visit: `EmptyStatePresentational` says what the page is for and offers the first step to people who may take it. A small panel inside a record keeps one quiet line instead. Nothing matches: keep the table, use `TableRowEmpty`, offer to clear the filters. Missing record: say it is gone and link back to its list.
- **Rare fields** go under one closed "Advanced options" section.

Every shared part is shown with its rule in the admin console under Docs → Application → Interface parts; add yours there when you add a part. Tools that cannot load the themes copy `@linearbits/design/components/tokens.css`.

## Chrome & Component Contracts

Shared controls carry their own appearance, keyboard focus, validation, and touch sizing in `@linearbits/design`. Keep landing rules scoped to the landing page. Use `bg-field` for text entry, `raised-control-surface` for choosers, `bg-primary-solid` with `text-primary-solid-foreground` for primary actions, and `bg-overlay shadow-floating-panel` for floating menus. The host and standalone utility sheets must scan the sources they actually render, including sibling packages.

- Use `WorkspacePageHeader` from `@linearbits/design` for routed workspace pages (visible subtitle across desktop and mobile, single tab row with roving arrow-key navigation).
- `Tabs` from `@linearbits/sdk/ui` is the one tab bar: it takes icons, locks and groups, and `unstyled` keeps its behavior on a surface with its own theme, such as a memory room.
- Every `role="tablist"` must support ArrowLeft/ArrowRight/Home/End roving `tabIndex`.
- Every `role="dialog"` must set `aria-modal="true"`, trap focus, and dismiss on `Escape`.
- Prefer semantic `<button>` / `<a>` over clickable `<div>`, `<span>`, `<li>`, or `<tr>` elements.
- Replace empty `Suspense fallback={null}` on visible page sections with concise status placeholders.

## Studio Primitives (Supabase-derived)

The Apache-2.0 adaptations of Supabase Studio, `ui`, and `ui-patterns` live in `packages/design/src/ui/` (listed in `ATTRIBUTIONS.md`) and are re-exported by `@linearbits/sdk/ui`. Reach for them before writing a one-off:

- **Modality:** use dialogs for short, focused decisions and side panels for longer forms or detail views. `ConfirmationModal` covers confirmations that need context or callouts; `TextConfirmDialog` adds a type-to-confirm speed bump for destructive actions; `SectionedDialog` and `SidePanel` are the general shells. Header and confirm-button text repeat the action that opened the dialog.
- **Match the question to the damage:**
  - Easy to put back: do it at once and offer Undo in a toast. Ask nothing.
  - Takes work to put back, or one small item of your own: `ConfirmDialog`, or `requestConfirm` outside React. Name the thing and what happens.
  - Gone for good and serious (a person's data, a workspace, live content, a raw database row): ask for its name with `TextConfirmDialog`, or `confirmText` on the admin console's `ConfirmDialog`.
  - Never use the browser's own `confirm` box.
- **Dirty-form dismissal:** give `Sheet` its `dirty` and `busy` state and use `SheetCancel` in the footer. Escape, the backdrop, the close icon and Cancel then all ask before edits are dropped, and nothing closes while a save runs.
- **Inputs:** `TextInput` or `TextArea` in a `Field` for plain values, `DataInput` for copy/reveal values, `ExpandingTextArea` for chat and notes, `FilterPopover` for filters with several values, and `ToggleGroup` for segmented choices.
- **States:** pick by context, as Supabase does. `EmptyStatePresentational` is for a first-run state with an action (use active wording, e.g. "Create a list"). Use `TableRowEmpty` / `NoSearchResults` for zero results inside data views, `AlertError` for failures that need diagnostics, and `LoadingLine` to show a refetch without moving the layout.
- **Feedback:** `CopyButton`, `CrossfadeIcon`, `SuccessCheck`, `SparkBar`, and `ShortcutTooltip` / `ButtonTooltip` (icon-only buttons keep an accessible name and `aria-keyshortcuts`).
