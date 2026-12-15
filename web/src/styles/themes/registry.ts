import { THEME_LABELS } from './catalog.generated';
import { themeSources } from './sources';
import {
  BASE_THEME_IDS,
  DEFAULT_THEME_PRESET,
  THEME_PRESETS,
  normalizeThemePreset,
  type BaseThemeId,
  type ThemePreset,
} from './themePresets';

export {
  BASE_THEME_IDS,
  DEFAULT_THEME_PRESET,
  HYBRID_THEME_IDS,
  THEME_PRESETS,
  normalizeThemePreset,
  type ThemePreset,
} from './themePresets';

export type ThemeMeta = {
  id: ThemePreset;
  label: string;
  swatch: string;
  kind: 'base' | 'hybrid';
};

export const THEME_META: readonly ThemeMeta[] = Object.freeze(
  THEME_PRESETS.map((id) => ({
    id,
    label: THEME_LABELS[id],
    swatch: themeSources[id]?.swatch ?? 'oklch(0.5 0 0)',
    kind: (BASE_THEME_IDS.includes(id as BaseThemeId) ? 'base' : 'hybrid') as 'base' | 'hybrid',
  })),
);

export function getThemeSource(value: unknown) {
  const preset = normalizeThemePreset(value);
  return themeSources[preset] ?? themeSources[DEFAULT_THEME_PRESET];
}
