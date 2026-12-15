/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';

vi.mock('@/platform', () => ({
  pullNotes: vi.fn(async () => ({ ok: false })),
  pushNotes: vi.fn(async () => ({ ok: true, retryable: false, status: 200, code: 'synced' })),
}));

const KEY = STORAGE_KEYS.LEARNER_NOTES;

describe('notes consolidated blob write', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.resetModules();
  });

  it('coalesces the blob write but serves the value immediately', async () => {
    const notes = await import('./notes');
    notes.setItemNote('two-sum', 'first line');

    // Neither the per-item key nor the whole-corpus blob is written per keystroke…
    expect(localStorage.getItem(STORAGE_KEYS.NOTES('two-sum'))).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
    // …but readers must not see a stale value in the meantime.
    expect(notes.notesSnapshot().notes['two-sum']?.body).toBe('first line');
    expect(notes.getItemNote('two-sum')).toBe('first line');

    vi.advanceTimersByTime(600);

    expect(localStorage.getItem(STORAGE_KEYS.NOTES('two-sum'))).toBe('first line');
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as {
      notes?: Record<string, { body: string }>;
    };
    expect(stored.notes?.['two-sum']?.body).toBe('first line');
  });

  it('lands a coalesced keystroke on demand, before a Free sign-out sets the copy aside', async () => {
    const notes = await import('./notes');
    notes.setItemNote('two-sum', 'typed just before sign-out');

    notes.notesSyncForTests.flushPersist?.();

    expect(localStorage.getItem(STORAGE_KEYS.NOTES('two-sum'))).toBe('typed just before sign-out');
    expect(localStorage.getItem(KEY)).toContain('typed just before sign-out');
  });

  it('coalesces the per-item key to one write carrying the last keystroke', async () => {
    const notes = await import('./notes');
    const key = STORAGE_KEYS.NOTES('two-sum');
    const setItem = vi.spyOn(localStorage, 'setItem');

    for (const body of ['a', 'ab', 'abc']) notes.setItemNote('two-sum', body);
    expect(setItem.mock.calls.filter(([k]) => k === key)).toHaveLength(0);

    vi.advanceTimersByTime(400);
    expect(setItem.mock.calls.filter(([k]) => k === key)).toEqual([[key, 'abc']]);
  });

  it('removes the per-item key at once on clear and drops a queued keystroke', async () => {
    const notes = await import('./notes');
    const key = STORAGE_KEYS.NOTES('two-sum');
    notes.setItemNote('two-sum', 'gone soon');
    vi.advanceTimersByTime(400);
    expect(localStorage.getItem(key)).toBe('gone soon');

    notes.clearItemNote('two-sum');
    expect(localStorage.getItem(key)).toBeNull();
    expect(notes.getItemNote('two-sum')).toBe('');

    notes.setItemNote('two-sum', 'typed then cleared'); // queued
    notes.clearItemNote('two-sum');
    vi.advanceTimersByTime(400);
    expect(localStorage.getItem(key)).toBeNull();
  });

  it('does not re-import a cleared only note when the emptied blob lands first', async () => {
    const notes = await import('./notes');
    const id = notes.SCRATCH_PAD_ITEM_ID;
    notes.setItemNote(id, 'x'); // item key lands @400, blob @500
    vi.advanceTimersByTime(450);
    expect(localStorage.getItem(STORAGE_KEYS.NOTES(id))).toBe('x');

    notes.clearItemNote(id); // Backspace to empty, between the two flushes
    vi.advanceTimersByTime(60);
    expect(JSON.parse(localStorage.getItem(KEY) ?? 'null')).toEqual({ notes: {}, edgeCases: {} });

    // Any tab reacting to the empty blob reloads; a stale per-item key must not
    // come back as a note.
    window.dispatchEvent(
      new StorageEvent('storage', { key: KEY, newValue: localStorage.getItem(KEY) }),
    );
    vi.advanceTimersByTime(1000);

    expect(notes.notesSnapshot().notes[id]).toBeUndefined();
    expect(notes.getItemNote(id)).toBe('');
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as {
      notes?: Record<string, unknown>;
    };
    expect(stored.notes?.[id]).toBeUndefined();
    expect(localStorage.getItem(STORAGE_KEYS.NOTES(id))).toBeNull();
  });

  it('flushes queued per-item writes when the tab is hidden or the page goes away', async () => {
    const notes = await import('./notes');
    notes.setItemNote('two-sum', 'hidden');
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    try {
      document.dispatchEvent(new Event('visibilitychange'));
    } finally {
      Reflect.deleteProperty(document, 'visibilityState');
    }
    expect(localStorage.getItem(STORAGE_KEYS.NOTES('two-sum'))).toBe('hidden');

    notes.setItemNote('two-sum', 'unloading');
    window.dispatchEvent(new Event('pagehide'));
    expect(localStorage.getItem(STORAGE_KEYS.NOTES('two-sum'))).toBe('unloading');
  });

  it('cancels a queued per-item write that a pull supersedes', async () => {
    const platform = await import('@/platform');
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    const notes = await import('./notes');
    const key = STORAGE_KEYS.NOTES('two-sum');
    notes.setItemNote('two-sum', 'stale local'); // coalesced — still in the queue
    vi.mocked(platform.pullNotes).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: [
        { itemId: 'two-sum', kind: 'note', body: 'remote', updatedAt: '2026-07-09T12:00:00Z' },
      ],
    } as Awaited<ReturnType<typeof platform.pullNotes>>);
    setSyncActive(true);
    try {
      await expect(notes.notesSyncForTests.hydrateReplace()).resolves.toBe(true);
    } finally {
      setSyncActive(false);
    }
    expect(localStorage.getItem(key)).toBe('remote');
    // The 400ms flush must not overwrite the fresher server note.
    vi.advanceTimersByTime(400);
    expect(localStorage.getItem(key)).toBe('remote');
    expect(notes.getItemNote('two-sum')).toBe('remote');
  });

  it('never lets an intermediate keystroke reach the blob', async () => {
    const notes = await import('./notes');
    const seen: (string | null)[] = [];

    for (const body of ['a', 'ab', 'abc', 'abcd', 'abcde']) {
      notes.setItemNote('two-sum', body);
      seen.push(localStorage.getItem(KEY));
    }
    // Not one of the five keystrokes serialized the corpus.
    expect(seen).toEqual([null, null, null, null, null]);

    vi.advanceTimersByTime(600);
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as {
      notes?: Record<string, { body: string }>;
    };
    // One write, carrying the last value rather than a stale one.
    expect(stored.notes?.['two-sum']?.body).toBe('abcde');
  });

  it('does not read the blob back on every keystroke while its write is queued', async () => {
    const notes = await import('./notes');
    notes.setItemNote('other', 'kept');
    vi.advanceTimersByTime(600);
    const getItem = vi.spyOn(localStorage, 'getItem');

    for (const body of ['a', 'ab', 'abc', 'abcd', 'abcde']) notes.setItemNote('two-sum', body);
    // Only the first keystroke checks for another tab's write; each used to read
    // the whole serialized corpus twice.
    expect(getItem.mock.calls.filter(([key]) => key === KEY)).toHaveLength(1);
    expect(notes.notesSnapshot().notes['two-sum']?.body).toBe('abcde');
  });

  it('does not re-read its own flushed blob on the next keystroke', async () => {
    const notes = await import('./notes');
    notes.setItemNote('other', 'kept');
    vi.advanceTimersByTime(600);
    notes.setItemNote('two-sum', 'a');
    const other = notes.notesSnapshot().notes['other'];

    vi.advanceTimersByTime(600);
    notes.setItemNote('two-sum', 'ab');

    // A re-parse of the blob would swap in a fresh object for every note.
    expect(notes.notesSnapshot().notes['other']).toBe(other);
    expect(notes.notesSnapshot().notes['two-sum']?.body).toBe('ab');
  });

  it('still adopts another tab write that lands after a flush', async () => {
    const notes = await import('./notes');
    notes.setItemNote('two-sum', 'mine');
    vi.advanceTimersByTime(600);

    localStorage.setItem(
      KEY,
      JSON.stringify({
        notes: { 'two-sum': { body: 'mine', updatedAt: 1 }, remote: { body: 'r', updatedAt: 2 } },
        edgeCases: {},
      }),
    );
    notes.setItemNote('two-sum', 'mine!');

    expect(notes.notesSnapshot().notes['remote']?.body).toBe('r');
    expect(notes.notesSnapshot().notes['two-sum']?.body).toBe('mine!');
  });

  it('flushes the pending blob when the page is hidden', async () => {
    const notes = await import('./notes');
    notes.setItemNote('two-sum', 'unsaved');
    expect(localStorage.getItem(KEY)).toBeNull();

    window.dispatchEvent(new Event('pagehide'));

    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as {
      notes?: Record<string, { body: string }>;
    };
    expect(stored.notes?.['two-sum']?.body).toBe('unsaved');
  });

  it('announces null to subscribers on sign-out reset even when the note edit is still coalesced (<400ms)', async () => {
    const notes = await import('./notes');
    const listener = vi.fn();
    const unsub = notes.subscribeItemNote('two-sum', listener);
    try {
      notes.setItemNote('two-sum', 'private interview note');
      vi.advanceTimersByTime(100); // still < 400ms per-item write timer
      expect(localStorage.getItem(STORAGE_KEYS.NOTES('two-sum'))).toBeNull();

      listener.mockClear();
      notes.notesSyncForTests.reset();

      expect(listener).toHaveBeenCalledWith(null);
      expect(notes.getItemNote('two-sum')).toBe('');
    } finally {
      unsub();
    }
  });
});
