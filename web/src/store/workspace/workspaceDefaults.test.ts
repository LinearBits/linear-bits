/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  applyStoredAppearanceBeforePaint,
  migrateStoredDarkThemeToLightDefault,
  normalizeWorkspaceDefaults,
  patchDefaults,
  readStorageDefaults,
  saveDefaults,
  THEME_MIGRATED_LIGHT_KEY,
} from './workspace';
import { DEFAULTS_KEY } from './workspaceConstants';

describe('workspace appearance defaults', () => {
  afterEach(() => {
    localStorage.removeItem(DEFAULTS_KEY);
    localStorage.removeItem(THEME_MIGRATED_LIGHT_KEY);
    document.documentElement.classList.remove('dark', 'cb');
    document.documentElement.setAttribute('data-theme', 'mint-saas');
  });

  it('normalizes theme and palette onto workspace defaults', () => {
    expect(
      normalizeWorkspaceDefaults({
        theme: 'dark',
        palette: 'cb',
        density: 'ultra',
        themePreset: 'mint-saas',
        layoutPreset: 'TraceFocus',
        autoplay: true,
        snap: false,
      }),
    ).toMatchObject({
      theme: 'dark',
      palette: 'cb',
      density: 'ultra',
    });
    expect(normalizeWorkspaceDefaults({}).theme).toBe('light');
    expect(normalizeWorkspaceDefaults({}).palette).toBe('default');
  });

  it('persists theme patches for every route to reuse', () => {
    patchDefaults({ theme: 'dark', palette: 'cb' });
    expect(readStorageDefaults()).toMatchObject({ theme: 'dark', palette: 'cb' });
    saveDefaults(
      normalizeWorkspaceDefaults({
        theme: 'light',
        palette: 'default',
        density: 'compact',
        themePreset: 'mint-saas',
        layoutPreset: 'TraceFocus',
        autoplay: false,
        snap: false,
      }),
    );
    expect(readStorageDefaults().theme).toBe('light');
  });

  it('does not materialize unset slices when patching', () => {
    patchDefaults({ theme: 'dark' });
    const stored = readStorageDefaults();
    expect(stored.theme).toBe('dark');
    expect(stored.themePreset).toBeUndefined();
    expect(stored.palette).toBeUndefined();
  });

  it('applies light before paint when nothing is stored', () => {
    applyStoredAppearanceBeforePaint();
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('rewrites a stored dark default to light once', () => {
    patchDefaults({ theme: 'dark' });
    migrateStoredDarkThemeToLightDefault();
    expect(readStorageDefaults().theme).toBe('light');
    expect(localStorage.getItem(THEME_MIGRATED_LIGHT_KEY)).toBe('1');

    patchDefaults({ theme: 'dark' });
    migrateStoredDarkThemeToLightDefault();
    expect(readStorageDefaults().theme).toBe('dark');
  });

  it('applies stored dark theme before paint after the light migration has run', () => {
    localStorage.setItem(THEME_MIGRATED_LIGHT_KEY, '1');
    patchDefaults({ theme: 'dark' });
    document.documentElement.classList.remove('dark');
    applyStoredAppearanceBeforePaint();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('never assigns an unknown preset during boot', () => {
    localStorage.setItem(DEFAULTS_KEY, JSON.stringify({ themePreset: 'retired' }));
    applyStoredAppearanceBeforePaint();
    expect(document.documentElement.dataset['theme']).toBe('mint-saas');
  });

  it('applies stored dark theme before paint', () => {
    localStorage.setItem(THEME_MIGRATED_LIGHT_KEY, '1');
    patchDefaults({ theme: 'dark', palette: 'cb', themePreset: 'mint-saas' });
    applyStoredAppearanceBeforePaint();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.classList.contains('cb')).toBe(true);
  });
});
