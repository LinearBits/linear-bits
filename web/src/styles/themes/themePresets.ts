/**
 * Theme id constants + normalizeThemePreset — no themeSources payload.
 * Safe for eager settings sync on boot; full registry stays for UI that needs swatches.
 *
 * The id lists come from ./catalog.generated, which scripts/generate-themes.mjs
 * derives from the raw stylesheets — adding a preset is adding a file, not
 * editing a list here. What stays hand-authored below is the part that is a
 * product decision rather than a fact about the tree: which preset is the
 * default.
 */

import {
  BASE_THEME_IDS,
  HYBRID_THEME_IDS,
  type BaseThemeId,
  type ThemeCatalogId,
} from './catalog.generated';

/* HybridThemeId is deliberately not re-exported here (nor from registry.ts):
   nothing in the app narrows to it, and a second export site for a symbol with
   no consumer is exactly what check-unused-exports counts. It stays available
   at its definition site in ./catalog.generated. */
export { BASE_THEME_IDS, HYBRID_THEME_IDS };
export type { BaseThemeId };

export type ThemePreset = ThemeCatalogId;

export const THEME_PRESETS: readonly ThemePreset[] = Object.freeze([
  ...BASE_THEME_IDS,
  ...HYBRID_THEME_IDS,
]);

export type Theme = 'dark' | 'light';
export const DEFAULT_THEME: Theme = 'dark';
export const DEFAULT_THEME_PRESET: ThemePreset = 'archival-diorama';
const THEME_PRESET_SET = new Set<string>(THEME_PRESETS);

export function normalizeThemePreset(value: unknown): ThemePreset {
  if (typeof value !== 'string') return DEFAULT_THEME_PRESET;
  const id = value.trim().toLowerCase();
  return THEME_PRESET_SET.has(id) ? (id as ThemePreset) : DEFAULT_THEME_PRESET;
}

export function isThemePreset(value: unknown): value is ThemePreset {
  return typeof value === 'string' && THEME_PRESET_SET.has(value);
}
