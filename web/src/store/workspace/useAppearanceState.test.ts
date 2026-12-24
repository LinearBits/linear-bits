/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import * as themeCss from '@/styles/ensureThemeCss';
import { useAppearanceState } from './useAppearanceState';
import {
  readStorageDefaults,
  saveDefaults,
  normalizeWorkspaceDefaults,
  patchDefaults,
} from './workspace';
import { DEFAULTS_KEY } from './workspaceConstants';

vi.mock('./themeFonts', () => ({ ensureThemeFontsLoaded: vi.fn() }));

function seedSaved(theme: 'light' | 'dark', palette: 'default' | 'cb') {
  saveDefaults(normalizeWorkspaceDefaults({ theme, palette }));
  return readStorageDefaults();
}

describe('contrast', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.removeItem(DEFAULTS_KEY);
    document.documentElement.removeAttribute('data-contrast');
  });
  const systemAsks = (more: boolean) =>
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: more && query.includes('prefers-contrast'),
    }));

  it('follows the system until the reader chooses, then keeps the choice', () => {
    systemAsks(true);
    const { result, unmount } = renderHook(() => useAppearanceState(null, readStorageDefaults()));
    expect(document.documentElement.getAttribute('data-contrast')).toBe('more');
    expect(readStorageDefaults().contrast).toBeUndefined();

    act(() => result.current.setContrast('standard'));
    expect(document.documentElement.getAttribute('data-contrast')).toBe('standard');
    unmount();
    const again = renderHook(() => useAppearanceState(null, readStorageDefaults()));
    expect(again.result.current.contrast).toBe('standard');
  });

  it('applies a system change at once, but never over a choice', () => {
    let more = false;
    let announce = () => {};
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: more && query.includes('prefers-contrast'),
      addEventListener: (_: string, listener: () => void) => {
        if (query.includes('prefers-contrast')) announce = listener;
      },
      removeEventListener: () => {},
    }));
    const { result } = renderHook(() => useAppearanceState(null, readStorageDefaults()));
    expect(result.current.contrast).toBe('standard');
    more = true;
    act(() => announce());
    expect(result.current.contrast).toBe('more');
    act(() => result.current.setContrast('standard'));
    act(() => announce());
    expect(result.current.contrast).toBe('standard');
  });
});

