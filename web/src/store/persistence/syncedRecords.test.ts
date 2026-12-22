/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';

const { pullMock, pushMock } = vi.hoisted(() => ({
  pullMock: vi.fn(),
  pushMock: vi.fn(),
}));

vi.mock('@/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform')>()),
  pullSyncedRecords: pullMock,
  pushSyncedRecords: pushMock,
}));

const OK = { ok: true, retryable: false, status: 200, code: '' };
const ACCOUNT = '5b0b1e1c-6a39-4f5e-9d55-0c2a4f0d3b11';
const RUN_KEY = STORAGE_KEYS.RUN_HISTORY(ACCOUNT, 'two-sum', 'java');
const RING = [
  { at: 1_700_000_000_000, status: 'passed', caseLabel: 'Suite', ms: 4, preview: 'ok' },
];

const iso = (ms: number) => new Date(ms).toISOString();

/** Fresh modules per test: each source reads storage and wires listeners at load. */
async function load({ active = true }: { active?: boolean } = {}) {
  const session = await import('./sync/syncSession');
  const queue = await import('./learningEventQueue');
  queue.setLearningEventQueueScope(ACCOUNT);
  const storage = await import('./storage');
  const scratch = await import('./multiScratchStore');
  const {
    runHistorySync,
    typeAlongRecordsSync,
    scratchPadsSync,
    mergeTimedLists,
    SYNCED_RING_LIMITS,
  } = await import('./syncedRecords');
  session.setSyncActive(active);
  return {
    storage,
    scratch,
    synced: {
      runHistorySync,
      typeAlongRecordsSync,
      scratchPadsSync,
      mergeTimedLists,
      SYNCED_RING_LIMITS,
    },
  };
}

function pushedTo(collection: string) {
  return pushMock.mock.calls.filter(([name]) => name === collection);
}

