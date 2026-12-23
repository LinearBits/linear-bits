/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS, STORAGE_NS } from '@/store/storageKeys';
import { announceAccountStateCleared } from '@/lib/session/accountStateCleared';
import { allSyncs, setSyncActive } from './sync/syncSession';
import { getSyncStatusFor, installSyncStatus, resetSyncStatus } from './sync/syncStatus';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { installAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { renderHook } from '@testing-library/react';
import {
  learnProfileSnapshot,
  mergeLearnProfile,
  saveLearnProfile,
  saveWeeklyGoal,
  useLearnProfileFirstSyncSettled,
} from './learnProfile';

const { getUserSettingsMock, mergeUserSettingsMock } = vi.hoisted(() => ({
  getUserSettingsMock: vi.fn(),
  mergeUserSettingsMock: vi.fn(),
}));

vi.mock('@/platform', () => ({
  getUserSettings: getUserSettingsMock,
  mergeUserSettingsResult: mergeUserSettingsMock,
}));
vi.mock('@/platform/api/platformClient', () => ({
  replayOversizedUnloadFlushes: vi.fn(async () => {}),
}));

beforeEach(() => {
  getUserSettingsMock.mockReset();
  mergeUserSettingsMock.mockReset();
  saveLearnProfile(null);
  saveWeeklyGoal(5);
});

describe('saveWeeklyGoal', () => {
  it('clamps to the supported range and echoes the stored value', () => {
    expect(saveWeeklyGoal(0)).toBe(1);
    expect(saveWeeklyGoal(1000)).toBe(100);
    expect(saveWeeklyGoal(7.4)).toBe(7);
    expect(learnProfileSnapshot().weeklyGoal).toBe(7);
  });

  it('falls back to the default for a value that is not a finite number', () => {
    expect(saveWeeklyGoal(Number.NaN)).toBe(5);
  });
});

describe('saveLearnProfile', () => {
  it('round-trips the profile without normalizing it', () => {
    saveLearnProfile({ roleFocus: 'backend', unknownFutureField: 42 });
    expect(learnProfileSnapshot().profile).toEqual({
      roleFocus: 'backend',
      unknownFutureField: 42,
    });
  });

  it('leaves the weekly goal alone', () => {
    saveWeeklyGoal(9);
    saveLearnProfile({ roleFocus: 'backend' });
    expect(learnProfileSnapshot().weeklyGoal).toBe(9);
  });

  it('clears the temporary preparation profile when the account leaves', () => {
    saveLearnProfile({ prepWindow: 'month', dailyMinutes: 35 }, false);
    saveWeeklyGoal(12, false);
    announceAccountStateCleared();
    expect(learnProfileSnapshot(false)).toMatchObject({ profile: null, weeklyGoal: 5 });
  });
});

describe('mergeLearnProfile', () => {
  it('adopts the account profile when this device has none (guest → account)', () => {
    const merged = mergeLearnProfile(
      { profile: null, weeklyGoal: 5 },
      { profile: { roleFocus: 'backend' }, weeklyGoal: 12 },
    );
    expect(merged).toEqual({ profile: { roleFocus: 'backend' }, weeklyGoal: 12 });
  });

  it('keeps the local profile when the guest set one', () => {
    const merged = mergeLearnProfile(
      { profile: { roleFocus: 'frontend' }, weeklyGoal: 8 },
      { profile: { roleFocus: 'backend' }, weeklyGoal: 12 },
    );
    expect(merged).toEqual({ profile: { roleFocus: 'frontend' }, weeklyGoal: 8 });
  });
});

describe('legacy migration', () => {
  it('reads the pre-sync per-field keys when no consolidated blob exists', async () => {
    localStorage.clear();
    localStorage.setItem(STORAGE_KEYS.LEARN_PROFILE, JSON.stringify({ roleFocus: 'infra' }));
    localStorage.setItem(STORAGE_KEYS.LEARN_WEEKLY_GOAL, JSON.stringify(11));
    vi.resetModules();
    const fresh = await import('./learnProfile');
    expect(fresh.learnProfileSnapshot()).toEqual({
      profile: { roleFocus: 'infra' },
      weeklyGoal: 11,
    });
  });
});

describe('learnProfile sync pull', () => {
  it('reports a failed settings read as a failed hydrate instead of a settled one', async () => {
    getUserSettingsMock.mockResolvedValue({ ok: false, status: 503, error: 'down' });
    saveWeeklyGoal(9);
    const engines = allSyncs();
    expect(engines).toHaveLength(1);
    setSyncActive(true);
    try {
      // Before: the adapter returned local as "remote", so hydrate saw nothing to
      // push, settled as synced and reported the guest import complete.
      await expect(engines[0]!.hydrate()).resolves.toBe(false);
      expect(mergeUserSettingsMock).not.toHaveBeenCalled();
      expect(learnProfileSnapshot().weeklyGoal).toBe(9);
    } finally {
      setSyncActive(false);
    }
  });
});

describe('learnProfile default goal', () => {
  it('keeps a goal set back to the default while the account pull was in flight', async () => {
    mergeUserSettingsMock.mockResolvedValue({ ok: true, status: 200, data: {} });
    saveWeeklyGoal(10);
    const engine = allSyncs()[0]!;
    let release!: (value: unknown) => void;
    getUserSettingsMock.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
    setSyncActive(true);
    try {
      const hydrating = engine.hydrateReplace();
      saveWeeklyGoal(5);
      release({ ok: true, status: 200, data: { weeklyGoal: 10 } });
      await hydrating;
      expect(learnProfileSnapshot().weeklyGoal).toBe(5);
      expect(mergeUserSettingsMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ weeklyGoal: 5 }),
      );
    } finally {
      setSyncActive(false);
    }
  });

  it("takes another device's goal when this one only ever pulled the default", async () => {
    mergeUserSettingsMock.mockResolvedValue({ ok: true, status: 200, data: {} });
    const engine = allSyncs()[0]!;
    engine.reset();
    setSyncActive(true);
    try {
      getUserSettingsMock.mockResolvedValueOnce({ ok: true, status: 200, data: { weeklyGoal: 5 } });
      await engine.hydrateReplace();

      let release!: (value: unknown) => void;
      getUserSettingsMock.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
      const hydrating = engine.hydrateReplace();
      saveLearnProfile({ roleFocus: 'backend' });
      release({ ok: true, status: 200, data: { weeklyGoal: 8 } });
      await hydrating;

      expect(learnProfileSnapshot()).toMatchObject({
        profile: { roleFocus: 'backend' },
        weeklyGoal: 8,
      });
    } finally {
      setSyncActive(false);
    }
  });
});

