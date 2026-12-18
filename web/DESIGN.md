# LinearBits Learn — Design System (`Unified Crisp Studio`)

This document defines the committed visual language for `web/` and its mounted Learn sibling suites.

## Visual Direction

**Unified Crisp Studio** — calm, high-contrast, flat IDE/editorial chrome inspired by Linear and Supabase Studio:

- **Elevation budget:** 1 primary surface elevation (`--surface` card with crisp `1px` `--border` hairline over `--bg`). No nested card-inside-card stacks, no decorative `backdrop-filter` glassmorphism, no neon zero-offset glows, and no floating infinite drift animations.
- **Notebook separation:** The hand-drawn stationery/comic notebook look (`Excalifont`, ruled paper, wobble radii) stays strictly scoped to opt-in lesson **Study Spread** views — never leaking into workspace hubs, analytics, modals, or navigation chrome.
- **Color & themes:** All 20 generated presets (`src/styles/themes/raw/` → `scripts/generators/generate-themes.mjs`) flow through semantic tokens (`--bg`, `--surface`, `--surface-2`, `--border`, `--text`, `--text-2`, `--text-3`, `--accent`, `--accent-contrast`, `--good`, `--warn`, `--bad`, `--focus`). Never hardcode Tailwind pastel shades (`text-emerald-400`, `text-violet-300`, `text-cyan-300`) without semantic tokens — they fail in light mode.
- **Contrast floor:** WCAG AA ≥ 4.5:1 for body and secondary UI text, ≥ 3:1 for large text and focus indicators.
  - Light `mint-saas`: `--warn: #875d00` (5.26:1 on `#f3f3f3`, 5.84:1 on `#ffffff`).
  - Dark `mint-saas`: `--text-3: #9a9a9a` (5.38:1 on `#262626`), kept consistent between boot (`mint-saas.css`) and deferred (`tokens.css`).
- **First-paint syntax & semantic tint layer:** `src/index.css` (boot) and `src/styles/tokens.css` (deferred) stay synchronized on `--code-bg`, `--code-foreground`, `--code-highlight-bg`, `--code-line-num`, `--code-block-1..5`, `--code-token-{keyword,function,string,number,type,property,comment,operator,punctuation}`, semantic category tints (`--tint-{emerald,sky,violet,amber,coral}` with `-bg` and `-line`), and elevation helpers (`--surface-rim`, `--shadow-floating`). Public code surfaces render multi-hue syntax tokens via `<HighlightedCodeLine />` (`src/shell/landing/LandingCode.tsx`, backed by `src/shell/landing/landingCodeColor.ts`) instead of monochrome text or fallback green.

## Typography

- UI sans: `var(--sans)` (`Inter` with deduplicated system fallbacks).
- Code & tabular metrics: `var(--mono)` with `font-variant-numeric: tabular-nums`.
- **Readable floor:** `>= 12px` (`0.75rem`) for UI text, controls, chips, and badges. Reserve smaller sizes strictly for non-interactive dense diagram micro-labels.
- Single semantic heading hierarchy: one visible `<h1>` per page (noun title inside `WorkspacePageHeader`, never a hidden `sr-only <h1>` paired with a visible `<h2>` or a marketing slogan).

## Geometry, Layering & Motion

- **Radius:** Default control/card radius is `var(--radius)` (`0.375rem` / `6px` in `mint-saas`), `rounded-lg` (`8px`) for top-level shells/modals. Avoid mixing `20px` bubbles and `6px` controls on the same screen.
- **Z-index:** Always use `--z-*` tokens from `index.css` (`--z-chrome: 40` … `--z-modal: 100`). Modals must sit at `z-[var(--z-modal)]`, never `z-50`.
- **Focus:** Every interactive element must show a crisp `2px` `--focus` / `--ring` `:focus-visible` indicator with offset. Never suppress `outline` without an explicit high-contrast replacement.
- **Breakpoints:** Prefer standard `640px`, `768px`, `1024px`, and `1280px` breakpoints; keep interactive controls ≥ `44px` on phones and coarse pointers.
- **Motion:** Honor `prefers-reduced-motion: reduce`; keep transitions short (`140–180ms`), functional, and tied to state change.

## Chrome & Component Contracts

- Use `WorkspacePageHeader` from `@linearbits/design` for routed workspace pages (visible subtitle across desktop and mobile, single tab row with roving arrow-key navigation).
- Every `role="tablist"` must support ArrowLeft/ArrowRight/Home/End roving `tabIndex`.
- Every `role="dialog"` must set `aria-modal="true"`, trap focus, and dismiss on `Escape`.
- Prefer semantic `<button>` / `<a>` over clickable `<div>`, `<span>`, `<li>`, or `<tr>` elements.
- Replace empty `Suspense fallback={null}` on visible page sections with concise status placeholders.
