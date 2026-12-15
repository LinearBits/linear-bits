/**
 * @vitest-environment happy-dom
 *
 * Problem tags used to push every tagged item and the server replaced its set
 * with that, so a stale tab wiped tags made on other devices. These pin the
 * per-tag delta that replaced it (see bookmarks.test.ts for the same contract
 * on the simpler set).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { syncFailure, type SyncResult } from '@/lib/network/syncResult';

interface Row {
  itemId: string;
  tags: string[];
}
type Delta = { add: Row[]; remove: Row[] };

const pullMock = vi.hoisted(() => vi.fn());
const pushDeltaMock = vi.hoisted(() => vi.fn());

vi.mock('@/platform', () => ({
  pullProblemTags: pullMock,
  pushProblemTagDelta: pushDeltaMock,
}));

const SERVER_TAG_CAP = 12;

/** A server that applies per-tag deltas to its own rows, like the PATCH route. */
function fakeServer(initial: Record<string, string[]>) {
  const stored = new Map(Object.entries(initial));
  const rows = (): Row[] => [...stored].map(([itemId, tags]) => ({ itemId, tags: [...tags] }));
  pullMock.mockImplementation(async () => ({ ok: true, status: 200, data: rows() }));
  pushDeltaMock.mockImplementation(async (delta: Delta): Promise<SyncResult> => {
    for (const row of [...delta.add, ...delta.remove]) {
      if (row.tags.length === 0 || row.tags.length > SERVER_TAG_CAP) return syncFailure(400, 'bad');
    }
    for (const list of [delta.add, delta.remove]) {
      if (new Set(list.map((row) => row.itemId)).size !== list.length)
        return syncFailure(400, 'dup');
    }
    for (const row of delta.remove) {
      const kept = (stored.get(row.itemId) ?? []).filter((tag) => !row.tags.includes(tag));
      if (kept.length) stored.set(row.itemId, kept);
      else stored.delete(row.itemId);
    }
    for (const row of delta.add) {
      const next = [...(stored.get(row.itemId) ?? [])];
      for (const tag of row.tags) {
        if (!next.includes(tag) && next.length < SERVER_TAG_CAP) next.push(tag);
      }
      stored.set(row.itemId, next);
    }
    return { ok: true, retryable: false, status: 200, code: 'synced', value: rows() };
  });
  return { stored, snapshot: () => Object.fromEntries(stored) };
}

async function load() {
  const tags = await import('./problemTags');
  const session = await import('@/store/persistence/sync/syncSession');
  const engines = session.allSyncs();
  expect(engines).toHaveLength(1);
  return { tags, session, engine: engines[0]! };
}

const sentDeltas = () => pushDeltaMock.mock.calls.map(([delta]) => delta as Delta);