describe('learnProfile first sync', () => {
  it('settles once the account profile has landed, and again after each reset', async () => {
    let release!: (value: unknown) => void;
    getUserSettingsMock.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
    const engine = allSyncs()[0]!;
    engine.reset();
    const { result, rerender } = renderHook(() => useLearnProfileFirstSyncSettled());
    expect(result.current).toBe(false);
    setSyncActive(true);
    try {
      const hydrating = engine.hydrateReplace();
      expect(result.current).toBe(false);
      release({ ok: true, status: 200, data: { learnProfile: { targetCompanyId: 'google' } } });
      await hydrating;
      rerender();
      // The profile is already in the store when the signal flips.
      expect(result.current).toBe(true);
      expect(learnProfileSnapshot().profile).toEqual({ targetCompanyId: 'google' });

      engine.reset();
      rerender();
      expect(result.current).toBe(false);

      // A failed pull settles too: the prompt waits for an answer, not forever.
      getUserSettingsMock.mockResolvedValueOnce({ ok: false, status: 503, error: 'down' });
      await expect(engine.hydrateReplace()).resolves.toBe(false);
      rerender();
      expect(result.current).toBe(true);
    } finally {
      setSyncActive(false);
    }
  });

  it('ignores a pull that outlived a reset', async () => {
    let release!: (value: unknown) => void;
    getUserSettingsMock.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
    const engine = allSyncs()[0]!;
    engine.reset();
    setSyncActive(true);
    try {
      const hydrating = engine.hydrateReplace();
      engine.reset();
      release({ ok: true, status: 200, data: {} });
      await hydrating;
      expect(renderHook(() => useLearnProfileFirstSyncSettled()).result.current).toBe(false);
    } finally {
      setSyncActive(false);
    }
  });
});

describe('learnProfile sync push', () => {
  it.each([401, 413])('does not schedule a retry after a %s rejection', async (status) => {
    vi.useFakeTimers();
    getUserSettingsMock.mockResolvedValue({ ok: true, status: 200, data: {} });
    mergeUserSettingsMock.mockResolvedValue({ ok: false, status, error: `http ${status}` });
    const engines = allSyncs();
    setSyncActive(true);
    const runtime = createTestRuntime();
    installAppRuntime(runtime);
    installSyncStatus(runtime);
    try {
      saveWeeklyGoal(13);
      await vi.advanceTimersByTimeAsync(5_000);
      expect(mergeUserSettingsMock).toHaveBeenCalledTimes(1);
      // Before: the thrown merge collapsed to status 0 (retryable), so the engine
      // re-pushed every backoff tick even though the server would never accept it.
      await vi.advanceTimersByTimeAsync(120_000);
      expect(mergeUserSettingsMock).toHaveBeenCalledTimes(1);
      expect(getSyncStatusFor(`${STORAGE_NS}:learn-profile-sync`, runtime).status).toBe(status);
    } finally {
      resetSyncStatus(undefined, runtime, true);
      engines[0]!.flush(true);
      setSyncActive(false);
      vi.useRealTimers();
    }
  });
});
