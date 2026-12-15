/**
 * @vitest-environment happy-dom
 *
 * Deletes that must stick: an emptied note, another device's delete arriving
 * through a pull or a push ack, and an un-acked delete across sign-out.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NoteRow } from '@/platform';
import type { PlatformResult } from '@/platform/api/platformClient';
import { STORAGE_KEYS } from '@/store/storageKeys';

const pushNotesMock = vi.hoisted(() => vi.fn());
const deleteNoteMock = vi.hoisted(() => vi.fn());
const pullNotesMock = vi.hoisted(() =>
  vi.fn<() => Promise<PlatformResult<NoteRow[]>>>(async () => ({
    ok: false,
    status: 0,
    error: 'offline',
  })),
);

vi.mock('@/platform', () => ({
  pullNotes: pullNotesMock,
  pushNotes: pushNotesMock,
  deleteNote: deleteNoteMock,
}));

const ok = (value?: unknown) => ({
  ok: true,
  retryable: false,
  status: 200,
  code: 'synced',
  value,
});
const DELETED_AT = '2026-11-01T12:00:00.000Z';
const tombstone = (itemId: string): NoteRow => ({
  itemId,
  kind: 'note',
  body: '',
  updatedAt: DELETED_AT,
  deletedAt: DELETED_AT,
});

describe('note tombstones', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-01T11:00:00.000Z'));
    localStorage.clear();
    pushNotesMock.mockReset();
    pushNotesMock.mockImplementation(async (rows: NoteRow[]) => ok(rows));
    deleteNoteMock.mockReset();
    deleteNoteMock.mockResolvedValue(ok());
    pullNotesMock.mockReset();
    pullNotesMock.mockResolvedValue({ ok: false, status: 0, error: 'offline' });
  });

  afterEach(async () => {
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    setSyncActive(false);
    vi.useRealTimers();
    vi.resetModules();
  });

  // FE-PERSIST-001: the push skips an empty body and the ack released the
  // marker, so the next pull put the old note back on every device.
  it('setItemNote with a blank body deletes the note on the server', async () => {
    const notes = await import('./notes');
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    setSyncActive(true);
    notes.setItemNote('two-sum', 'first idea');
    await vi.advanceTimersByTimeAsync(2500);

    notes.setItemNote('two-sum', '   ');

    expect(deleteNoteMock).toHaveBeenCalledWith('two-sum', 'note', expect.any(String));
    expect(notes.notesSnapshot().notes['two-sum']).toBeUndefined();
    expect(localStorage.getItem(STORAGE_KEYS.NOTES('two-sum'))).toBeNull();
  });

  it('a blank keystroke on a note that does not exist is not a delete', async () => {
    const notes = await import('./notes');
    notes.setItemNote('two-sum', '');
    expect(deleteNoteMock).not.toHaveBeenCalled();
  });

  // BE-LEARN-001 client half: this device still holds a note deleted elsewhere
  // and has unpushed work, so the load merges. The union kept the deleted note.
  it('a merge drops local copies a pulled delete covers, and keeps later edits', async () => {
    const notes = await import('./notes');
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    notes.setItemNote('deleted-elsewhere', 'old copy');
    vi.setSystemTime(new Date('2026-11-01T13:00:00.000Z'));
    notes.setItemNote('rewritten', 'written after the delete');
    pullNotesMock.mockResolvedValue({
      ok: true,
      status: 200,
      data: [tombstone('deleted-elsewhere'), tombstone('rewritten')],
    });
    setSyncActive(true);

    await expect(notes.notesSyncForTests.hydrate()).resolves.toBe(true);

    const after = notes.notesSnapshot().notes;
    expect(after['deleted-elsewhere']).toBeUndefined();
    expect(after['rewritten']?.body).toBe('written after the delete');
    const sent = pushNotesMock.mock.calls.flatMap(([rows]) => rows as NoteRow[]);
    expect(sent.map((row) => row.itemId)).toEqual(['rewritten']);
  });

  it('a push ack naming a delete drops the local copy', async () => {
    const notes = await import('./notes');
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    pushNotesMock.mockImplementation(async (rows: NoteRow[]) =>
      ok([
        ...rows.filter((row) => row.itemId !== 'deleted-elsewhere'),
        tombstone('deleted-elsewhere'),
      ]),
    );
    setSyncActive(true);
    notes.setItemNote('deleted-elsewhere', 'stale copy');
    notes.setItemNote('two-sum', 'kept');

    await vi.advanceTimersByTimeAsync(2500);

    expect(notes.notesSnapshot().notes['deleted-elsewhere']).toBeUndefined();
    expect(notes.notesSnapshot().notes['two-sum']?.body).toBe('kept');
    expect(localStorage.getItem(STORAGE_KEYS.NOTES('deleted-elsewhere'))).toBeNull();
  });

  // FE-PERSIST-011: sign-out wiped the account's un-acked delete, so the next
  // sign-in's pull brought the note straight back.
  it('an un-acked delete survives sign-out for the same account', async () => {
    const notes = await import('./notes');
    const { setLearningEventQueueScope } = await import('@/store/persistence/learningEventQueue');
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    setLearningEventQueueScope('learner-a');
    notes.setItemNote('two-sum', 'body');
    notes.clearItemNote('two-sum'); // offline: the DELETE is only queued

    notes.notesSyncForTests.reset();

    pullNotesMock.mockResolvedValue({
      ok: true,
      status: 200,
      data: [{ itemId: 'two-sum', kind: 'note', body: 'body', updatedAt: DELETED_AT }],
    });
    setSyncActive(true);
    await expect(notes.notesSyncForTests.hydrateReplace()).resolves.toBe(true);

    expect(notes.notesSnapshot().notes['two-sum']).toBeUndefined();
    expect(deleteNoteMock).toHaveBeenCalledWith('two-sum', 'note', expect.any(String));
    setLearningEventQueueScope(null);
  });
});
