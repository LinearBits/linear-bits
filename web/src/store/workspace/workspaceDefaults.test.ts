/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  applyStoredAppearanceBeforePaint,
  normalizeWorkspaceDefaults,
  patchDefaults,
  readStorageDefaults,
  saveDefaults,
} from './workspace';
import { DEFAULTS_KEY } from './workspaceConstants';

describe('workspace appearance defaults', () => {
  afterEach(() => {
    localStorage.removeItem(DEFAULTS_KEY);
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
    expect(normalizeWorkspaceDefaults({}).theme).toBe('dark');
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

  it('applies dark before paint when nothing is stored', () => {
    applyStoredAppearanceBeforePaint();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('honors a saved light theme before paint', () => {
    patchDefaults({ theme: 'light' });
    document.documentElement.classList.add('dark');
    applyStoredAppearanceBeforePaint();
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(readStorageDefaults().theme).toBe('light');
  });

  it('never assigns an unknown preset during boot', () => {
    localStorage.setItem(DEFAULTS_KEY, JSON.stringify({ themePreset: 'retired' }));
    applyStoredAppearanceBeforePaint();
    expect(document.documentElement.dataset['theme']).toBe('mint-saas');
  });

  it('applies stored dark theme before paint', () => {
    patchDefaults({ theme: 'dark', palette: 'cb', themePreset: 'archival-diorama' });
    applyStoredAppearanceBeforePaint();
    expect(document.documentElement.dataset['theme']).toBe('archival-diorama');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.classList.contains('cb')).toBe(true);
  });
});