describe('useAppearanceState share-link persistence', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.removeItem(DEFAULTS_KEY);
    document.documentElement.classList.remove('dark', 'cb');
    document.documentElement.setAttribute('data-theme', 'mint-saas');
  });

  it('keeps browser chrome on the app background when the viewer changes mode', () => {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.setAttribute('media', 'all');
    const sheet = document.createElement('style');
    sheet.textContent = ':root { --bg: #fcfcfc; } :root.dark { --bg: #171717; }';
    document.head.append(meta, sheet);
    try {
      const { result } = renderHook(() => useAppearanceState(null, { theme: 'light' }));
      expect(meta.content).toBe('#fcfcfc');
      act(() => result.current.setTheme('dark'));
      expect(meta.content).toBe('#171717');
    } finally {
      sheet.remove();
      meta.remove();
    }
  });

  it('falls back after a failed stylesheet load and allows the same preset to be retried', async () => {
    const load = vi
      .spyOn(themeCss, 'ensureThemePacksCssLoaded')
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(undefined);
    const saved = normalizeWorkspaceDefaults({ themePreset: 'clay-soft' });
    saveDefaults(saved);
    const { result } = renderHook(() => useAppearanceState(null, saved));
    await waitFor(() => expect(result.current.themePreset).toBe('archival-diorama'));
    expect(document.documentElement.getAttribute('data-theme')).toBe('archival-diorama');
    expect(readStorageDefaults().themePreset).toBe('clay-soft');
    await act(async () => result.current.setThemePreset('clay-soft'));
    expect(load).toHaveBeenCalledTimes(2);
    expect(document.documentElement.getAttribute('data-theme')).toBe('clay-soft');
  });

  it('applies URL-seeded theme/palette without persisting over saved defaults', () => {
    const saved = seedSaved('light', 'default');
    const { result } = renderHook(() =>
      useAppearanceState({ theme: 'dark', palette: 'cb' }, saved),
    );

    // Share link styles the view…
    expect(result.current.theme).toBe('dark');
    expect(result.current.palette).toBe('cb');
    // …but the viewer's saved appearance survives.
    expect(readStorageDefaults().theme).toBe('light');
    expect(readStorageDefaults().palette).toBe('default');
  });

  it('persists a URL-seeded slice once the user changes it themselves', () => {
    const saved = seedSaved('light', 'default');
    const { result } = renderHook(() =>
      useAppearanceState({ theme: 'dark', palette: 'cb' }, saved),
    );

    act(() => result.current.setTheme('dark'));
    expect(readStorageDefaults().theme).toBe('dark');
    // Palette stays URL-seeded and untouched in storage.
    expect(readStorageDefaults().palette).toBe('default');
  });

  it('keeps persisting non-seeded slices while a share link is open', () => {
    const saved = seedSaved('dark', 'default');
    const { result } = renderHook(() => useAppearanceState({ palette: 'cb' }, saved));

    act(() => result.current.cycleDensity());
    expect(readStorageDefaults().density).toBe(result.current.density);
    expect(readStorageDefaults().palette).toBe('default');
    expect(readStorageDefaults().theme).toBe('dark');
  });

  it('keeps rendering a shared themePreset across reloads without persisting it', () => {
    // Fresh browser opens a classmate's share link…
    const first = renderHook(() =>
      useAppearanceState({ themePreset: 'neo-bold' }, readStorageDefaults()),
    );
    expect(first.result.current.themePreset).toBe('neo-bold');
    first.unmount();

    // …the mount persist-effect must not materialize the seeded slice…
    expect(readStorageDefaults().themePreset).toBeUndefined();

    // …so reloading the same URL still shows the shared skin.
    const second = renderHook(() =>
      useAppearanceState({ themePreset: 'neo-bold' }, readStorageDefaults()),
    );
    expect(second.result.current.themePreset).toBe('neo-bold');
  });

  it('renders a shared themePreset even over a previously saved preset', () => {
    saveDefaults(normalizeWorkspaceDefaults({ themePreset: 'violet-tech' }));
    const { result } = renderHook(() =>
      useAppearanceState({ themePreset: 'neo-bold' }, readStorageDefaults()),
    );

    expect(result.current.themePreset).toBe('neo-bold');
    // The viewer's saved preset survives the visit.
    expect(readStorageDefaults().themePreset).toBe('violet-tech');
  });

  it('persists appearance normally without a share link', () => {
    const { result } = renderHook(() => useAppearanceState(null, {}));

    act(() => result.current.setTheme('dark'));
    act(() => result.current.setPalette('cb'));
    expect(readStorageDefaults().theme).toBe('dark');
    expect(readStorageDefaults().palette).toBe('cb');
  });

  it('restores saved sound and motion choices on a fresh workspace mount', () => {
    const first = renderHook(() => useAppearanceState(null, readStorageDefaults()));
    expect(first.result.current.tweaks).toMatchObject({
      sound: false,
      narrate: false,
      animate: true,
    });
    first.unmount();

    patchDefaults({ sound: true, narrate: true, animate: false });
    const reopened = renderHook(() => useAppearanceState(null, readStorageDefaults()));

    expect(reopened.result.current.tweaks).toMatchObject({
      sound: true,
      narrate: true,
      animate: false,
    });
    expect(readStorageDefaults()).toMatchObject({ sound: true, narrate: true, animate: false });
  });

  it('returns a referentially stable value across unrelated re-renders', () => {
    const { result, rerender } = renderHook(() => useAppearanceState(null, {}));
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);

    // Must be a real change: re-setting the current theme is a same-value
    // setState that React bails out of, so the context would stay identical.
    act(() => result.current.setTheme(first.theme === 'dark' ? 'light' : 'dark'));
    expect(result.current).not.toBe(first);
  });
});

describe('useAppearanceState density mirror', () => {
  afterEach(() => {
    localStorage.removeItem(DEFAULTS_KEY);
    document.documentElement.removeAttribute('data-ui-density');
  });

  // Portaled dialogs read the density scale from <html> (index.css), so the
  // attribute must follow the viewer's density, not only the workspace root.
  it('mirrors the active density onto <html> and follows changes', () => {
    saveDefaults(normalizeWorkspaceDefaults({ density: 'spacious' }));
    const { result } = renderHook(() => useAppearanceState({}, readStorageDefaults()));

    expect(document.documentElement.getAttribute('data-ui-density')).toBe('spacious');
    act(() => result.current.cycleDensity());
    expect(document.documentElement.getAttribute('data-ui-density')).toBe(result.current.density);
    expect(result.current.density).not.toBe('spacious');
  });
});
