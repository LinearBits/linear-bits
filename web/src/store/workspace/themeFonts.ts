import { ensureFontStylesheet, fontStylesheetHref } from '@/lib/runtime/externalFonts';
import { THEME_FONT_FAMILIES } from '@/styles/themes/catalog.generated';
import type { ThemePreset } from '@/styles/themes/themePresets';

/**
 * Load whichever Google Fonts `<link>` tags the selected preset requires.
 * Lives in the store layer rather than `src/styles/` so `src/styles/` stays a
 * pure universal token/stylesheet layer without runtime DOM imports.
 */
export function ensureThemeFontsLoaded(preset: ThemePreset): void {
  if (typeof document === 'undefined') return;
  for (const spec of THEME_FONT_FAMILIES[preset] ?? []) {
    const href = fontStylesheetHref(spec);
    ensureFontStylesheet(`theme-font:${href}`, href);
  }
}
