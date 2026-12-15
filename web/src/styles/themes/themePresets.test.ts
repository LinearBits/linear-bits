import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME_PRESET, normalizeThemePreset } from './themePresets';

describe('normalizeThemePreset', () => {
  it('normalizes case and falls back for unknown ones', () => {
    expect(normalizeThemePreset('Mint-SaaS')).toBe('mint-saas');
    expect(normalizeThemePreset('ocean')).toBe(DEFAULT_THEME_PRESET);
    expect(normalizeThemePreset('nope')).toBe(DEFAULT_THEME_PRESET);
    expect(normalizeThemePreset(7)).toBe(DEFAULT_THEME_PRESET);
  });

  it('never returns an inherited Object member for a prototype key', () => {
    for (const key of ['constructor', '__proto__', 'tostring', 'hasownproperty']) {
      expect(normalizeThemePreset(key)).toBe(DEFAULT_THEME_PRESET);
    }
  });
});
