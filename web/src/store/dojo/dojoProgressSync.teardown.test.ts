import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted(() => ({
  configured: () => Promise.resolve(true),
  me: () => Promise.resolve({ id: 'u1', is_anonymous: false }),
  pullProgress: vi.fn().mockResolvedValue({ ok: true, status: 200, data: [] }),
  pushProgress: vi.fn().mockResolvedValue({ ok: true, retryable: false, status: 200 }),
}));

vi.mock('@/platform', () => ({
  isPlatformConfigured: () => platform.configured(),
  platformFetch: () => platform.me(),
  platformFetchResult: async () => {
    const data = await platform.me();
    return { ok: true, status: 200, data };
  },
  pullProgress: () => platform.pullProgress(),
  pushProgress: (...args: unknown[]) => platform.pushProgress(...args),
}));

import {
  enableDojoProgressSync,
  isDojoSyncEnabled,
  resetDojoProgressSync,
} from './dojoProgressSync';
import { clearDojoProgress, getDojoProgressStore } from './dojoProgress';
import { createAppRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';

let runtime: AppRuntime;

beforeEach(() => {
  runtime = createAppRuntime();
});

afterEach(() => {
  resetDojoProgressSync(runtime);
});

describe('dojoProgressSync teardown', () => {
  it('does not re-enable sync when reset happens mid-enable', async () => {
    let releaseProfile!: () => void;
    const profilePending = new Promise<{ id: string; is_anonymous: boolean }>((resolve) => {
      releaseProfile = () => resolve({ id: 'u1', is_anonymous: false });
    });
    platform.me = () => profilePending;

    const enabling = enableDojoProgressSync(undefined, runtime);
    // Tab closed / hook unmounted while the profile lookup was still open.
    await Promise.resolve();
    resetDojoProgressSync(runtime);
    releaseProfile();

    await expect(enabling).resolves.toBe(false);
    expect(isDojoSyncEnabled(runtime)).toBe(false);
    expect(platform.pullProgress).not.toHaveBeenCalled();
  });

  it("does not write the signed-out account's pulled rows into the cleared stores", async () => {
    let releasePull!: (value: unknown) => void;
    platform.pullProgress.mockReset().mockReturnValueOnce(
      new Promise((resolve) => {
        releasePull = resolve;
      }),
    );
    platform.pushProgress.mockClear();

    const enabling = enableDojoProgressSync('u1', runtime);
    await vi.waitFor(() => expect(platform.pullProgress).toHaveBeenCalled());
    // Sign-out runs the account reset, which clears every Dojo store.
    clearDojoProgress(runtime);
    releasePull({
      ok: true,
      status: 200,
      data: [{ problemId: 'dojo:vim', attempts: 3, correct: 3, mastered: false }],
    });

    await expect(enabling).resolves.toBe(false);
    expect(getDojoProgressStore('vim', runtime).read().levels).toEqual({});
    expect(isDojoSyncEnabled(runtime)).toBe(false);
    expect(platform.pushProgress).not.toHaveBeenCalled();
  });
});
