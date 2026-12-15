/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted(() => ({
  configured: () => Promise.resolve(true),
  me: () => Promise.resolve({ id: 'u1', is_anonymous: false }),
  pullProgress: vi.fn(),
  pushProgress: vi.fn(),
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
  pullAndMergeDojoProgress,
  resetDojoProgressSync,
} from './dojoProgressSync';
import { markLevelComplete, readVimProgress, writeVimProgress } from '@/store/vim/vimProgress';

function pushedRows(): { problemId: string; attempts: number; correct: number }[] {
  return platform.pushProgress.mock.calls.flatMap((call) => call[0] as never[]);
}

beforeEach(() => {
  localStorage.clear();
  writeVimProgress({ levels: {} });
  platform.pullProgress.mockReset().mockResolvedValue({ ok: true, status: 200, data: [] });
  platform.pushProgress.mockReset().mockResolvedValue({ ok: true, retryable: false, status: 200 });
});

afterEach(() => {
  resetDojoProgressSync();
});

describe('vim dojo sync bridge', () => {
  it('pushes a dojo:vim row when a vim level completes', async () => {
    await enableDojoProgressSync();
    markLevelComplete('basic-01', 3, 3);

    await vi.waitFor(() => expect(platform.pushProgress).toHaveBeenCalled());
    const row = pushedRows().find((r) => r.problemId === 'dojo:vim');
    expect(row).toBeTruthy();
    expect(row?.attempts).toBe(1);
    expect(row?.correct).toBe(3);
  });

  it('converge-pushes local vim progress with stars floored for legacy rows', async () => {
    // Completions recorded before stars were persisted normalize to stars: 0;
    // a row with completions but zero stars is the phantom shape pull ignores.
    writeVimProgress({ levels: { 'basic-01': { completed: true, bestMoves: 4, stars: 0 } } });

    await enableDojoProgressSync();

    const row = pushedRows().find((r) => r.problemId === 'dojo:vim');
    expect(row?.attempts).toBe(1);
    expect(row?.correct).toBe(1);
  });

  it('merges a remote dojo:vim row into the real vim store', async () => {
    const now = new Date().toISOString();
    platform.pullProgress.mockResolvedValue({
      ok: true,
      status: 200,
      data: [
        {
          problemId: 'dojo:vim',
          attempts: 2,
          correct: 5,
          streak: 2,
          bestStreak: 5,
          mastered: false,
          lastAttemptAt: now,
          updatedAt: now,
        },
      ],
    });

    await pullAndMergeDojoProgress();

    const progress = readVimProgress();
    expect(progress.levels['basic-01']?.completed).toBe(true);
    expect(progress.levels['basic-02']?.completed).toBe(true);
    expect(progress.levels['words-01']?.completed).toBeFalsy();
  });

  it('sends an existing local best even when the legacy server totals already match', async () => {
    writeVimProgress({ levels: { 'basic-01': { completed: true, bestMoves: 4, stars: 3 } } });
    platform.pullProgress.mockResolvedValue({
      ok: true,
      status: 200,
      data: [{ problemId: 'dojo:vim', attempts: 1, correct: 3, mastered: false }],
    });

    await enableDojoProgressSync();

    expect(pushedRows()).toContainEqual(
      expect.objectContaining({
        problemId: 'dojo:vim',
        dojoLevels: { 'basic-01': { bestMoves: 4, stars: 3 } },
      }),
    );
  });
});
