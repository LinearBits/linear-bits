/**
 * @vitest-environment happy-dom
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useUserSettingsSync } from './useUserSettingsSync';

const auth = vi.hoisted(() => ({
  userId: 'user-1' as string | null,
  isAnonymous: false,
  loading: false,
}));
const toast = vi.hoisted(() => ({ push: vi.fn() }));
const api = vi.hoisted(() => ({ getUserSettings: vi.fn(), mergeUserSettings: vi.fn() }));
const language = vi.hoisted(() => ({ value: 'go', set: vi.fn() }));

/** A browser with a saved light preference and default values for other settings. */
const appearance = vi.hoisted(() => ({
  theme: 'light',
  palette: 'default',
  density: 'compact',
  themePreset: 'mint-saas',
  layoutPreset: 'TraceFocus',
  tweaks: { sound: false, narrate: false, animate: true, controls: true },
  setTheme: vi.fn(),
  setPalette: vi.fn(),
  setDensity: vi.fn(),
  setThemePreset: vi.fn(),
  setLayoutPreset: vi.fn(),
  setTweaks: vi.fn(),
}));

const access = vi.hoisted(() => ({
  canMark: true,
  savesToAccount: true,
  pending: false,
  requireAccount: vi.fn(() => true),
}));

vi.mock('@/shell/ToastProvider', () => ({ useToast: () => toast }));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => access,
}));
vi.mock('@/platform/session/authContext', () => ({ useAuth: () => auth }));
vi.mock('@/store/workspace/useWorkspace', () => ({ useWorkspaceAppearance: () => appearance }));
vi.mock('@/store/user-prefs/programmingLanguage', () => ({
  useProgrammingLanguage: () => [language.value, language.set],
}));
vi.mock('@/platform/api/userSettingsApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/api/userSettingsApi')>()),
  getUserSettings: api.getUserSettings,
  mergeUserSettings: api.mergeUserSettings,
}));

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  auth.userId = 'user-1';
  auth.isAnonymous = false;
  auth.loading = false;
  access.canMark = true;
  access.savesToAccount = true;
  access.pending = false;
  language.value = 'go';
  appearance.theme = 'light';
  appearance.palette = 'default';
  appearance.density = 'compact';
  appearance.themePreset = 'mint-saas';
  appearance.layoutPreset = 'TraceFocus';
  appearance.tweaks = { sound: false, narrate: false, animate: true, controls: true };
  api.getUserSettings.mockResolvedValue({ ok: true, data: {} });
  api.mergeUserSettings.mockResolvedValue({});
});

