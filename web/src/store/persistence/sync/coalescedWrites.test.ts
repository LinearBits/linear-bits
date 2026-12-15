/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSyncStore, type SyncStore } from '@/store/createSyncStore';
import { createCoalescedBlobWriter, createKeyedWriteQueue } from './coalescedWrites';

interface Box {
  n: number;
}

const isOk = (v: unknown): v is { ok: boolean } =>
  !!v && typeof v === 'object' && typeof (v as { ok?: unknown }).ok === 'boolean';

function hideTab(): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
  try {
    document.dispatchEvent(new Event('visibilitychange'));
  } finally {
    Reflect.deleteProperty(document, 'visibilityState');
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('createCoalescedBlobWriter', () => {
  it('writes once per interval, serves the pending value, and settles the store baseline', () => {
    const KEY = 'linear-pad:test-blob';
    let store: SyncStore<Box>;
    const blob = createCoalescedBlobWriter<Box>(KEY, () => store, 500);
    store = createSyncStore<Box>(KEY, () => blob.pending() ?? { n: 0 }, blob.persist);
    const setItem = vi.spyOn(localStorage, 'setItem');
    const marked = vi.spyOn(store, 'markStorageWritten');

    for (const n of [1, 2, 3]) store.set({ n });
    expect(blob.pending()).toEqual({ n: 3 });
    expect(setItem).not.toHaveBeenCalled();

    vi.advanceTimersByTime(500);
    expect(setItem.mock.calls).toEqual([[KEY, JSON.stringify({ n: 3 })]]);
    expect(blob.pending()).toBeNull();
    // Without this the store's next update mistakes its own flush for another tab's.
    expect(marked).toHaveBeenCalledTimes(1);
  });

  it('flushes on tab hide, and abandon forgets the value without writing it', () => {
    const KEY = 'linear-pad:test-blob-hide';
    let store: SyncStore<Box>;
    const blob = createCoalescedBlobWriter<Box>(KEY, () => store, 500);
    store = createSyncStore<Box>(KEY, () => ({ n: 0 }), blob.persist);

    store.set({ n: 7 });
    hideTab();
    expect(localStorage.getItem(KEY)).toBe(JSON.stringify({ n: 7 }));

    store.set({ n: 8 });
    blob.abandon();
    vi.advanceTimersByTime(500);
    window.dispatchEvent(new Event('pagehide'));
    expect(localStorage.getItem(KEY)).toBe(JSON.stringify({ n: 7 }));
    expect(blob.pending()).toBeNull();
  });

  it('retains a failed blob until a write can settle the store baseline', () => {
    const key = 'linear-pad:test-blob-retry';
    let store: SyncStore<Box>;
    const blob = createCoalescedBlobWriter<Box>(key, () => store, 500);
    store = createSyncStore<Box>(key, () => ({ n: 0 }), blob.persist);
    const marked = vi.spyOn(store, 'markStorageWritten');
    const setItem = vi.spyOn(localStorage, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });

    store.set({ n: 3 });
    blob.flush();
    expect(blob.pending()).toEqual({ n: 3 });
    expect(marked).not.toHaveBeenCalled();
    setItem.mockRestore();
    blob.flush();
    expect(localStorage.getItem(key)).toBe('{"n":3}');
    expect(blob.pending()).toBeNull();
    expect(marked).toHaveBeenCalledOnce();
  });
});

