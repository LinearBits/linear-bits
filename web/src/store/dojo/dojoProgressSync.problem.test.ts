/**
 * @vitest-environment happy-dom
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
  pullAndMergeDojoProgress,
  pushDojoModuleNow,
  resetDojoProgressSync,
} from './dojoProgressSync';
import { clearDojoProgress, getDojoProgressStore } from './dojoProgress';
import { createAppRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { dojoLevelIdsFor } from '@/content/dojo/dojoLevelIds';
import { AUTHORED_PROBLEM_DOJO_PLUGIN_IDS } from '@/content/dojo/problem/_generated/problemDojoPluginIds';
import { hasProblemArcadeGame } from '@/content/dojo/problem-arcade/problemArcadeCatalog';

const ARCADE_PLUGIN_IDS = AUTHORED_PROBLEM_DOJO_PLUGIN_IDS.filter(hasProblemArcadeGame);
const GAME_ID = `problem-arcade:${ARCADE_PLUGIN_IDS[0]!}`;
const LEVEL_IDS = dojoLevelIdsFor(GAME_ID);

function pushedRows(): { problemId: string; attempts: number; correct: number }[] {
  return platform.pushProgress.mock.calls.flatMap((call) => call[0] as never[]);
}

let runtime: AppRuntime;

beforeEach(() => {
  runtime = createAppRuntime();
  localStorage.clear();
  clearDojoProgress(runtime);
  platform.pullProgress.mockReset().mockResolvedValue({ ok: true, status: 200, data: [] });
  platform.pushProgress.mockReset().mockResolvedValue({ ok: true, retryable: false, status: 200 });
});

afterEach(() => {
  resetDojoProgressSync(runtime);
});

describe('problem arcade sync bridge', () => {
  it('converge-pushes locally persisted arcade progress', async () => {
    getDojoProgressStore(GAME_ID, runtime).markLevelComplete(LEVEL_IDS[0]!, 3, 3);

    await enableDojoProgressSync(undefined, runtime);

    expect(pushedRows()).toContainEqual(
      expect.objectContaining({ problemId: `dojo:${GAME_ID}`, attempts: 1, correct: 3 }),
    );
  });

  it('pushes an arcade completion immediately after sync is enabled', async () => {
    await enableDojoProgressSync(undefined, runtime);
    getDojoProgressStore(GAME_ID, runtime).markLevelComplete(LEVEL_IDS[0]!, 2, 2);

    await vi.waitFor(() => expect(platform.pushProgress).toHaveBeenCalled());
    expect(pushedRows()).toContainEqual(
      expect.objectContaining({ problemId: `dojo:${GAME_ID}`, attempts: 1, correct: 2 }),
    );
  });

  it('converges a game known only from storage, then flushes nothing without walking keys', async () => {
    // No live store: only the enable-time storage scan can find this game.
    const persistedId = `problem-arcade:${ARCADE_PLUGIN_IDS.at(-1)!}`;
    const levelId = dojoLevelIdsFor(persistedId)[0]!;
    localStorage.setItem(
      STORAGE_KEYS.DOJO_PROGRESS(persistedId),
      JSON.stringify({ levels: { [levelId]: { completed: true, bestMoves: 2, stars: 3 } } }),
    );
    await enableDojoProgressSync(undefined, runtime);
    expect(pushedRows()).toContainEqual(
      expect.objectContaining({ problemId: `dojo:${persistedId}`, attempts: 1, correct: 3 }),
    );
    platform.pushProgress.mockClear();
    const key = vi.spyOn(localStorage, 'key');

    flushDojoProgressSync(runtime);

    await Promise.resolve();
    expect(platform.pushProgress).not.toHaveBeenCalled();
    expect(key).not.toHaveBeenCalled();
    key.mockRestore();
  });

  it('pulls a dojo:problem-arcade row into its canonical levels', async () => {
    const now = new Date().toISOString();
    platform.pullProgress.mockResolvedValue({
      ok: true,
      status: 200,
      data: [
        {
          problemId: `dojo:${GAME_ID}`,
          attempts: 2,
          correct: 4,
          streak: 2,
          bestStreak: 4,
          mastered: false,
          lastAttemptAt: now,
          updatedAt: now,
        },
      ],
    });

    await pullAndMergeDojoProgress(undefined, runtime);

    const progress = getDojoProgressStore(GAME_ID, runtime).read();
    expect(progress.levels[LEVEL_IDS[0]!]?.completed).toBe(true);
    expect(progress.levels[LEVEL_IDS[1]!]?.completed).toBe(true);
  });

  it('ignores malformed and retired per-problem ids at sync ingress', async () => {
    await enableDojoProgressSync(undefined, runtime);
    for (const gameId of [
      'problem-arcade:Binary-Search',
      'problem:binary-search',
      'problem-game:binary-search',
    ]) {
      getDojoProgressStore(gameId, runtime).markLevelComplete(`${gameId}:recognize`, 4, 3);
      await pushDojoModuleNow(gameId, runtime);
    }

    expect(platform.pushProgress).not.toHaveBeenCalled();
  });

  it('ignores a pulled row for a retired Recall Dojo id', async () => {
    const retiredId = 'problem:binary-search';
    const now = new Date().toISOString();
    platform.pullProgress.mockResolvedValue({
      ok: true,
      status: 200,
      data: [
        {
          problemId: `dojo:${retiredId}`,
          attempts: 5,
          correct: 15,
          streak: 5,
          bestStreak: 15,
          mastered: true,
          lastAttemptAt: now,
          updatedAt: now,
        },
      ],
    });

    await pullAndMergeDojoProgress(undefined, runtime);

    expect(getDojoProgressStore(retiredId, runtime).read().levels).toEqual({});
  });
});
