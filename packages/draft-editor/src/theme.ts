/* ═══════════════════════════════════════════════════════════════════
   theme.ts — Stable class-name hooks for the Draft.js plugins.

   Every @draft-js-plugins plugin compiles its CSS modules to *hashed*
   class names at build time (e.g. `.t16lpgj`). Targeting those hashes in
   CSS is fragile — they change on every dependency bump.

   Instead we hand each plugin a `theme` of our own stable `dfx-*` classes
   (styled in DraftEditor.css). Two cases:

   • Toolbars / alignment — small, simple chrome. We replace the theme
     entirely with `dfx-*` classes and supply the (minimal) layout in CSS.
     The toolbars' show/hide + positioning is done via inline styles by
     the plugin, so only `position:absolute; left:50%` needs to live in CSS.

   • Emoji — large popovers with intricate internal layout. We
     spread the plugin's own `defaultTheme` (importable from the package
     root) and *append* a `dfx-*` hook to the few keys we restyle, so the
     built-in layout is preserved. (The toolbars' defaultTheme is only
     shipped as `.d.ts` with no runtime module, so it can't be imported.)
   ═══════════════════════════════════════════════════════════════════ */

import './globalShim';
import { defaultTheme as emojiDefaultTheme } from '@draft-js-plugins/emoji';
import type { DraftJsButtonTheme } from '@draft-js-plugins/buttons';

/** Append a stable hook class while preserving the plugin's default class. */
const append = (base: string | undefined, extra: string): string =>
  base ? `${base} ${extra}` : extra;

/* ── Toolbar buttons (shared by static + inline toolbars + alignment) ─ */
const buttonTheme: DraftJsButtonTheme = {
  button: 'dfx-btn',
  // The buttons package sets `${button} ${active}` when active, so this is
  // a modifier applied alongside `dfx-btn`.
  active: 'dfx-btn--active',
  buttonWrapper: 'dfx-btn-wrap',
};

export const staticToolbarTheme = {
  buttonStyles: buttonTheme,
  toolbarStyles: { toolbar: 'dfx-static-toolbar' },
};

export const inlineToolbarTheme = {
  buttonStyles: buttonTheme,
  toolbarStyles: { toolbar: 'dfx-inline-toolbar' },
};

export const alignmentTheme = {
  buttonStyles: buttonTheme,
  alignmentToolStyles: { alignmentTool: 'dfx-alignment-tool' },
};

/* ── Emoji (spread defaultTheme, append hooks) ─────────────────────── */
export const emojiTheme = {
  ...emojiDefaultTheme,
  emojiSelectButton: append(emojiDefaultTheme.emojiSelectButton, 'dfx-emoji-btn'),
  emojiSelectButtonPressed: append(
    emojiDefaultTheme.emojiSelectButtonPressed,
    'dfx-emoji-btn dfx-emoji-btn--pressed',
  ),
  emojiSelectPopover: append(emojiDefaultTheme.emojiSelectPopover, 'dfx-emoji-popover'),
  emojiSuggestions: append(emojiDefaultTheme.emojiSuggestions, 'dfx-emoji-suggestions'),
  emojiSuggestionsEntryFocused: append(
    emojiDefaultTheme.emojiSuggestionsEntryFocused,
    'dfx-suggestion--focused',
  ),
};
