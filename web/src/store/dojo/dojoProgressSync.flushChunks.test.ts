/**
 * @vitest-environment happy-dom
 *
 * The page-hide flush rides keepalive requests, which browsers refuse past
 * 64 KiB (a budget shared with every other keepalive the page has in flight).
 * A large pending set goes out in small batches, and a refused batch re-queues
 * only its own games.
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
  DOJO_FLUSH_CHUNK_BYTES,
  chunkRowsForKeepalive,
  enableDojoProgressSync,
  flushDojoProgressSync,
  resetDojoProgressSync,
  suspendDojoProgressSync,
} from './dojoProgressSync';
import { clearDojoProgress, getDojoProgressStore } from './dojoProgress';
import { createAppRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { DOJO_GAMES } from '@/content/dojo/dojoRegistry';
import { dojoLevelIdsFor } from '@/content/dojo/dojoLevelIds';
import { AUTHORED_PROBLEM_DOJO_PLUGIN_IDS } from '@/content/dojo/problem/_generated/problemDojoPluginIds';
import { hasProblemArcadeGame } from '@/content/dojo/problem-arcade/problemArcadeCatalog';
import type { ProblemProgressRow } from '@/platform';

const OK = { ok: true, retryable: false, status: 200 };

interface PushCall {
  rows: ProblemProgressRow[];
  opts: { keepalive?: boolean } | undefined;
}

function pushCalls(): PushCall[] {
  return platform.pushProgress.mock.calls.map((call) => ({
    rows: call[0] as ProblemProgressRow[],
    opts: call[1] as PushCall['opts'],
  }));
}

function bodyBytes(rows: readonly ProblemProgressRow[]): number {
  return new TextEncoder().encode(JSON.stringify({ problems: rows })).length;
}

/** Completes one level in enough games that their rows pass several batches. */
function completeManyGames(runtime: AppRuntime): string[] {
  const gameIds = [
    ...DOJO_GAMES.map((game) => game.id),
    ...AUTHORED_PROBLEM_DOJO_PLUGIN_IDS.filter(hasProblemArcadeGame)
      .slice(0, 120)
      .map((pluginId) => `problem-arcade:${pluginId}`),
  ];
  const played: string[] = [];
  for (const gameId of gameIds) {
    const levelId = dojoLevelIdsFor(gameId)[0];
    if (!levelId) continue;
    getDojoProgressStore(gameId, runtime).markLevelComplete(levelId, 3, 3);
    played.push(gameId);
  }
  return played;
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
});

describe('chunkRowsForKeepalive', () => {
  const row = (n: number): ProblemProgressRow => ({
    problemId: `dojo:game-${n}`,
    attempts: 1,
    correct: 1,
    streak: 1,
    bestStreak: 1,
    mastered: false,
    lastAttemptAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  });

  it('keeps every body under the budget and every row in order', () => {
    const rows = Array.from({ length: 50 }, (_, n) => row(n));
    const chunks = chunkRowsForKeepalive(rows, 1024);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) expect(bodyBytes(chunk)).toBeLessThanOrEqual(1024);
    expect(chunks.flat()).toEqual(rows);
  });

  it('sends one body when the rows fit', () => {
    const rows = [row(1), row(2)];
    expect(chunkRowsForKeepalive(rows)).toEqual([rows]);
  });
});

describe('dojo page-hide flush', () => {
  it('sends a pending set larger than one keepalive body in batches under the cap', async () => {
    await enableDojoProgressSync('u1', runtime);
    suspendDojoProgressSync(runtime);
    const played = completeManyGames(runtime);
    expect(platform.pushProgress).not.toHaveBeenCalled();

    // Re-enabling for the hydrated account flushes the games queued meanwhile.
    await enableDojoProgressSync('u1', runtime);

    await vi.waitFor(() => expect(platform.pushProgress.mock.calls.length).toBeGreaterThan(1));
    const calls = pushCalls();
    for (const call of calls) {
      expect(call.opts?.keepalive).toBe(true);
      expect(bodyBytes(call.rows)).toBeLessThanOrEqual(DOJO_FLUSH_CHUNK_BYTES);
    }
    const sent = calls.flatMap((call) => call.rows.map((r) => r.problemId));
    expect(new Set(sent)).toEqual(new Set(played.map((id) => `dojo:${id}`)));
    expect(sent).toHaveLength(played.length);
  });

  it('re-queues only the batch the browser refused', async () => {
    await enableDojoProgressSync('u1', runtime);
    suspendDojoProgressSync(runtime);
    completeManyGames(runtime);
    platform.pushProgress.mockResolvedValueOnce({ ok: false, retryable: true, status: 0 });

    await enableDojoProgressSync('u1', runtime);
    await vi.waitFor(() => expect(platform.pushProgress.mock.calls.length).toBeGreaterThan(1));
    const refused = pushCalls()[0]!.rows.map((r) => r.problemId);
    const firstFlushCalls = platform.pushProgress.mock.calls.length;
    // Let the first flush read its results and re-queue the refused batch.
    await new Promise((resolve) => setTimeout(resolve, 0));

    flushDojoProgressSync(runtime);

    await vi.waitFor(() =>
      expect(platform.pushProgress.mock.calls.length).toBe(firstFlushCalls + 1),
    );
    const retried = pushCalls().at(-1)!;
    expect(retried.rows.map((r) => r.problemId)).toEqual(refused);
    expect(retried.opts?.keepalive).toBe(true);
  });
});
