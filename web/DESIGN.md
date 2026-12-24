# LinearBits Learn — Design System (`Unified Crisp Studio`)

This document defines the committed visual language for `web/` and its mounted Learn sibling suites.

## Visual Direction

**Unified Crisp Studio** — calm, high-contrast, flat IDE/editorial chrome inspired by Linear and Supabase Studio:

- **Elevation budget:** 1 primary surface elevation (`--surface` card with crisp `1px` `--border` hairline over `--bg`). No nested card-inside-card stacks, no decorative `backdrop-filter` glassmorphism, no neon zero-offset glows, and no floating infinite drift animations.
- **Notebook separation:** The hand-drawn stationery/comic notebook look (`Excalifont`, ruled paper, wobble radii) stays strictly scoped to opt-in lesson **Study Spread** views — never leaking into workspace hubs, analytics, modals, or navigation chrome.
- **Color & themes:** All 21 generated presets (`src/styles/themes/raw/` → `scripts/generators/generate-themes.mjs`) flow through semantic tokens (`--bg`, `--surface`, `--surface-2`, `--border`, `--text`, `--text-2`, `--text-3`, `--accent`, `--accent-contrast`, `--good`, `--warn`, `--bad`, `--focus`). The default preset is **`archival-diorama`** (Warm Archival Diorama: linen `#f6f2e9` / walnut ink `#241e18` / verdigris sage `#1f6a56` in light mode; charcoal wood `#171411` / filament cream `#f2ece1` / luminous verdigris `#5ec29f` + tungsten brass `#dfb05c` in dark mode; `Fraunces` editorial display + `Inter` UI + `JetBrains Mono` code). Existing presets such as `mint-saas` remain selectable. Bespoke `.diorama-surface` grain, `.diorama-plate` shadowbox framing, and `Fraunces` display typography stay strictly scoped to **Memory Language surfaces** and the **My Learning dashboard** (`src/styles/archival-diorama.css`); code editors and dense data views stay razor-sharp. Never hardcode Tailwind pastel shades (`text-emerald-400`, `text-violet-300`, `text-cyan-300`) without semantic tokens — they fail in light mode.
- **Contrast floor:** WCAG AA ≥ 4.5:1 for body and secondary UI text, ≥ 3:1 for large text and focus indicators.
  - `--text-2` and `--text-3` are separate levels in every preset, and `--text-3` is already the faintest readable text: do not fade it further (`text-ink3/70`, `color-mix(… --text-3 …)`) for words or numbers.
  - Light `archival-diorama`: `--text-3: #645b50` (6.0:1 on `#f6f2e9`, 6.4:1 on `#fdfbf5`).
  - Dark `archival-diorama`: `--text-3: #9c9282` (5.5:1 on `#201c17`, 5.0:1 on `#2a241d`).
  - Light `mint-saas`: `--warn: #875d00` (5.26:1 on `#f3f3f3`, 5.84:1 on `#ffffff`).
  - Dark `mint-saas`: `--text-3: #999999` (5.31:1 on `#262626`), kept consistent between boot (`mint-saas.css`) and deferred (`tokens.css`).
- **First-paint syntax & semantic tint layer:** `src/index.css` (boot) and `src/styles/tokens.css` (deferred) stay synchronized on `--code-bg`, `--code-foreground`, `--code-highlight-bg`, `--code-line-num`, `--code-block-1..5`, `--code-token-{keyword,function,string,number,type,property,comment,operator,punctuation}`, semantic category tints (`--tint-{emerald,sky,violet,amber,coral}` with `-bg` and `-line`), and elevation helpers (`--surface-rim`, `--shadow-floating`). Public code surfaces render multi-hue syntax tokens via `<HighlightedCodeLine />` (`src/shell/landing/LandingCode.tsx`, backed by `src/shell/landing/landingCodeColor.ts`) instead of monochrome text or fallback green.

## Typography

- UI sans: `var(--sans)` (`Inter` with deduplicated system fallbacks).
- Code & tabular metrics: `var(--mono)` with `font-variant-numeric: tabular-nums`.
- **Readable floor:** `>= 12px` (`0.75rem`) for UI text, controls, chips, and badges. Reserve smaller sizes strictly for non-interactive dense diagram micro-labels.
- Single semantic heading hierarchy: one visible `<h1>` per page (noun title inside `WorkspacePageHeader`, never a hidden `sr-only <h1>` paired with a visible `<h2>` or a marketing slogan).

