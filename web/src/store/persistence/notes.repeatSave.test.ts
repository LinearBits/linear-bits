/**
 * @vitest-environment happy-dom
 *
 * Saving a note whose body did not change (the notes library's Save with no
 * edit, an editor re-committing its buffer) must not mint a new stamp: that
 * re-pushed the same text and, under server last-write-wins, overwrote a newer
 * edit or undid a delete made on another device in the meantime.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NoteRow } from '@/platform';

const pushNotesMock = vi.hoisted(() => vi.fn());

vi.mock('@/platform', () => ({
  pullNotes: vi.fn(async () => ({ ok: false })),
  pushNotes: pushNotesMock,
  deleteNote: vi.fn(async () => ({ ok: true })),
}));

describe('notes repeated save', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    pushNotesMock.mockReset();
    pushNotesMock.mockImplementation(async (rows: NoteRow[]) => ({
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value: rows,
    }));
  });

  afterEach(async () => {
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    setSyncActive(false);
    vi.useRealTimers();
    vi.resetModules();
  });

  it('keeps the stamp and pushes nothing when the same body is saved again', async () => {
    const notes = await import('./notes');
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    setSyncActive(true);

    notes.setItemNote('two-sum', 'remember the mid overflow');
    await vi.advanceTimersByTimeAsync(2500);
    expect(pushNotesMock).toHaveBeenCalledTimes(1);
    const first = notes.notesSnapshot();
    const stamp = first.notes['two-sum']?.updatedAt;

    vi.setSystemTime(Date.now() + 60_000);
    notes.setItemNote('two-sum', 'remember the mid overflow');
    await vi.advanceTimersByTimeAsync(2500);

    expect(pushNotesMock).toHaveBeenCalledTimes(1);
    expect(notes.notesSnapshot()).toBe(first);
    expect(notes.notesSnapshot().notes['two-sum']?.updatedAt).toBe(stamp);
    expect(notes.getItemNote('two-sum')).toBe('remember the mid overflow');
  });

  it('still saves and pushes a changed body', async () => {
    const notes = await import('./notes');
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    setSyncActive(true);

    notes.setItemNote('two-sum', 'v1');
    await vi.advanceTimersByTimeAsync(2500);
    notes.setItemNote('two-sum', 'v2');
    await vi.advanceTimersByTimeAsync(2500);

    expect(pushNotesMock).toHaveBeenCalledTimes(2);
    expect(notes.getItemNote('two-sum')).toBe('v2');
  });

  it('pushes only the note that changed, not every note the learner owns', async () => {
    const notes = await import('./notes');
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    setSyncActive(true);

    notes.setItemNote('two-sum', 'hash map');
    notes.setItemNote('three-sum', 'sort first');
    await vi.advanceTimersByTimeAsync(2500);
    expect(pushNotesMock).toHaveBeenCalledTimes(1);
    expect(pushNotesMock.mock.calls[0]![0]).toHaveLength(2);

    notes.setItemNote('three-sum', 'sort first, then two pointers');
    await vi.advanceTimersByTimeAsync(2500);

    expect(pushNotesMock).toHaveBeenCalledTimes(2);
    expect(pushNotesMock.mock.calls[1]![0]).toEqual([
      expect.objectContaining({ itemId: 'three-sum', body: 'sort first, then two pointers' }),
    ]);
  });
});
