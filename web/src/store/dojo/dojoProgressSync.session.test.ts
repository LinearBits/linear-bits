/**
 * @vitest-environment happy-dom
 *
 * Hydration is per account, not per Dojo dialog mount: reopening a Dojo must not
 * re-pull every /api/progress row or re-PUT every game, and a flush with nothing
 * pending must not PUT at all — while failed pushes and completions made between
 * opens still reach the server, and an account switch still re-hydrates.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted(() => ({
  pullProgress: vi.fn(),
  pushProgress: vi.fn(),
}));

vi.mock('@/platform', () => ({
  isPlatformConfigured: () => Promise.resolve(true),
  platformFetch: () => Promise.resolve({ id: 'u1', is_anonymous: false }),
  platformFetchResult: () =>
    Promise.resolve({ ok: true, status: 200, data: { id: 'u1', is_anonymous: false } }),
  pullProgress: () => platform.pullProgress(),
  pushProgress: (...args: unknown[]) => platform.pushProgress(...args),
}));

import {
  enableDojoProgressSync,
  flushDojoProgressSync,
  isDojoSyncEnabled,
  resetDojoProgressSync,
  suspendDojoProgressSync,
} from './dojoProgressSync';
import { clearDojoProgress, getDojoProgressStore, listPersistedDojoGameIds } from './dojoProgress';
import { createAppRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { DOJO_GAMES } from '@/content/dojo/dojoRegistry';
import { localLearningOwner, setLocalLearningWriter } from '@/store/persistence/localLearningOwner';

const GAME_ID = 'problem-arcade:binary-search';
const LEVEL_ID = 'arcade-1';
const OK = { ok: true, retryable: false, status: 200 };

function pushedIds(): string[] {
  return platform.pushProgress.mock.calls.flatMap((call) =>
    (call[0] as { problemId: string }[]).map((row) => row.problemId),
  );
}

let runtime: AppRuntime;

beforeEach(() => {
  runtime = createAppRuntime();
  localStorage.clear();
  clearDojoProgress(runtime);
  resetDojoProgressSync(runtime);
  platform.pullProgress.mockReset().mockResolvedValue({ ok: true, status: 200, data: [] });
  platform.pushProgress.mockReset().mockResolvedValue(OK);
});

afterEach(() => {
  resetDojoProgressSync(runtime);
  setLocalLearningWriter(null);
});

describe('dojo sync session lifetime', () => {
  it('does not re-pull or re-push when the same account reopens a Dojo', async () => {
    getDojoProgressStore(GAME_ID, runtime).markLevelComplete(LEVEL_ID, 3, 3);
    await enableDojoProgressSync('u1', runtime);
    expect(platform.pullProgress).toHaveBeenCalledTimes(1);
    expect(platform.pushProgress).toHaveBeenCalledTimes(1);

    flushDojoProgressSync(runtime);
    suspendDojoProgressSync(runtime);
    await enableDojoProgressSync('u1', runtime);
    flushDojoProgressSync(runtime);
    await Promise.resolve();

    expect(platform.pullProgress).toHaveBeenCalledTimes(1);
    expect(platform.pushProgress).toHaveBeenCalledTimes(1);
  });

  it('pulls once when several surfaces enable the same account at the same time', async () => {
    let release!: (value: unknown) => void;
    platform.pullProgress.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
    const library = enableDojoProgressSync('u1', runtime);
    const boardCard = enableDojoProgressSync('u1', runtime);
    await vi.waitFor(() => expect(platform.pullProgress).toHaveBeenCalledTimes(1));
    release({ ok: true, status: 200, data: [] });

    await expect(Promise.all([library, boardCard])).resolves.toEqual([true, true]);
    expect(platform.pullProgress).toHaveBeenCalledTimes(1);
    expect(isDojoSyncEnabled(runtime)).toBe(true);
  });

  it('retries a failed push on the next open', async () => {
    await enableDojoProgressSync('u1', runtime);
    platform.pushProgress.mockResolvedValueOnce({ ok: false, retryable: true, status: 503 });
    getDojoProgressStore(GAME_ID, runtime).markLevelComplete(LEVEL_ID, 3, 3);
    await vi.waitFor(() => expect(platform.pushProgress).toHaveBeenCalledTimes(1));
    await Promise.resolve();

    suspendDojoProgressSync(runtime);
    await enableDojoProgressSync('u1', runtime);

    await vi.waitFor(() => expect(platform.pushProgress).toHaveBeenCalledTimes(2));
    expect(pushedIds().at(-1)).toBe(`dojo:${GAME_ID}`);
    expect(platform.pullProgress).toHaveBeenCalledTimes(1);
  });

  it('pushes a completion made while suspended on the next open', async () => {
    await enableDojoProgressSync('u1', runtime);
    suspendDojoProgressSync(runtime);
    getDojoProgressStore(GAME_ID, runtime).markLevelComplete(LEVEL_ID, 3, 3);
    expect(platform.pushProgress).not.toHaveBeenCalled();

    await enableDojoProgressSync('u1', runtime);

    await vi.waitFor(() => expect(pushedIds()).toEqual([`dojo:${GAME_ID}`]));
  });

  it('queues a failed converge push for the next flush', async () => {
    getDojoProgressStore(GAME_ID, runtime).markLevelComplete(LEVEL_ID, 3, 3);
    platform.pushProgress.mockResolvedValueOnce({ ok: false, retryable: true, status: 503 });
    await enableDojoProgressSync('u1', runtime);

    flushDojoProgressSync(runtime);

    await vi.waitFor(() => expect(platform.pushProgress).toHaveBeenCalledTimes(2));
    expect(pushedIds()).toEqual([`dojo:${GAME_ID}`, `dojo:${GAME_ID}`]);
  });

  it('re-hydrates on an account switch and drops the old account pending ids', async () => {
    await enableDojoProgressSync('u1', runtime);
    suspendDojoProgressSync(runtime);
    getDojoProgressStore(GAME_ID, runtime).markLevelComplete(LEVEL_ID, 3, 3);

    await enableDojoProgressSync('u2', runtime);

    expect(platform.pullProgress).toHaveBeenCalledTimes(2);
  });

  it('re-hydrates after sign-out even for the same account', async () => {
    await enableDojoProgressSync('u1', runtime);
    await enableDojoProgressSync(null, runtime);
    await enableDojoProgressSync('u1', runtime);
    expect(platform.pullProgress).toHaveBeenCalledTimes(2);
  });

  it('drops a pending Pro pull when saved progress access is revoked', async () => {
    let releasePull!: (value: unknown) => void;
    platform.pullProgress.mockReturnValueOnce(
      new Promise((resolve) => {
        releasePull = resolve;
      }),
    );

    const pending = enableDojoProgressSync('u1', runtime);
    await vi.waitFor(() => expect(platform.pullProgress).toHaveBeenCalledTimes(1));
    await enableDojoProgressSync(null, runtime);
    releasePull({
      ok: true,
      status: 200,
      data: [{ problemId: `dojo:${GAME_ID}`, attempts: 1, correct: 1, mastered: false }],
    });

    await expect(pending).resolves.toBe(false);
    expect(isDojoSyncEnabled(runtime)).toBe(false);
    expect(getDojoProgressStore(GAME_ID, runtime).read().levels).toEqual({});
    expect(platform.pushProgress).not.toHaveBeenCalled();
  });

  it('aborts a pending progress push when saved progress access is revoked', async () => {
    await enableDojoProgressSync('u1', runtime);
    let releasePush!: (value: unknown) => void;
    let pushSignal: AbortSignal | undefined;
    platform.pushProgress.mockImplementationOnce((...args: unknown[]) => {
      pushSignal = (args[1] as { signal?: AbortSignal } | undefined)?.signal;
      return new Promise((resolve) => {
        releasePush = resolve;
      });
    });

    getDojoProgressStore(GAME_ID, runtime).markLevelComplete(LEVEL_ID, 3, 3);
    await vi.waitFor(() => expect(platform.pushProgress).toHaveBeenCalledTimes(1));
    await enableDojoProgressSync(null, runtime);
    expect(pushSignal?.aborted).toBe(true);
    releasePush({ ok: false, retryable: true, status: 0 });
    expect(isDojoSyncEnabled(runtime)).toBe(false);
  });

  it('re-hydrates after an account reset clears local progress', async () => {
    await enableDojoProgressSync('u1', runtime);
    suspendDojoProgressSync(runtime);
    clearDojoProgress(runtime);
    await enableDojoProgressSync('u1', runtime);
    expect(platform.pullProgress).toHaveBeenCalledTimes(2);
  });

  it('aborts an in-flight converge push when an account reset clears progress', async () => {
    getDojoProgressStore(GAME_ID, runtime).markLevelComplete(LEVEL_ID, 3, 3);
    let releasePush!: (value: unknown) => void;
    let pushSignal: AbortSignal | undefined;
    platform.pushProgress.mockImplementationOnce((...args: unknown[]) => {
      pushSignal = (args[1] as { signal?: AbortSignal } | undefined)?.signal;
      return new Promise((resolve) => {
        releasePush = resolve;
      });
    });

    const enabling = enableDojoProgressSync('u1', runtime);
    await vi.waitFor(() => expect(platform.pushProgress).toHaveBeenCalledTimes(1));
    expect(pushSignal?.aborted).toBe(false);

    clearDojoProgress(runtime);
    expect(pushSignal?.aborted).toBe(true);
    releasePush({ ok: false, retryable: true, status: 0 });
    await enabling;

    await enableDojoProgressSync('u1', runtime);
    flushDojoProgressSync(runtime);
    await Promise.resolve();
    expect(platform.pushProgress).toHaveBeenCalledTimes(1);
    expect(platform.pullProgress).toHaveBeenCalledTimes(2);
  });

  it('does not open a progress store for unplayed catalog games on converge', async () => {
    await enableDojoProgressSync('u1', runtime);
    const opened = new Set(listPersistedDojoGameIds(runtime));
    expect(DOJO_GAMES.filter((game) => opened.has(game.id))).toEqual([]);
  });

  it('never converge-pushes levels a Free account left on this browser into another account', async () => {
    // Free account `free-a` plays: its completions are tagged as its own.
    setLocalLearningWriter('free-a');
    getDojoProgressStore(GAME_ID, runtime).markLevelComplete(LEVEL_ID, 3, 3);
    setLocalLearningWriter(null);
    expect(localLearningOwner()).toBe('free-a');

    await enableDojoProgressSync('pro-b', runtime);

    expect(platform.pullProgress).toHaveBeenCalledTimes(1);
    expect(platform.pushProgress).not.toHaveBeenCalled();
  });
});