## Geometry, Layering & Motion

- **Radius:** Default control/card radius is `var(--radius)` (`0.375rem` / `6px` in `mint-saas`), `rounded-lg` (`8px`) for top-level shells/modals. Avoid mixing `20px` bubbles and `6px` controls on the same screen.
- **Z-index:** Always use `--z-*` tokens from `index.css` (`--z-chrome: 40` … `--z-modal: 100`). Modals must sit at `z-[var(--z-modal)]`, never `z-50`. Anchored popovers and toggletips portaled to `<body>` use `z-[var(--z-popover)]` (`400`) so they stay above the modal or toast that hosts their trigger; in-flow dropdowns use `--z-dropdown`.
- **Focus:** Every interactive element must show a crisp `2px` `--focus` / `--ring` `:focus-visible` indicator with offset. Never suppress `outline` without an explicit high-contrast replacement.
- **Breakpoints:** Prefer standard `640px`, `768px`, `1024px`, and `1280px` breakpoints; keep interactive controls ≥ `44px` on phones and coarse pointers.
- **Motion:** Honor `prefers-reduced-motion: reduce`; keep transitions short (`140–180ms`), functional, and tied to state change. Gate CSS motion with `motion-safe:`; JS-driven motion (rAF tweens, stroke drawing) checks `prefersReducedMotion()` from `@linearbits/design`. Dialogs enter with `animate-dialog-in`, side panels with `animate-sheet-in-right` / `-left`, and indeterminate bars with `animate-shimmer-x`.

## Chrome & Component Contracts

- Use `WorkspacePageHeader` from `@linearbits/design` for routed workspace pages (visible subtitle across desktop and mobile, single tab row with roving arrow-key navigation).
- Every `role="tablist"` must support ArrowLeft/ArrowRight/Home/End roving `tabIndex`.
- Every `role="dialog"` must set `aria-modal="true"`, trap focus, and dismiss on `Escape`.
- Prefer semantic `<button>` / `<a>` over clickable `<div>`, `<span>`, `<li>`, or `<tr>` elements.
- Replace empty `Suspense fallback={null}` on visible page sections with concise status placeholders.

## Studio Primitives (Supabase-derived)

The Apache-2.0 adaptations of Supabase Studio, `ui`, and `ui-patterns` live in `packages/design/src/ui/` (listed in `ATTRIBUTIONS.md`) and are re-exported by `@linearbits/sdk/ui`. Reach for them before writing a one-off:

- **Modality:** use dialogs for short, focused decisions and side panels for longer forms or detail views. `ConfirmationModal` covers confirmations that need context or callouts; `TextConfirmDialog` adds a type-to-confirm speed bump for destructive actions; `SectionedDialog` and `SidePanel` are the general shells. Header and confirm-button text repeat the action that opened the dialog.
- **Dirty-form dismissal:** keep every dismissal path enabled (Escape, backdrop, close icon, footer Cancel) and route them through `useConfirmOnClose`; a dirty form shows `DiscardChangesDialog` (`Keep editing` / `Discard changes`) instead of closing.
- **Inputs:** `InputGroup` for prefix/suffix addons, `DataInput` for copy/reveal values, `ExpandingTextArea` for chat and notes, `InputOTP` for one-time codes, `KeyValueFieldArray` / `SingleValueFieldArray` for repeatable rows, `MultiSelect` and `FilterBar` for multi-value pickers and property filters, and `ToggleGroup` for segmented choices.
- **States:** pick by context, as Supabase does. `EmptyStatePresentational` is for a first-run state with an action (use active wording, e.g. "Create a list"). Use `TableRowEmpty` / `NoSearchResults` for zero results inside data views, `SelectionListState` for picker loading, error, and empty states, `AlertError` for failures that need diagnostics, and `LoadingOpacity` / `ShimmerLine` / `LoadingLine` to show a refetch without moving the layout.
- **Feedback:** `CopyButton`, `CrossfadeIcon`, `SuccessCheck`, `AnimatedCounter`, `StateDot`, `SparkBar`, `CountdownTimer`, and `ShortcutTooltip` / `ButtonTooltip` (icon-only buttons keep an accessible name and `aria-keyshortcuts`).
