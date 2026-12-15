/**
 * @vitest-environment happy-dom
 *
 * A push ack used to rewrite and re-announce every per-item note key and hand
 * the store a fresh object graph, so each typing pause re-rendered every note
 * reader. The ack must now touch only what it changed — and still apply every
 * change the server made.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NoteRow } from '@/platform';
import { STORAGE_KEYS } from '@/store/storageKeys';

const pushNotesMock = vi.hoisted(() => vi.fn());

vi.mock('@/platform', () => ({
  pullNotes: vi.fn(async () => ({ ok: false })),
  pushNotes: pushNotesMock,
  deleteNote: vi.fn(async () => ({ ok: true })),
}));

const ack = (rows: NoteRow[]) => ({
  ok: true,
  retryable: false,
  status: 200,
  code: 'synced',
  value: rows,
});

function announcedKeys(): { keys: (string | null)[]; stop: () => void } {
  const keys: (string | null)[] = [];
  const onStorage = (event: StorageEvent) => keys.push(event.key);
  window.addEventListener('storage', onStorage);
  return { keys, stop: () => window.removeEventListener('storage', onStorage) };
}

describe('notes push ack', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    pushNotesMock.mockReset();
    pushNotesMock.mockImplementation(async (rows: NoteRow[]) => ack(rows));
  });

  afterEach(async () => {
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    setSyncActive(false);
    vi.useRealTimers();
    vi.resetModules();
  });

  it('keeps the store identity and announces nothing when the ack echoes the push', async () => {
    const notes = await import('./notes');
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    setSyncActive(true);
    notes.setItemNote('a', 'alpha');
    notes.setItemNote('b', 'beta');
    const before = notes.notesSnapshot();
    const seen = announcedKeys();

    await vi.advanceTimersByTimeAsync(2500);
    seen.stop();

    expect(pushNotesMock).toHaveBeenCalledTimes(1);
    expect(notes.notesSnapshot()).toBe(before);
    expect(seen.keys.filter((key) => key !== STORAGE_KEYS.LEARNER_NOTES)).toEqual([]);
  });

  it('applies a server-newer body and leaves the other entries untouched', async () => {
    const notes = await import('./notes');
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    pushNotesMock.mockImplementation(async (rows: NoteRow[]) =>
      ack(
        rows.map((row) =>
          row.itemId === 'b'
            ? { ...row, body: 'beta from another device', updatedAt: '2099-01-01T00:00:00.000Z' }
            : row,
        ),
      ),
    );
    setSyncActive(true);
    notes.setItemNote('a', 'alpha');
    notes.setItemNote('b', 'beta');
    const entryA = notes.notesSnapshot().notes['a'];
    const changed: (string | null)[] = [];
    const stop = notes.subscribeItemNote('b', (body) => changed.push(body));
    const seen = announcedKeys();

    await vi.advanceTimersByTimeAsync(2500);
    stop();
    seen.stop();

    expect(notes.notesSnapshot().notes['a']).toBe(entryA);
    expect(notes.notesSnapshot().notes['b']?.body).toBe('beta from another device');
    expect(notes.getItemNote('b')).toBe('beta from another device');
    expect(localStorage.getItem(STORAGE_KEYS.NOTES('b'))).toBe('beta from another device');
    expect(changed).toEqual(['beta from another device']);
    expect(seen.keys).not.toContain(STORAGE_KEYS.NOTES('a'));
  });

  it('keeps a note the ack withheld, and does not touch a key the store never knew', async () => {
    const notes = await import('./notes');
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    pushNotesMock.mockImplementation(async (rows: NoteRow[]) =>
      ack(rows.filter((row) => row.itemId !== 'locked')),
    );
    setSyncActive(true);
    notes.setItemNote('open', 'saved');
    notes.setItemNote('locked', 'rejected');
    await vi.advanceTimersByTimeAsync(500); // let the per-item writes land
    // Another tab's per-item write that is ahead of its blob write.
    localStorage.setItem(STORAGE_KEYS.NOTES('other-tab'), 'fresh');

    await vi.advanceTimersByTimeAsync(2500);

    expect(notes.notesSnapshot().notes['locked']?.body).toBe('rejected');
    expect(localStorage.getItem(STORAGE_KEYS.NOTES('locked'))).toBe('rejected');
    expect(localStorage.getItem(STORAGE_KEYS.NOTES('open'))).toBe('saved');
    expect(localStorage.getItem(STORAGE_KEYS.NOTES('other-tab'))).toBe('fresh');
  });
});