describe('createCoalescedBlobWriter store contract', () => {
  it('spares the store a blob read per set while the write is queued', () => {
    const KEY = 'linear-pad:test-blob-reads';
    let store: SyncStore<Box>;
    const blob = createCoalescedBlobWriter<Box>(KEY, () => store, 500);
    store = createSyncStore<Box>(KEY, () => blob.pending() ?? { n: 0 }, blob.persist);
    const getItem = vi.spyOn(localStorage, 'getItem');

    for (const n of [1, 2, 3]) store.update(() => ({ n }));
    expect(getItem.mock.calls.filter(([key]) => key === KEY)).toHaveLength(1);

    vi.advanceTimersByTime(500);
    expect(localStorage.getItem(KEY)).toBe(JSON.stringify({ n: 3 }));
  });

  it('releases the store to adopt other tabs again when a queued write is abandoned', () => {
    const KEY = 'linear-pad:test-blob-abandon';
    let store: SyncStore<Box>;
    const blob = createCoalescedBlobWriter<Box>(KEY, () => store, 500);
    store = createSyncStore<Box>(
      KEY,
      () => blob.pending() ?? (JSON.parse(localStorage.getItem(KEY) ?? '{"n":0}') as Box),
      blob.persist,
    );

    store.set({ n: 1 });
    blob.abandon();
    localStorage.setItem(KEY, JSON.stringify({ n: 5 }));
    store.update((box) => ({ n: box.n + 1 }));
    expect(store.get()).toEqual({ n: 6 });
  });
});

describe('createKeyedWriteQueue', () => {
  it('retries failed writes and removals without repeating successful siblings', () => {
    const queue = createKeyedWriteQueue(400);
    localStorage.setItem('k:remove', 'old');
    const realSetItem = localStorage.setItem.bind(localStorage);
    const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === 'k:retry') throw new DOMException('full', 'QuotaExceededError');
      realSetItem(key, value);
    });
    const removeItem = vi.spyOn(localStorage, 'removeItem').mockImplementationOnce(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    try {
      queue.schedule('k:retry', 'unsaved');
      queue.schedule('k:remove', null);
      queue.schedule('k:keep', 'saved');
      queue.flush();
      expect(queue.pending('k:retry')).toBe('unsaved');
      expect(queue.pending('k:remove')).toBeNull();
      expect(localStorage.getItem('k:keep')).toBe('saved');
    } finally {
      setItem.mockRestore();
      removeItem.mockRestore();
    }

    const retried = vi.spyOn(localStorage, 'setItem');
    queue.flush();
    expect(retried.mock.calls).toEqual([['k:retry', 'unsaved']]);
    expect(localStorage.getItem('k:remove')).toBeNull();
    expect(queue.keys()).toEqual([]);
  });

  it('lands the last value per key once, removes on null, and serves queued values first', () => {
    const queue = createKeyedWriteQueue(400);
    localStorage.setItem('k:gone', 'stale');
    const setItem = vi.spyOn(localStorage, 'setItem');

    queue.schedule('k:a', 'a');
    queue.schedule('k:a', 'ab');
    queue.schedule('k:b', JSON.stringify({ ok: true }));
    queue.schedule('k:gone', null);
    expect(queue.pending('k:a')).toBe('ab');
    expect(queue.pending('k:gone')).toBeNull();
    expect(queue.pending('k:none')).toBeUndefined();
    expect(queue.keys().sort()).toEqual(['k:a', 'k:b', 'k:gone']);
    expect(queue.readJson('k:b', { ok: false }, isOk)).toEqual({ ok: true });
    expect(setItem).not.toHaveBeenCalled();

    vi.advanceTimersByTime(400);
    expect(setItem.mock.calls).toEqual([
      ['k:a', 'ab'],
      ['k:b', '{"ok":true}'],
    ]);
    expect(localStorage.getItem('k:gone')).toBeNull();
    expect(queue.keys()).toEqual([]);
    expect(queue.readJson('k:b', { ok: false }, isOk)).toEqual({ ok: true });
  });

  it('drops a cancelled key, flushes the rest on pagehide, and abandons without writing', () => {
    const queue = createKeyedWriteQueue(400);
    queue.schedule('k:keep', 'kept');
    queue.schedule('k:drop', 'dropped');
    queue.cancel('k:drop');
    window.dispatchEvent(new Event('pagehide'));
    expect(localStorage.getItem('k:keep')).toBe('kept');
    expect(localStorage.getItem('k:drop')).toBeNull();

    queue.schedule('k:never', 'never');
    queue.abandon();
    vi.advanceTimersByTime(400);
    hideTab();
    expect(localStorage.getItem('k:never')).toBeNull();
    expect(queue.pending('k:never')).toBeUndefined();
  });
});
