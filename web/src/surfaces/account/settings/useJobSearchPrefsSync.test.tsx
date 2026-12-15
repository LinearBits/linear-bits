/**
 * @vitest-environment happy-dom
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_JOB_SEARCH_PREFS,
  DEFAULT_JOB_SEARCH_SIGNALS,
  getJobSearchPrefs,
  resetJobSearchPrefs,
  updateJobSearchPrefs,
} from '@/store/user-prefs/jobSearchPrefs';
import { useJobSearchPrefsSync } from './useJobSearchPrefsSync';

const auth = vi.hoisted(() => ({
  userId: 'user-1' as string | null,
  isAnonymous: false,
  loading: false,
  impersonating: false,
}));

const api = vi.hoisted(() => ({
  getUserSettings: vi.fn(),
  mergeSettingsNamespace: vi.fn(),
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => auth,
}));

vi.mock('@/platform/api/userSettingsApi', () => ({
  getUserSettings: () => api.getUserSettings(),
  mergeSettingsNamespace: (...args: unknown[]) => api.mergeSettingsNamespace(...args),
}));

describe('useJobSearchPrefsSync', () => {
  beforeEach(() => {
    localStorage.clear();
    resetJobSearchPrefs();
    localStorage.setItem(
      'linear-pad:jobs:hub-job-discovery-preferences',
      JSON.stringify({
        ...DEFAULT_JOB_SEARCH_PREFS,
        signals: { ...DEFAULT_JOB_SEARCH_SIGNALS },
        updatedAt: 0,
      }),
    );
    auth.userId = 'user-1';
    auth.isAnonymous = false;
    auth.loading = false;
    auth.impersonating = false;
    api.getUserSettings.mockReset();
    api.mergeSettingsNamespace.mockReset();
    api.mergeSettingsNamespace.mockResolvedValue({});
  });

  it('stays local and does not pull learner prefs during admin impersonation', async () => {
    auth.impersonating = true;
    api.getUserSettings.mockResolvedValue({
      ok: true,
      data: { jobs: { discovery: { view: 'list', updatedAt: 999_999 } } },
    });

    renderHook(() => useJobSearchPrefsSync());
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(api.getUserSettings).not.toHaveBeenCalled();
    expect(api.mergeSettingsNamespace).not.toHaveBeenCalled();
  });

  it('resets hydratedFor on sign-out so re-login rehydrates newer server prefs instead of overwriting them', async () => {
    api.getUserSettings.mockResolvedValueOnce({
      ok: true,
      data: { jobs: { discovery: { view: 'grid', updatedAt: 100 } } },
    });

    const { rerender } = renderHook(() => useJobSearchPrefsSync());
    await waitFor(() => expect(api.getUserSettings).toHaveBeenCalledTimes(1));

    // Sign out
    auth.userId = null;
    auth.isAnonymous = true;
    rerender();

    // Another device updates user-1's server prefs to `list` at updatedAt = Date.now() + 50_000
    const serverFuture = Date.now() + 50_000;
    api.getUserSettings.mockResolvedValueOnce({
      ok: true,
      data: { jobs: { discovery: { view: 'list', updatedAt: serverFuture } } },
    });

    // Sign back in as user-1
    auth.userId = 'user-1';
    auth.isAnonymous = false;
    rerender();

    await waitFor(() => expect(api.getUserSettings).toHaveBeenCalledTimes(2));
    expect(getJobSearchPrefs().view).toBe('list');
    expect(api.mergeSettingsNamespace).not.toHaveBeenCalled();
  });

  it('does not carry one account’s newer prefs into the next account on a switch', async () => {
    api.getUserSettings.mockResolvedValueOnce({ ok: true, data: {} });
    const { rerender } = renderHook(() => useJobSearchPrefsSync());
    await waitFor(() => expect(api.getUserSettings).toHaveBeenCalledTimes(1));
    act(() => {
      updateJobSearchPrefs({ view: 'list', defaultWorkMode: 'remote' });
    });
    await waitFor(() => expect(api.mergeSettingsNamespace).toHaveBeenCalledTimes(1));

    // user-2's account copy is older than user-1's local edit.
    api.getUserSettings.mockResolvedValueOnce({
      ok: true,
      data: { jobs: { discovery: { view: 'grid', updatedAt: 5 } } },
    });
    auth.userId = 'user-2';
    rerender();

    await waitFor(() => expect(api.getUserSettings).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(getJobSearchPrefs().view).toBe('grid'));
    expect(getJobSearchPrefs().defaultWorkMode).toBe('');
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(api.mergeSettingsNamespace).toHaveBeenCalledTimes(1);
  });

  it('does not hand one account’s prefs to the next account that signs in on a fresh mount', async () => {
    api.getUserSettings.mockResolvedValueOnce({ ok: true, data: {} });
    const first = renderHook(() => useJobSearchPrefsSync());
    await waitFor(() => expect(api.getUserSettings).toHaveBeenCalledTimes(1));
    act(() => {
      updateJobSearchPrefs({ view: 'list', defaultWorkMode: 'remote' });
    });
    await waitFor(() => expect(api.mergeSettingsNamespace).toHaveBeenCalledTimes(1));
    first.unmount();

    // user-2 arrives on a new mount (an OAuth redirect) with no account copy yet.
    auth.userId = 'user-2';
    api.getUserSettings.mockResolvedValueOnce({ ok: true, data: {} });
    renderHook(() => useJobSearchPrefsSync());

    await waitFor(() => expect(api.getUserSettings).toHaveBeenCalledTimes(2));
    expect(getJobSearchPrefs().view).toBeNull();
    expect(getJobSearchPrefs().defaultWorkMode).toBe('');
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(api.mergeSettingsNamespace).toHaveBeenCalledTimes(1);
  });

  it('signs out to the defaults and hands the next account only the signed-out picks', async () => {
    api.getUserSettings.mockResolvedValue({ ok: true, data: {} });
    const first = renderHook(() => useJobSearchPrefsSync());
    await waitFor(() => expect(api.getUserSettings).toHaveBeenCalledTimes(1));
    act(() => {
      updateJobSearchPrefs({ view: 'list', defaultSort: 'salary' });
    });
    await waitFor(() => expect(api.mergeSettingsNamespace).toHaveBeenCalledTimes(1));
    first.unmount();

    // user-1 signs out; Jobs opens signed out on a new mount and starts from the defaults.
    auth.userId = null;
    const signedOut = renderHook(() => useJobSearchPrefsSync());
    expect(getJobSearchPrefs()).toMatchObject({ view: null, defaultSort: null });
    await new Promise((resolve) => setTimeout(resolve, 5));
    // The signed-out reader picks a work mode on the board: that change is theirs.
    act(() => {
      updateJobSearchPrefs({ defaultWorkMode: 'remote' });
    });
    signedOut.unmount();

    auth.userId = 'user-2';
    renderHook(() => useJobSearchPrefsSync());
    await waitFor(() => expect(api.mergeSettingsNamespace).toHaveBeenCalledTimes(2));
    expect(getJobSearchPrefs()).toMatchObject({
      view: null,
      defaultSort: null,
      defaultWorkMode: 'remote',
    });
    // user-2's first push carries the signed-out pick and nothing of user-1's.
    const push = api.mergeSettingsNamespace.mock.calls[1]?.[1] as (current: unknown) => unknown;
    expect(push({})).toEqual({
      discovery: expect.objectContaining({
        view: null,
        defaultSort: null,
        defaultWorkMode: 'remote',
      }),
    });
  });

  it('gives an account its own prefs back at its next sign-in, signed-out picks laid over them', async () => {
    api.getUserSettings.mockResolvedValue({ ok: true, data: {} });
    const first = renderHook(() => useJobSearchPrefsSync());
    await waitFor(() => expect(api.getUserSettings).toHaveBeenCalledTimes(1));
    act(() => {
      updateJobSearchPrefs({ view: 'list' });
    });
    first.unmount();

    auth.userId = null;
    const signedOut = renderHook(() => useJobSearchPrefsSync());
    await new Promise((resolve) => setTimeout(resolve, 5));
    act(() => {
      updateJobSearchPrefs({ defaultWorkMode: 'remote' });
    });
    signedOut.unmount();

    auth.userId = 'user-1';
    renderHook(() => useJobSearchPrefsSync());
    await waitFor(() => expect(api.getUserSettings).toHaveBeenCalledTimes(2));
    expect(getJobSearchPrefs()).toMatchObject({ view: 'list', defaultWorkMode: 'remote' });
  });

  it('reads the account again after a failed read instead of staying local for the session', async () => {
    api.getUserSettings
      .mockResolvedValueOnce({ ok: false, status: 503, error: 'unavailable' })
      .mockResolvedValueOnce({ ok: true, data: {} });
    renderHook(() => useJobSearchPrefsSync());
    await waitFor(() => expect(api.getUserSettings).toHaveBeenCalledTimes(1));
    act(() => {
      updateJobSearchPrefs({ view: 'grid' });
    });
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(api.mergeSettingsNamespace).not.toHaveBeenCalled();

    act(() => {
      window.dispatchEvent(new Event('focus'));
    });

    await waitFor(() => expect(api.getUserSettings).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(api.mergeSettingsNamespace).toHaveBeenCalledTimes(1));
  });

  it('resets syncedStamp when mergeSettingsNamespace resolves null so subsequent edits retry', async () => {
    vi.useFakeTimers();
    try {
      api.getUserSettings.mockResolvedValue({ ok: true, data: {} });
      api.mergeSettingsNamespace.mockResolvedValueOnce(null).mockResolvedValueOnce({});

      renderHook(() => useJobSearchPrefsSync());
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(api.getUserSettings).toHaveBeenCalledTimes(1);

      act(() => {
        vi.setSystemTime(10_000);
        updateJobSearchPrefs({ view: 'grid' });
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(700);
      });
      expect(api.mergeSettingsNamespace).toHaveBeenCalledTimes(1);

      // Even at the exact same timestamp, a follow-up update must push because the prior write failed.
      act(() => {
        updateJobSearchPrefs({ defaultWorkMode: 'remote' });
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(700);
      });
      expect(api.mergeSettingsNamespace).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('sends a change still inside the debounce when its host unmounts', async () => {
    vi.useFakeTimers();
    try {
      api.getUserSettings.mockResolvedValue({ ok: true, data: {} });
      const { unmount } = renderHook(() => useJobSearchPrefsSync());
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      act(() => {
        vi.setSystemTime(20_000);
        updateJobSearchPrefs({ view: 'grid' });
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });
      expect(api.mergeSettingsNamespace).not.toHaveBeenCalled();
      unmount();
      expect(api.mergeSettingsNamespace).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not send a change queued before sign-out when the host unmounts', async () => {
    vi.useFakeTimers();
    try {
      api.getUserSettings.mockResolvedValue({ ok: true, data: {} });
      const { rerender, unmount } = renderHook(() => useJobSearchPrefsSync());
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      act(() => {
        vi.setSystemTime(30_000);
        updateJobSearchPrefs({ view: 'grid' });
      });
      auth.userId = null;
      rerender();
      unmount();
      expect(api.mergeSettingsNamespace).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
