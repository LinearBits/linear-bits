/**
 * @vitest-environment happy-dom
 *
 * Bookmarks used to push the whole local list and the server replaced its set
 * with it, so a tab that last pulled hours ago deleted every bookmark saved on
 * another device since. These pin the replacement: only this device's own adds
 * and removes travel, and the server's answer is what the store ends up holding.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { syncFailure, type SyncResult } from '@/lib/network/syncResult';

const pullMock = vi.hoisted(() => vi.fn());
const pushDeltaMock = vi.hoisted(() => vi.fn());

vi.mock('@/platform', () => ({
  pullBookmarks: pullMock,
  pushBookmarkDelta: pushDeltaMock,
}));

type Delta = { add: string[]; remove: string[] };

const ack = (itemIds: string[]): SyncResult => ({
  ok: true,
  retryable: false,
  status: 200,
  code: 'synced',
  value: itemIds,
});

/** A server that applies deltas to its own set, the way the PATCH route does. */
function fakeServer(initial: string[]) {
  const stored = new Set(initial);
  pullMock.mockImplementation(async () => ({ ok: true, status: 200, data: [...stored] }));
  pushDeltaMock.mockImplementation(async (delta: Delta) => {
    for (const id of delta.remove) stored.delete(id);
    for (const id of delta.add) stored.add(id);
    return ack([...stored]);
  });
  return stored;
}

async function load() {
  const bookmarks = await import('./bookmarks');
  const session = await import('@/store/persistence/sync/syncSession');
  const engines = session.allSyncs();
  expect(engines).toHaveLength(1);
  return { bookmarks, session, engine: engines[0]! };
}

const sorted = (ids: Iterable<string>) => [...ids].sort();
const sentDeltas = () => pushDeltaMock.mock.calls.map(([delta]) => delta as Delta);

