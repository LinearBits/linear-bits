// @vitest-environment happy-dom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted(() => ({
  pullProgress: vi.fn(),
  pushProgress: vi.fn().mockResolvedValue({ ok: true, retryable: false, status: 200 }),
}));

vi.mock('@/platform', () => ({
  isPlatformConfigured: () => Promise.resolve(true),
  platformFetch: () => Promise.resolve(null),
  platformFetchResult: () => Promise.resolve({ ok: false, status: 0 }),
  pullProgress: () => platform.pullProgress(),
  pushProgress: (...args: unknown[]) => platform.pushProgress(...args),
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({ userId: 'u1', isAnonymous: false, loading: false }),
}));

const access = vi.hoisted(() => ({
  canMark: true,
  canSave: true,
  savesToAccount: true,
  pending: false,
  requireAccount: vi.fn(() => true),
}));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => access,
}));

import { clearDojoProgress } from '@/store/dojo/dojoProgress';
import { isDojoSyncEnabled, resetDojoProgressSync } from '@/store/dojo/dojoProgressSync';
import { useDojoProgressSync } from './useDojoProgressSync';

afterEach(() => {
  resetDojoProgressSync();
  platform.pullProgress.mockReset();
  access.canMark = true;
  access.canSave = true;
  access.savesToAccount = true;
  access.pending = false;
  access.requireAccount.mockClear();
});

describe('useDojoProgressSync', () => {
  it('reports the progress read as pending and allows local play when it fails', async () => {
    let completePull!: (value: unknown) => void;
    platform.pullProgress.mockReturnValue(new Promise((resolve) => (completePull = resolve)));
    const { result } = renderHook(() => useDojoProgressSync());
    expect(result.current).toBe(true);
    await vi.waitFor(() => expect(platform.pullProgress).toHaveBeenCalledTimes(1));

    await act(async () => completePull({ ok: false, status: 503, error: 'offline' }));
    await waitFor(() => expect(result.current).toBe(false));
  });

  it('re-enables sync for the signed-in account after an account reset clears progress', async () => {
    let releaseFirst!: (value: unknown) => void;
    platform.pullProgress
      .mockReturnValueOnce(new Promise((resolve) => (releaseFirst = resolve)))
      .mockResolvedValue({ ok: true, status: 200, data: [] });

    renderHook(() => useDojoProgressSync());
    await vi.waitFor(() => expect(platform.pullProgress).toHaveBeenCalledTimes(1));

    // useLearningSync's account reset runs after this hook's effect for the same
    // identity: it clears Dojo progress, which invalidates the enable in flight.
    act(() => clearDojoProgress());
    releaseFirst({ ok: true, status: 200, data: [] });

    await vi.waitFor(() => expect(platform.pullProgress).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(isDojoSyncEnabled()).toBe(true));
  });

  it('shares one sync between surfaces: one pull, and only the last unmount suspends', async () => {
    platform.pullProgress.mockResolvedValue({ ok: true, status: 200, data: [] });

    const library = renderHook(() => useDojoProgressSync());
    const dialog = renderHook(() => useDojoProgressSync());
    await vi.waitFor(() => expect(isDojoSyncEnabled()).toBe(true));
    expect(platform.pullProgress).toHaveBeenCalledTimes(1);

    dialog.unmount();
    expect(isDojoSyncEnabled()).toBe(true);
    library.unmount();
    expect(isDojoSyncEnabled()).toBe(false);
  });

  it('keeps a Free member local-only without pulling or prompting', async () => {
    access.canMark = false;
    access.savesToAccount = false;
    platform.pullProgress.mockResolvedValue({ ok: true, status: 200, data: [] });

    renderHook(() => useDojoProgressSync());
    await act(async () => {
      await Promise.resolve();
    });

    expect(platform.pullProgress).not.toHaveBeenCalled();
    expect(isDojoSyncEnabled()).toBe(false);
    expect(access.requireAccount).not.toHaveBeenCalled();
  });

  it('keeps a Pro member who chose this device only local-only', async () => {
    access.savesToAccount = false;
    platform.pullProgress.mockResolvedValue({ ok: true, status: 200, data: [] });

    const { result } = renderHook(() => useDojoProgressSync());
    await act(async () => {
      await Promise.resolve();
    });

    expect(result.current).toBe(false);
    expect(platform.pullProgress).not.toHaveBeenCalled();
    expect(isDojoSyncEnabled()).toBe(false);
    expect(access.requireAccount).not.toHaveBeenCalled();
  });
});