describe('useUserSettingsSync', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('debounces a burst of appearance changes into one trailing PUT', async () => {
    const { rerender } = renderHook(() => useUserSettingsSync());
    await waitFor(() => expect(api.getUserSettings).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(appearance.setTheme).toHaveBeenCalled());
    vi.useFakeTimers();

    appearance.density = 'spacious';
    rerender();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    appearance.density = 'ultra';
    rerender();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(api.mergeUserSettings).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(150);
    });
    expect(api.mergeUserSettings).toHaveBeenCalledTimes(1);
    expect(api.mergeUserSettings).toHaveBeenCalledWith(
      expect.objectContaining({ density: 'ultra' }),
    );
  });

  it('flushes a pending appearance PUT on unmount', async () => {
    const { rerender, unmount } = renderHook(() => useUserSettingsSync());
    await waitFor(() => expect(api.getUserSettings).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(appearance.setTheme).toHaveBeenCalled());
    vi.useFakeTimers();

    appearance.theme = 'dark';
    rerender();
    expect(api.mergeUserSettings).not.toHaveBeenCalled();
    unmount();
    expect(api.mergeUserSettings).toHaveBeenCalledTimes(1);
    expect(api.mergeUserSettings).toHaveBeenCalledWith(expect.objectContaining({ theme: 'dark' }));
  });

  it.each([
    { browserTheme: 'light', accountTheme: 'dark' },
    { browserTheme: 'dark', accountTheme: 'light' },
  ])(
    'honours a saved $accountTheme account theme over $browserTheme on this browser',
    async ({ browserTheme, accountTheme }) => {
      appearance.theme = browserTheme;
      api.getUserSettings.mockResolvedValue({ ok: true, data: { theme: accountTheme } });

      renderHook(() => useUserSettingsSync());
      await waitFor(() => expect(appearance.setTheme).toHaveBeenCalledWith(accountTheme));
      expect(api.mergeUserSettings).not.toHaveBeenCalled();
    },
  );

  it('pushes a locally-touched appearance up instead of being clobbered by the server', async () => {
    let settle: (value: unknown) => void = () => {};
    api.getUserSettings.mockReturnValue(
      new Promise((resolve) => {
        settle = resolve;
      }),
    );

    const { rerender } = renderHook(() => useUserSettingsSync());
    // Landing toggled the theme before the hydrate answered.
    appearance.theme = 'dark';
    rerender();
    settle({ ok: true, data: { theme: 'light', density: 'spacious' } });

    // Only the field toggled before hydrate is pushed; the account's other
    // saved settings (density here) are adopted, not overwritten by defaults.
    await waitFor(() => expect(api.mergeUserSettings).toHaveBeenCalledWith({ theme: 'dark' }));
    expect(appearance.setTheme).not.toHaveBeenCalled();
    expect(appearance.setDensity).toHaveBeenCalledWith('spacious');
  });

  it('pushes an appearance change made while the first sign-in write was in flight', async () => {
    let settle: (value: unknown) => void = () => {};
    api.getUserSettings.mockReturnValue(
      new Promise((resolve) => {
        settle = resolve;
      }),
    );
    let saveFirst: (value: unknown) => void = () => {};
    api.mergeUserSettings.mockReturnValueOnce(
      new Promise((resolve) => {
        saveFirst = resolve;
      }),
    );

    const { rerender } = renderHook(() => useUserSettingsSync());
    appearance.theme = 'dark';
    rerender();
    settle({ ok: true, data: {} });
    await waitFor(() => expect(api.mergeUserSettings).toHaveBeenCalledWith({ theme: 'dark' }));

    // A palette picked while that write is still out.
    appearance.palette = 'ocean';
    rerender();
    await act(async () => {
      saveFirst({});
    });
    await waitFor(() =>
      expect(api.mergeUserSettings).toHaveBeenLastCalledWith(
        expect.objectContaining({ theme: 'dark', palette: 'ocean' }),
      ),
    );
  });

  it('keeps a sound toggle and language picked before the read lands', async () => {
    let settle: (value: unknown) => void = () => {};
    api.getUserSettings.mockReturnValue(
      new Promise((resolve) => {
        settle = resolve;
      }),
    );

    const { rerender } = renderHook(() => useUserSettingsSync());
    appearance.tweaks = { ...appearance.tweaks, sound: true };
    language.value = 'python';
    rerender();
    settle({
      ok: true,
      data: { sound: false, narrate: true, programmingLanguage: 'java', density: 'spacious' },
    });

    await waitFor(() =>
      expect(api.mergeUserSettings).toHaveBeenCalledWith({ programmingLanguage: 'python' }),
    );
    expect(api.mergeUserSettings).toHaveBeenCalledWith({ sound: true });
    // The untouched tweak is still adopted from the account.
    expect(appearance.setTweaks).toHaveBeenCalledWith({
      sound: true,
      narrate: true,
      animate: true,
      controls: true,
    });
    expect(language.set).toHaveBeenCalledWith('python');
    expect(language.set).not.toHaveBeenCalledWith('java');
  });

  it('does not push a local snapshot after a failed load, and retries the load on focus', async () => {
    api.getUserSettings.mockResolvedValueOnce({ ok: false, status: 503, error: 'unavailable' });
    const { rerender } = renderHook(() => useUserSettingsSync());
    await waitFor(() => expect(api.getUserSettings).toHaveBeenCalledTimes(1));

    appearance.theme = 'dark';
    rerender();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(api.mergeUserSettings).not.toHaveBeenCalled();

    api.getUserSettings.mockResolvedValue({ ok: true, data: { density: 'spacious' } });
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => expect(api.getUserSettings).toHaveBeenCalledTimes(2));
    // The local toggle is now pushed only on top of a successful read.
    await waitFor(() =>
      expect(api.mergeUserSettings).toHaveBeenCalledWith(
        expect.objectContaining({ theme: 'dark' }),
      ),
    );
  });

  it("keeps this browser's appearance when the account has none stored yet", async () => {
    // The server answers `{}` for an account that never saved settings.
    appearance.theme = 'dark';
    appearance.density = 'spacious';
    api.getUserSettings.mockResolvedValue({ ok: true, data: { jobs: { sort: 'recent' } } });

    renderHook(() => useUserSettingsSync());
    await waitFor(() => expect(api.getUserSettings).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(appearance.setTweaks).toHaveBeenCalled());
    expect(appearance.setTheme).not.toHaveBeenCalledWith('light');
    expect(appearance.setDensity).not.toHaveBeenCalledWith('compact');
    expect(api.mergeUserSettings).not.toHaveBeenCalled();
  });

  it('treats a 404 settings read as an empty store', async () => {
    api.getUserSettings.mockResolvedValue({ ok: false, status: 404, error: 'not found' });
    vi.useFakeTimers();
    const { rerender } = renderHook(() => useUserSettingsSync());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(api.getUserSettings).toHaveBeenCalledTimes(1);
    expect(api.mergeUserSettings).not.toHaveBeenCalled();

    appearance.theme = 'dark';
    rerender();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(api.mergeUserSettings).toHaveBeenCalledWith(expect.objectContaining({ theme: 'dark' }));
  });

  it('surfaces a failed initial push of a locally-touched appearance', async () => {
    let settle: (value: unknown) => void = () => {};
    api.getUserSettings.mockReturnValue(
      new Promise((resolve) => {
        settle = resolve;
      }),
    );
    api.mergeUserSettings.mockRejectedValue(new Error('save failed'));
    const { rerender } = renderHook(() => useUserSettingsSync());
    appearance.theme = 'dark';
    rerender();
    settle({ ok: true, data: { theme: 'light' } });
    await waitFor(() =>
      expect(toast.push).toHaveBeenCalledWith(expect.stringContaining('synced'), 'warn'),
    );
  });

  const advance = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });

  it.each([true, false])(
    'retries a temporary settings outage once and warns only if it persists (recovered: %s)',
    async (recovered) => {
      const { rerender } = renderHook(() => useUserSettingsSync());
      await waitFor(() => expect(appearance.setTweaks).toHaveBeenCalled());
      vi.useFakeTimers();
      const unavailable = Object.assign(new Error('offline'), { status: 503 });
      api.mergeUserSettings.mockRejectedValueOnce(unavailable);
      if (!recovered) api.mergeUserSettings.mockRejectedValueOnce(unavailable);
      appearance.theme = 'dark';
      rerender();
      await advance(300);
      expect(api.mergeUserSettings).toHaveBeenCalledOnce();
      expect(toast.push).not.toHaveBeenCalled();
      await advance(3_000);
      expect(api.mergeUserSettings).toHaveBeenCalledTimes(2);
      expect(api.mergeUserSettings.mock.calls[1]?.[0]).toEqual(
        api.mergeUserSettings.mock.calls[0]?.[0],
      );
      expect(toast.push).toHaveBeenCalledTimes(recovered ? 0 : 1);
    },
  );

  it('warns once across failed language and appearance changes until both recover', async () => {
    const { rerender } = renderHook(() => useUserSettingsSync());
    await waitFor(() => expect(appearance.setTweaks).toHaveBeenCalled());
    vi.useFakeTimers();
    api.mergeUserSettings.mockRejectedValue(Object.assign(new Error('refused'), { status: 403 }));
    language.value = 'python';
    appearance.theme = 'dark';
    rerender();
    await advance(2_000);
    expect(api.mergeUserSettings).toHaveBeenCalledTimes(2);
    expect(toast.push).toHaveBeenCalledOnce();

    api.mergeUserSettings.mockResolvedValue({});
    language.value = 'java';
    rerender();
    await advance(0);
    api.mergeUserSettings.mockResolvedValue(null);
    language.value = 'go';
    rerender();
    await advance(0);
    expect(toast.push).toHaveBeenCalledOnce();

    api.mergeUserSettings.mockResolvedValue({});
    appearance.theme = 'light';
    language.value = 'python';
    rerender();
    await advance(300);
    api.mergeUserSettings.mockResolvedValue(null);
    language.value = 'go';
    rerender();
    await advance(0);
    expect(toast.push).toHaveBeenCalledTimes(2);
  });

  it('drops delayed retries after a newer edit or an account switch', async () => {
    const { rerender } = renderHook(() => useUserSettingsSync());
    await waitFor(() => expect(appearance.setTweaks).toHaveBeenCalled());
    vi.useFakeTimers();
    api.mergeUserSettings.mockRejectedValue(Object.assign(new Error('offline'), { status: 0 }));
    language.value = 'python';
    appearance.theme = 'dark';
    rerender();
    await advance(300);
    api.mergeUserSettings.mockResolvedValue({});
    language.value = 'java';
    rerender();
    await advance(700);
    expect(api.mergeUserSettings).toHaveBeenCalledTimes(3);
    auth.userId = 'user-2';
    rerender();
    await advance(2_000);
    expect(api.mergeUserSettings).toHaveBeenCalledTimes(3);
    expect(toast.push).not.toHaveBeenCalled();
  });

  it('keeps a Free member local-only: no settings read, write, prompt, or toast', async () => {
    access.canMark = false;
    access.savesToAccount = false;
    const { rerender, unmount } = renderHook(() => useUserSettingsSync());
    appearance.theme = 'dark';
    language.value = 'python';
    rerender();
    await new Promise((resolve) => setTimeout(resolve, 400));
    unmount();

    expect(api.getUserSettings).not.toHaveBeenCalled();
    expect(api.mergeUserSettings).not.toHaveBeenCalled();
    expect(access.requireAccount).not.toHaveBeenCalled();
    expect(toast.push).not.toHaveBeenCalled();
  });

  it('keeps a Pro member who chose this device only local: nothing read or written', async () => {
    access.canMark = true;
    access.savesToAccount = false;
    const { rerender, unmount } = renderHook(() => useUserSettingsSync());
    appearance.theme = 'dark';
    language.value = 'python';
    rerender();
    await new Promise((resolve) => setTimeout(resolve, 400));
    unmount();

    expect(api.getUserSettings).not.toHaveBeenCalled();
    expect(api.mergeUserSettings).not.toHaveBeenCalled();
  });

  it('waits for entitlements to settle, then hydrates once the member has Pro', async () => {
    access.pending = true;
    const { rerender } = renderHook(() => useUserSettingsSync());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(api.getUserSettings).not.toHaveBeenCalled();

    access.pending = false;
    rerender();
    await waitFor(() => expect(api.getUserSettings).toHaveBeenCalledTimes(1));
  });

  it('rehydrates when the account switches', async () => {
    const { rerender } = renderHook(() => useUserSettingsSync());
    await waitFor(() => expect(api.getUserSettings).toHaveBeenCalledTimes(1));

    auth.userId = 'user-2';
    rerender();
    await waitFor(() => expect(api.getUserSettings).toHaveBeenCalledTimes(2));
  });

  it("does not push one account's appearance into the next account", async () => {
    const { rerender } = renderHook(() => useUserSettingsSync());
    await waitFor(() => expect(api.getUserSettings).toHaveBeenCalledTimes(1));

    appearance.theme = 'dark';
    rerender();
    await waitFor(() => expect(api.mergeUserSettings).toHaveBeenCalled());
    api.mergeUserSettings.mockClear();
    api.getUserSettings.mockResolvedValue({
      ok: true,
      data: { theme: 'light', density: 'spacious' },
    });

    auth.userId = 'user-2';
    rerender();
    await waitFor(() => expect(api.getUserSettings).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(appearance.setDensity).toHaveBeenCalledWith('spacious'));
    expect(api.mergeUserSettings).not.toHaveBeenCalledWith(
      expect.objectContaining({ theme: 'dark' }),
    );
  });

  it('retries the next appearance change after a failed PUT', async () => {
    const { rerender } = renderHook(() => useUserSettingsSync());
    await waitFor(() => expect(api.getUserSettings).toHaveBeenCalledTimes(1));
    expect(api.mergeUserSettings).not.toHaveBeenCalled();

    api.mergeUserSettings.mockResolvedValue(null);
    appearance.density = 'spacious';
    rerender();
    await waitFor(() => expect(toast.push).toHaveBeenCalled());

    api.mergeUserSettings.mockResolvedValue({});
    appearance.density = 'ultra';
    rerender();
    await waitFor(() =>
      expect(api.mergeUserSettings).toHaveBeenLastCalledWith(
        expect.objectContaining({ density: 'ultra' }),
      ),
    );
  });

  it('clears pending debounced appearance push on sign-out so post-relogin unmount does not push stale settings', async () => {
    const { rerender, unmount } = renderHook(() => useUserSettingsSync());
    await waitFor(() => expect(api.getUserSettings).toHaveBeenCalledTimes(1));

    // Toggle theme to dark, then sign out within the 300ms debounce window.
    appearance.theme = 'dark';
    rerender();
    auth.userId = null;
    auth.isAnonymous = true;
    rerender();

    // Sign back in as user-1 with fresher server settings (`light`).
    appearance.theme = 'light';
    api.getUserSettings.mockResolvedValueOnce({
      ok: true,
      data: { theme: 'light' },
    });
    auth.userId = 'user-1';
    auth.isAnonymous = false;
    rerender();
    await waitFor(() => expect(api.getUserSettings).toHaveBeenCalledTimes(2));
    api.mergeUserSettings.mockClear();

    unmount();
    expect(api.mergeUserSettings).not.toHaveBeenCalled();
  });
});