describe('bookmark delta sync', () => {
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

  it('does not sync a bookmark list that is already saved', async () => {
    fakeServer([]);
    const { bookmarks, session, engine } = await load();
    session.setSyncActive(true);
    expect(await engine.hydrateReplace()).toBe(true);
    bookmarks.setBookmarks(['two-sum']);
    await vi.advanceTimersByTimeAsync(2500);
    pushDeltaMock.mockClear();
    const saved = bookmarks.bookmarksSnapshot();

    bookmarks.setBookmarks(['two-sum']);
    await vi.advanceTimersByTimeAsync(2500);

    expect(pushDeltaMock).not.toHaveBeenCalled();
    expect(bookmarks.bookmarksSnapshot()).toBe(saved);
  });

  it('sends the last bookmark toggle with keepalive on a final flush', async () => {
    const server = fakeServer(['two-sum']);
    const { bookmarks, session, engine } = await load();
    session.setSyncActive(true);
    expect(await engine.hydrateReplace()).toBe(true);

    bookmarks.toggleBookmark('two-sum');
    expect(pushDeltaMock).not.toHaveBeenCalled();
    engine.flush(true);

    expect(pushDeltaMock).toHaveBeenCalledWith(
      { add: [], remove: ['two-sum'] },
      { keepalive: true },
    );
    await vi.advanceTimersByTimeAsync(2500);
    expect(pushDeltaMock).toHaveBeenCalledTimes(1);
    expect(server.has('two-sum')).toBe(false);
  });

  it("sends only this tab's toggle, so another device's saves survive a stale tab", async () => {
    const server = fakeServer(['old']);
    const { bookmarks, session, engine } = await load();
    session.setSyncActive(true);
    expect(await engine.hydrateReplace()).toBe(true);
    expect(bookmarks.bookmarksSnapshot().itemIds).toEqual(['old']);

    // Device B saves five while this tab sits open on its old list.
    for (const id of ['b1', 'b2', 'b3', 'b4', 'b5']) server.add(id);

    bookmarks.toggleBookmark('mine');
    await vi.advanceTimersByTimeAsync(2500);

    expect(sentDeltas()).toEqual([{ add: ['mine'], remove: [] }]);
    expect(sorted(server)).toEqual(['b1', 'b2', 'b3', 'b4', 'b5', 'mine', 'old']);
    // The acknowledged set replaces the stale list.
    expect(sorted(bookmarks.bookmarksSnapshot().itemIds)).toEqual(sorted(server));
  });

  it('propagates an un-save as an explicit remove', async () => {
    const server = fakeServer(['a', 'b']);
    const { bookmarks, session, engine } = await load();
    session.setSyncActive(true);
    await engine.hydrateReplace();

    bookmarks.toggleBookmark('a');
    await vi.advanceTimersByTimeAsync(2500);

    expect(sentDeltas()).toEqual([{ add: [], remove: ['a'] }]);
    expect([...server]).toEqual(['b']);
    expect(bookmarks.bookmarksSnapshot().itemIds).toEqual(['b']);
  });

  it('collapses a save undone before the push into the last intent', async () => {
    fakeServer([]);
    const { bookmarks, session } = await load();
    session.setSyncActive(true);

    bookmarks.toggleBookmark('a');
    bookmarks.toggleBookmark('b');
    bookmarks.toggleBookmark('a');
    await vi.advanceTimersByTimeAsync(2500);

    // The remove still goes out: an earlier keepalive flush may have delivered
    // the add, and removing a bookmark the server never had is a no-op.
    expect(sentDeltas()).toEqual([{ add: ['b'], remove: ['a'] }]);
  });

  it('keeps the delta across a failed push and resends it on the retry', async () => {
    const server = fakeServer(['old']);
    const { bookmarks, session, engine } = await load();
    session.setSyncActive(true);
    await engine.hydrateReplace();
    const landing = pushDeltaMock.getMockImplementation()!;
    pushDeltaMock.mockImplementationOnce(async () => syncFailure(503, 'unavailable'));

    bookmarks.toggleBookmark('a');
    bookmarks.toggleBookmark('old');
    await vi.advanceTimersByTimeAsync(2500);
    expect(sentDeltas()).toEqual([{ add: ['a'], remove: ['old'] }]);
    expect([...server]).toEqual(['old']);
    // Local keeps the learner's edit while the server has not taken it.
    expect(bookmarks.bookmarksSnapshot().itemIds).toEqual(['a']);

    await vi.advanceTimersByTimeAsync(4000);
    expect(sentDeltas()).toEqual([
      { add: ['a'], remove: ['old'] },
      { add: ['a'], remove: ['old'] },
    ]);
    expect([...server]).toEqual(['a']);

    // Acknowledged operations are not sent again.
    pushDeltaMock.mockImplementation(landing);
    bookmarks.toggleBookmark('later');
    await vi.advanceTimersByTimeAsync(2500);
    expect(sentDeltas().at(-1)).toEqual({ add: ['later'], remove: [] });
  });

  it('keeps an edit made while a push is in flight queued for the next one', async () => {
    const server = fakeServer([]);
    const { bookmarks, session } = await load();
    session.setSyncActive(true);
    const apply = pushDeltaMock.getMockImplementation()!;
    let release!: () => void;
    pushDeltaMock.mockImplementationOnce(async (delta: Delta) => {
      await new Promise<void>((done) => {
        release = done;
      });
      return apply(delta);
    });

    bookmarks.toggleBookmark('a');
    await vi.advanceTimersByTimeAsync(2500);
    bookmarks.toggleBookmark('a');
    bookmarks.toggleBookmark('b');
    release();
    await vi.advanceTimersByTimeAsync(2500);

    expect(sentDeltas()).toEqual([
      { add: ['a'], remove: [] },
      { add: ['b'], remove: ['a'] },
    ]);
    expect([...server]).toEqual(['b']);
    expect(bookmarks.bookmarksSnapshot().itemIds).toEqual(['b']);
  });

  it('adopts the server set on an account load without pushing', async () => {
    fakeServer(['r1', 'r2']);
    const { bookmarks, session, engine } = await load();
    bookmarks.setBookmarks(['left-by-the-previous-session']);
    session.setSyncActive(true);

    expect(await engine.hydrateReplace()).toBe(true);

    expect(bookmarks.bookmarksSnapshot().itemIds).toEqual(['r1', 'r2']);
    await vi.advanceTimersByTimeAsync(5000);
    expect(pushDeltaMock).not.toHaveBeenCalled();
  });

  it("sends a guest's leftover saves as adds when they sign in", async () => {
    const server = fakeServer(['r1']);
    const { bookmarks, session, engine } = await load();
    // Guest edits: never queued for a server, including the un-save.
    bookmarks.toggleBookmark('g1');
    bookmarks.toggleBookmark('g2');
    bookmarks.toggleBookmark('r1');
    bookmarks.toggleBookmark('r1');
    session.setSyncActive(true);

    expect(await engine.hydrate()).toBe(true);

    expect(sentDeltas()).toEqual([{ add: ['g1', 'g2'], remove: [] }]);
    expect(sorted(server)).toEqual(['g1', 'g2', 'r1']);
    expect(sorted(bookmarks.bookmarksSnapshot().itemIds)).toEqual(['g1', 'g2', 'r1']);
  });

  it('does not let a pulled copy undo an un-save that is still waiting to be sent', async () => {
    const server = fakeServer(['x', 'y']);
    const { bookmarks, session, engine } = await load();
    session.setSyncActive(true);
    await engine.hydrateReplace();
    const landing = pushDeltaMock.getMockImplementation()!;
    pushDeltaMock.mockImplementation(async () => syncFailure(0, 'offline'));

    bookmarks.toggleBookmark('x');
    await vi.advanceTimersByTimeAsync(2500);
    expect([...server]).toEqual(['x', 'y']);

    // Back online: the reload-style hydrate finds unpushed work and merges.
    pushDeltaMock.mockImplementation(landing);
    server.add('z');
    expect(await engine.hydrateReplace()).toBe(true);

    expect(sentDeltas().at(-1)).toEqual({ add: [], remove: ['x'] });
    expect(sorted(server)).toEqual(['y', 'z']);
    expect(sorted(bookmarks.bookmarksSnapshot().itemIds)).toEqual(['y', 'z']);
  });

  it('keeps an offline un-save across a reload instead of merging it back', async () => {
    const server = fakeServer(['x', 'y']);
    let { bookmarks, session, engine } = await load();
    session.setSyncActive(true);
    await engine.hydrateReplace();
    const landing = pushDeltaMock.getMockImplementation()!;
    pushDeltaMock.mockImplementation(async () => syncFailure(0, 'offline'));

    bookmarks.toggleBookmark('x');
    await vi.advanceTimersByTimeAsync(2500);
    expect([...server]).toEqual(['x', 'y']);

    // Reload: fresh modules, only localStorage carries over.
    session.setSyncActive(false);
    vi.resetModules();
    ({ bookmarks, session, engine } = await load());
    pushDeltaMock.mockImplementation(landing);
    session.setSyncActive(true);
    expect(await engine.hydrateReplace()).toBe(true);

    expect(sentDeltas().at(-1)).toEqual({ add: [], remove: ['x'] });
    expect(sorted(server)).toEqual(['y']);
    expect(sorted(bookmarks.bookmarksSnapshot().itemIds)).toEqual(['y']);
  });

  it('drops queued operations on sign-out so they never reach the next account', async () => {
    fakeServer([]);
    const { bookmarks, session, engine } = await load();
    session.setSyncActive(true);
    bookmarks.toggleBookmark('previous-account');
    engine.reset();

    bookmarks.toggleBookmark('next-account');
    await vi.advanceTimersByTimeAsync(2500);

    expect(sentDeltas()).toEqual([{ add: ['next-account'], remove: [] }]);
  });

  it('does not re-add a bookmark another device removed while this one had its own offline save', async () => {
    const server = fakeServer(['a', 'b']);
    const { bookmarks, session, engine } = await load();
    session.setSyncActive(true);
    await engine.hydrateReplace();
    const landing = pushDeltaMock.getMockImplementation()!;
    pushDeltaMock.mockImplementation(async () => syncFailure(0, 'offline'));

    bookmarks.toggleBookmark('c');
    await vi.advanceTimersByTimeAsync(2500);
    server.delete('b');

    pushDeltaMock.mockImplementation(landing);
    expect(await engine.hydrateReplace()).toBe(true);

    expect(sentDeltas().at(-1)).toEqual({ add: ['c'], remove: [] });
    expect(sorted(server)).toEqual(['a', 'c']);
    expect(sorted(bookmarks.bookmarksSnapshot().itemIds)).toEqual(['a', 'c']);
  });

  it('splits an oversized delta across requests and settles each one', async () => {
    const server = fakeServer([]);
    const { bookmarks, session } = await load();
    session.setSyncActive(true);
    const ids = Array.from({ length: 4500 }, (_, i) => `item-${i}`);

    bookmarks.setBookmarks(ids);
    await vi.advanceTimersByTimeAsync(2500);

    expect(sentDeltas().map((delta) => delta.add.length)).toEqual([2000, 2000, 500]);
    expect(server.size).toBe(4500);
  });

  it('preserves local guest bookmarks on sign-in even when the account holds a legacy alias id', async () => {
    const server = fakeServer(['imp-26-subsets']);
    const { bookmarks, session, engine } = await load();

    // Saved as a guest while syncActive === false (pending delta set is empty).
    bookmarks.toggleBookmark('two-sum');
    bookmarks.toggleBookmark('lru-cache');
    expect(sorted(bookmarks.bookmarksSnapshot().itemIds)).toEqual(['lru-cache', 'two-sum']);

    session.setSyncActive(true);
    expect(await engine.hydrate()).toBe(true);

    expect(sorted(server)).toEqual(['lru-cache', 'subsets', 'two-sum']);
    expect(sorted(bookmarks.bookmarksSnapshot().itemIds)).toEqual([
      'lru-cache',
      'subsets',
      'two-sum',
    ]);
  });
});