describe('problem tag delta sync', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    pullMock.mockReset();
    pushDeltaMock.mockReset();
  });

  afterEach(async () => {
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    setSyncActive(false);
    vi.useRealTimers();
    vi.resetModules();
  });

  it('sends the last grouped tag changes with keepalive on a final flush', async () => {
    const server = fakeServer({ 'two-sum': ['revisit'] });
    const { tags, session, engine } = await load();
    session.setSyncActive(true);
    expect(await engine.hydrateReplace()).toBe(true);

    tags.addItemTag('two-sum', 'Warmup');
    tags.removeItemTag('two-sum', 'revisit');
    expect(pushDeltaMock).not.toHaveBeenCalled();
    engine.flush(true);

    expect(pushDeltaMock).toHaveBeenCalledWith(
      {
        add: [{ itemId: 'two-sum', tags: ['warmup'] }],
        remove: [{ itemId: 'two-sum', tags: ['revisit'] }],
      },
      { keepalive: true },
    );
    await vi.advanceTimersByTimeAsync(2500);
    expect(pushDeltaMock).toHaveBeenCalledTimes(1);
    expect(server.snapshot()).toEqual({ 'two-sum': ['warmup'] });
  });

  it("sends only the tag this tab changed, so another device's tags survive a stale tab", async () => {
    const server = fakeServer({ 'two-sum': ['revisit'] });
    const { tags, session, engine } = await load();
    session.setSyncActive(true);
    expect(await engine.hydrateReplace()).toBe(true);

    // Another device tags the same problem and a second one meanwhile.
    server.stored.set('two-sum', ['revisit', 'tricky']);
    server.stored.set('lru-cache', ['asked at x']);

    tags.addItemTag('two-sum', 'Warmup');
    tags.removeItemTag('two-sum', 'revisit');
    await vi.advanceTimersByTimeAsync(1000);

    expect(sentDeltas()).toEqual([
      {
        add: [{ itemId: 'two-sum', tags: ['warmup'] }],
        remove: [{ itemId: 'two-sum', tags: ['revisit'] }],
      },
    ]);
    const merged = { 'two-sum': ['tricky', 'warmup'], 'lru-cache': ['asked at x'] };
    expect(server.snapshot()).toEqual(merged);
    // The acknowledged rows replace the stale local set.
    expect(tags.problemTagsSnapshot().items).toEqual(merged);
  });

  it('keeps the delta across a failed push and resends it on the retry', async () => {
    const server = fakeServer({});
    const { tags, session } = await load();
    session.setSyncActive(true);
    pushDeltaMock.mockImplementationOnce(async () => syncFailure(503, 'unavailable'));

    tags.setItemTags('two-sum', ['tricky', 'revisit']);
    await vi.advanceTimersByTimeAsync(1000);
    expect(server.snapshot()).toEqual({});
    expect(tags.tagsForItem('two-sum')).toEqual(['tricky', 'revisit']);

    await vi.advanceTimersByTimeAsync(4000);
    const wanted = { add: [{ itemId: 'two-sum', tags: ['tricky', 'revisit'] }], remove: [] };
    expect(sentDeltas()).toEqual([wanted, wanted]);
    expect(server.snapshot()).toEqual({ 'two-sum': ['tricky', 'revisit'] });

    // Acknowledged operations are not sent again.
    tags.addItemTag('lru-cache', 'later');
    await vi.advanceTimersByTimeAsync(1000);
    expect(sentDeltas().at(-1)).toEqual({
      add: [{ itemId: 'lru-cache', tags: ['later'] }],
      remove: [],
    });
  });

  it('adopts the server rows on an account load without pushing', async () => {
    fakeServer({ 'two-sum': ['tricky'] });
    const { tags, session, engine } = await load();
    tags.setItemTags('left-over', ['previous session']);
    session.setSyncActive(true);

    expect(await engine.hydrateReplace()).toBe(true);

    expect(tags.problemTagsSnapshot().items).toEqual({ 'two-sum': ['tricky'] });
    await vi.advanceTimersByTimeAsync(5000);
    expect(pushDeltaMock).not.toHaveBeenCalled();
  });

  it("sends a guest's leftover tags as adds when they sign in", async () => {
    const server = fakeServer({ 'two-sum': ['tricky'] });
    const { tags, session, engine } = await load();
    tags.setItemTags('two-sum', ['tricky', 'mine']);
    tags.setItemTags('lru-cache', ['guest tag']);
    tags.setItemTags('dropped', ['x']);
    tags.setItemTags('dropped', []);
    session.setSyncActive(true);

    expect(await engine.hydrate()).toBe(true);

    expect(sentDeltas()).toEqual([
      {
        add: [
          { itemId: 'two-sum', tags: ['mine'] },
          { itemId: 'lru-cache', tags: ['guest tag'] },
        ],
        remove: [],
      },
    ]);
    expect(server.snapshot()).toEqual({
      'two-sum': ['tricky', 'mine'],
      'lru-cache': ['guest tag'],
    });
  });

  it('drops queued operations on sign-out so they never reach the next account', async () => {
    fakeServer({});
    const { tags, session, engine } = await load();
    session.setSyncActive(true);
    tags.addItemTag('two-sum', 'previous account');
    engine.reset();

    tags.addItemTag('lru-cache', 'next account');
    await vi.advanceTimersByTimeAsync(1000);

    expect(sentDeltas()).toEqual([
      { add: [{ itemId: 'lru-cache', tags: ['next account'] }], remove: [] },
    ]);
  });

  it('splits more removals than one row may carry across requests', async () => {
    const first = Array.from({ length: 12 }, (_, i) => `a${i}`);
    const second = Array.from({ length: 12 }, (_, i) => `b${i}`);
    const server = fakeServer({ 'two-sum': first });
    const { tags, session, engine } = await load();
    session.setSyncActive(true);
    await engine.hydrateReplace();
    const landing = pushDeltaMock.getMockImplementation()!;
    pushDeltaMock.mockImplementation(async () => syncFailure(0, 'offline'));

    // Offline churn: twelve tags replaced, then the replacements removed too.
    tags.setItemTags('two-sum', second);
    await vi.advanceTimersByTimeAsync(1000);
    server.stored.set('two-sum', second);
    tags.setItemTags('two-sum', ['kept']);
    pushDeltaMock.mockClear();
    pushDeltaMock.mockImplementation(landing);
    await vi.advanceTimersByTimeAsync(40_000);

    const removed = sentDeltas().flatMap((delta) => delta.remove.flatMap((row) => row.tags));
    expect(removed.sort()).toEqual([...first, ...second].sort());
    for (const delta of sentDeltas()) {
      for (const row of [...delta.add, ...delta.remove]) {
        expect(row.tags.length).toBeLessThanOrEqual(SERVER_TAG_CAP);
      }
    }
    expect(server.snapshot()).toEqual({ 'two-sum': ['kept'] });
  });
});