describe('synced records', () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
    pullMock.mockReset();
    pushMock.mockReset();
    pushMock.mockResolvedValue(OK);
    pullMock.mockResolvedValue({ ok: true, status: 200, data: [] });
  });

  afterEach(async () => {
    (await import('./sync/syncSession')).setSyncActive(false);
    localStorage.clear();
  });

  it('pushes a Run Studio ring under an account-free key, then its delete', async () => {
    const { storage, synced } = await load();
    storage.writeStorageJson(RUN_KEY, RING);
    await synced.runHistorySync.engine.flushAndWait();

    const [put] = pushedTo('run-history');
    expect(put?.[1]).toEqual([
      { key: 'run-history:two-sum:java', body: RING, updatedAt: expect.any(String) },
    ]);
    expect(put?.[2]).toEqual([]);
    const savedAt = (put?.[1] as { updatedAt: string }[])[0]!.updatedAt;

    storage.removeStorageValue(RUN_KEY);
    await synced.runHistorySync.engine.flushAndWait();
    const del = pushedTo('run-history').at(-1);
    expect(del?.[1]).toEqual([]);
    expect(del?.[2]).toEqual([{ key: 'run-history:two-sum:java', updatedAt: savedAt }]);
  });

  it('brings the account’s records into a second browser', async () => {
    pullMock.mockImplementation(async (collection: string) => ({
      ok: true,
      status: 200,
      data:
        collection === 'run-history'
          ? [{ key: 'run-history:two-sum:java', body: RING, updatedAt: iso(5_000) }]
          : [
              {
                key: 'typealong-best:two-sum:0',
                body: { version: 1, best: { wpm: 72, accuracy: 0.98, seconds: 30 } },
                updatedAt: iso(6_000),
              },
            ],
    }));
    const { synced } = await load();

    expect(await synced.runHistorySync.engine.hydrateReplace()).toBe(true);
    expect(await synced.typeAlongRecordsSync.engine.hydrateReplace()).toBe(true);

    expect(JSON.parse(localStorage.getItem(RUN_KEY)!)).toEqual(RING);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.TYPEALONG_BEST('two-sum', 0))!)).toEqual({
      version: 1,
      best: { wpm: 72, accuracy: 0.98, seconds: 30 },
    });
    // Nothing local was newer, so nothing went back up.
    expect(pushMock).not.toHaveBeenCalled();
  });

  it('merges this browser’s unsynced records up instead of replacing them with an empty account', async () => {
    localStorage.setItem(RUN_KEY, JSON.stringify(RING));
    const { synced } = await load();

    expect(await synced.runHistorySync.engine.hydrateReplace()).toBe(true);

    expect(JSON.parse(localStorage.getItem(RUN_KEY)!)).toEqual(RING);
    expect(pushedTo('run-history')[0]?.[1]).toEqual([
      { key: 'run-history:two-sum:java', body: RING, updatedAt: expect.any(String) },
    ]);
  });

  it('drops a record another device deleted once this browser had synced it', async () => {
    localStorage.setItem(RUN_KEY, JSON.stringify(RING));
    localStorage.setItem(
      STORAGE_KEYS.SYNCED_RECORDS_TIMES('run-history'),
      JSON.stringify({ [RUN_KEY]: 5_000 }),
    );
    localStorage.setItem(
      STORAGE_KEYS.SYNCED_RECORDS_BASELINE('run-history', ACCOUNT),
      JSON.stringify({ 'run-history:two-sum:java': 5_000 }),
    );
    const { synced } = await load();

    expect(await synced.runHistorySync.engine.hydrateReplace()).toBe(true);

    expect(localStorage.getItem(RUN_KEY)).toBeNull();
    expect(pushMock).not.toHaveBeenCalled();
  });

  it('unions history rings and keeps the better personal best when both devices changed', async () => {
    const { synced } = await load();
    const local = {
      'run-history:a:java': { v: [{ at: 3 }, { at: 1 }], t: 10 },
      'typealong-best:a:0': {
        v: { version: 1, best: { wpm: 90, accuracy: 0.9, seconds: 40 } },
        t: 10,
      },
    };
    const remote = {
      'run-history:a:java': { v: [{ at: 2 }, { at: 1 }], t: 20 },
      'typealong-best:a:0': {
        v: { version: 1, best: { wpm: 70, accuracy: 0.99, seconds: 35 } },
        t: 20,
      },
    };
    const runs = synced.runHistorySync.merge(local, remote)['run-history:a:java']!;
    expect(runs.v).toEqual([{ at: 3 }, { at: 2 }, { at: 1 }]);
    expect(runs.t).toBe(21);
    const best = synced.typeAlongRecordsSync.merge(local, remote)['typealong-best:a:0']!;
    expect(best.v).toEqual({ version: 1, best: { wpm: 90, accuracy: 0.99, seconds: 35 } });
  });

  it('keeps an oldest-first ring oldest-first and capped', async () => {
    const { synced } = await load();
    expect(synced.mergeTimedLists([{ at: 2 }, { at: 4 }], [{ at: 1 }, { at: 3 }], 3)).toEqual([
      { at: 2 },
      { at: 3 },
      { at: 4 },
    ]);
  });

  it('caps merged rings where their writers do', async () => {
    const { synced } = await load();
    const runHistory = await import('@/store/persistence/runHistory');
    const lesson =
      await import('@/surfaces/learning/learn/studio/components/runner/lessonRunnerModel');
    expect(synced.SYNCED_RING_LIMITS.runHistory).toBe(runHistory.RUN_HISTORY_LIMIT);
    expect(synced.SYNCED_RING_LIMITS.lessonRunHistory).toBe(lesson.RUN_HISTORY_LIMIT);
    expect(synced.SYNCED_RING_LIMITS.lessonRunSnapshots).toBe(lesson.SNAPSHOT_LIMIT);
    const typeAlong = await import('@/store/typealong/typeAlongStats');
    const runs = Array.from({ length: 20 }, (_, index) => ({
      wpm: 50,
      accuracy: 1,
      mistakes: 0,
      seconds: 10,
      at: index + 1,
    }));
    for (const run of runs) typeAlong.pushHistory('cap-probe', 0, run);
    expect(typeAlong.loadHistory('cap-probe', 0)).toHaveLength(
      synced.SYNCED_RING_LIMITS.typeAlongHistory,
    );
  });

  it('makes no request for Free or a device-only choice', async () => {
    const { storage, synced } = await load({ active: false });
    storage.writeStorageJson(RUN_KEY, RING);
    storage.writeStorageJson(STORAGE_KEYS.TYPEALONG_WEAKKEYS, { a: 3 });

    expect(await synced.runHistorySync.engine.flushAndWait()).toBe(true);
    expect(await synced.runHistorySync.engine.hydrateReplace()).toBe(false);
    expect(await synced.scratchPadsSync.engine.hydrateReplace()).toBe(false);
    expect(pullMock).not.toHaveBeenCalled();
    expect(pushMock).not.toHaveBeenCalled();
    // The browser copy is untouched.
    expect(JSON.parse(localStorage.getItem(RUN_KEY)!)).toEqual(RING);
  });

  it('pushes edited scratch pads but never My Notes, and keeps pads on sign-out', async () => {
    const { scratch, synced } = await load();
    scratch.setMultiScratchScope(ACCOUNT);
    const pad = scratch.createScratch({ title: 'Heaps', content: 'heapq.heappush(h, 1)' });
    await synced.scratchPadsSync.engine.flushAndWait();

    const keys = pushedTo('scratch-pads').flatMap(([, records]) =>
      (records as { key: string }[]).map((record) => record.key),
    );
    expect(keys).toContain(pad.id);
    expect(keys).not.toContain('default-scratch-note');

    synced.scratchPadsSync.engine.reset();
    expect(scratch.getMultiScratches().some((s) => s.id === pad.id)).toBe(true);
  });

  it('shows pads saved on another device after sign-in', async () => {
    pullMock.mockImplementation(async (collection: string) => ({
      ok: true,
      status: 200,
      data:
        collection === 'scratch-pads'
          ? [
              {
                key: 'scratch-from-laptop',
                body: {
                  id: 'scratch-from-laptop',
                  title: 'From the laptop',
                  type: 'code',
                  codeLang: 'python',
                  content: 'print(1)',
                  tags: [],
                  pinned: false,
                  createdAt: 1_000,
                  updatedAt: 2_000,
                },
                updatedAt: iso(2_000),
              },
            ]
          : [],
    }));
    const { scratch, synced } = await load();
    scratch.setMultiScratchScope(ACCOUNT);

    expect(await synced.scratchPadsSync.engine.hydrateReplace()).toBe(true);

    const pads = scratch.getMultiScratches();
    expect(pads.find((s) => s.id === 'scratch-from-laptop')?.title).toBe('From the laptop');
    expect(pads.some((s) => s.id === 'default-scratch-note')).toBe(true);
  });

  describe('scratch pads across browsers', () => {
    const SANDBOX = 'starter-algorithm-sandbox';
    const DESIGN = 'starter-system-design';
    const padRow = (id: string, content: string, at: number) => ({
      key: id,
      body: {
        id,
        title: id,
        type: 'code',
        codeLang: 'python',
        content,
        tags: [],
        pinned: false,
        createdAt: 1_000,
        updatedAt: at,
      },
      updatedAt: iso(at),
    });
    const accountHolds = (...rows: ReturnType<typeof padRow>[]) =>
      pullMock.mockImplementation(async (collection: string) => ({
        ok: true,
        status: 200,
        data: collection === 'scratch-pads' ? rows : [],
      }));
    const openBrowser = async () => {
      const { scratch, synced } = await load();
      scratch.setMultiScratchScope(ACCOUNT);
      expect(await synced.scratchPadsSync.engine.hydrateReplace()).toBe(true);
      return { scratch, synced };
    };
    const padIds = (scratch: Awaited<ReturnType<typeof load>>['scratch']) =>
      scratch.getMultiScratches().map((pad) => pad.id);
    /** The tab closes before its debounced push, and the page opens again. */
    const reload = () => vi.resetModules();

    it('keeps an edited starter pad when a new browser opens the account', async () => {
      accountHolds(padRow(SANDBOX, 'my work', 5_000), padRow(DESIGN, '{}', 4_000));
      const { scratch } = await openBrowser();

      expect(scratch.getScratch(SANDBOX)?.content).toBe('my work');
      expect(pushMock).not.toHaveBeenCalled();
    });

    it('does not bring a deleted starter pad back in a new browser', async () => {
      accountHolds(padRow(SANDBOX, 'my work', 5_000));
      const { scratch } = await openBrowser();

      expect(padIds(scratch)).not.toContain(DESIGN);
      expect(pushMock).not.toHaveBeenCalled();
    });

    it('still gives an empty account its starter pads', async () => {
      const { scratch } = await openBrowser();

      expect(padIds(scratch)).toEqual(expect.arrayContaining([SANDBOX, DESIGN]));
      const [, records] = pushedTo('scratch-pads').at(-1)!;
      expect((records as { key: string }[]).map((row) => row.key).sort()).toEqual([
        SANDBOX,
        DESIGN,
      ]);
    });

    it('finishes a delete the closed tab never sent', async () => {
      accountHolds(padRow('pad-a', 'a', 5_000), padRow('pad-b', 'b', 6_000));
      const first = await openBrowser();
      expect(first.scratch.deleteScratch('pad-a')).toBe(true);
      expect(pushMock).not.toHaveBeenCalled();
      reload();

      const second = await openBrowser();
      expect(padIds(second.scratch)).not.toContain('pad-a');
      expect(pushedTo('scratch-pads').at(-1)?.[2]).toEqual([
        { key: 'pad-a', updatedAt: iso(5_000) },
      ]);
      expect(
        localStorage.getItem(STORAGE_KEYS.SYNCED_RECORDS_DELETED('scratch-pads', ACCOUNT)),
      ).toBeNull();
    });

    it('keeps a pad another device changed after the version deleted here', async () => {
      accountHolds(padRow('pad-a', 'a', 5_000), padRow('pad-b', 'b', 6_000));
      const first = await openBrowser();
      first.scratch.deleteScratch('pad-a');
      reload();

      accountHolds(padRow('pad-a', 'edited on the laptop', 9_000), padRow('pad-b', 'b', 6_000));
      const second = await openBrowser();
      expect(second.scratch.getScratch('pad-a')?.content).toBe('edited on the laptop');
    });
  });
});
