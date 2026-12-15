/**
 * @vitest-environment happy-dom
 *
 * Archive is a server-owned flag on a note: the per-note archive route is the
 * only writer, and the whole-collection PUT never carries it. Every path that
 * rebuilds an entry here (an edit, a push ack, a pull merge) used to rebuild it
 * as `{ body, updatedAt }`, which would silently drop the flag and put an
 * archived note back in the library.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NoteRow } from '@/platform';
import type { PlatformResult } from '@/platform/api/platformClient';

const pushNotesMock = vi.hoisted(() => vi.fn());
const pullNotesMock = vi.hoisted(() =>
  vi.fn<() => Promise<PlatformResult<NoteRow[]>>>(async () => ({
    ok: false,
    status: 0,
    error: 'offline',
  })),
);
const archiveMock = vi.hoisted(() =>
  vi.fn(async (itemId: string, kind: string, archived: boolean) => ({
    ok: true as const,
    status: 200,
    data: { itemId, kind, archivedAt: archived ? '2026-11-02T08:00:00.000Z' : null },
  })),
);

vi.mock('@/platform', () => ({
  pullNotes: pullNotesMock,
  pushNotes: pushNotesMock,
  deleteNote: vi.fn(async () => ({ ok: true })),
  setNoteArchived: archiveMock,
}));

const ARCHIVED_AT = Date.parse('2026-11-02T08:00:00.000Z');

const ack = (rows: NoteRow[]) => ({
  ok: true,
  retryable: false,
  status: 200,
  code: 'synced',
  // The server upsert never reads archived_at back.
  value: rows.map(({ archivedAt: _omitted, ...row }) => row),
});

async function setup() {
  const notes = await import('./notes');
  const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
  setSyncActive(true);
  return { notes, setSyncActive };
}

describe('note archive', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    pushNotesMock.mockReset();
    pushNotesMock.mockImplementation(async (rows: NoteRow[]) => ack(rows));
    pullNotesMock.mockReset();
    archiveMock.mockClear();
  });

  afterEach(async () => {
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    setSyncActive(false);
    vi.useRealTimers();
    vi.resetModules();
  });

  it('archives through the per-note route without restamping or re-pushing the note', async () => {
    const { notes } = await setup();
    notes.setItemNote('two-sum', 'hash map');
    await vi.advanceTimersByTimeAsync(2500);
    const stamp = notes.notesSnapshot().notes['two-sum']!.updatedAt;
    pushNotesMock.mockClear();

    await expect(notes.setItemNoteArchived('two-sum', true)).resolves.toBe(true);
    expect(archiveMock).toHaveBeenCalledWith('two-sum', 'note', true);
    expect(notes.notesSnapshot().notes['two-sum']).toEqual({
      body: 'hash map',
      updatedAt: stamp,
      archivedAt: ARCHIVED_AT,
    });
    await vi.advanceTimersByTimeAsync(2500);
    expect(pushNotesMock).not.toHaveBeenCalled();

    await expect(notes.setItemNoteArchived('two-sum', false)).resolves.toBe(true);
    expect(archiveMock).toHaveBeenLastCalledWith('two-sum', 'note', false);
    expect(notes.notesSnapshot().notes['two-sum']).toEqual({ body: 'hash map', updatedAt: stamp });
  });

  it('drops an archived note from the written-note count and counts it again on restore', async () => {
    const { notes } = await setup();
    const { renderHook } = await import('@testing-library/react');
    notes.setItemNote('two-sum', 'hash map');
    notes.setItemNote('valid-anagram', 'counts');
    await vi.advanceTimersByTimeAsync(2500);
    const { result } = renderHook(() => notes.useWrittenNoteCount());
    expect(result.current).toBe(2);

    await notes.setItemNoteArchived('two-sum', true);
    await vi.advanceTimersByTimeAsync(0);
    expect(result.current).toBe(1);

    await notes.setItemNoteArchived('two-sum', false);
    await vi.advanceTimersByTimeAsync(0);
    expect(result.current).toBe(2);
  });

  it('keeps the flag through an edit and its push ack, and never sends it on PUT', async () => {
    const { notes } = await setup();
    notes.setItemNote('two-sum', 'v1');
    await vi.advanceTimersByTimeAsync(2500);
    await notes.setItemNoteArchived('two-sum', true);

    vi.setSystemTime(Date.now() + 60_000);
    notes.setItemNote('two-sum', 'v2');
    expect(notes.notesSnapshot().notes['two-sum']?.archivedAt).toBe(ARCHIVED_AT);
    await vi.advanceTimersByTimeAsync(2500);

    const pushed = pushNotesMock.mock.calls.at(-1)![0] as NoteRow[];
    expect(pushed.map((row) => row.body)).toEqual(['v2']);
    expect(pushed.every((row) => !('archivedAt' in row))).toBe(true);
    expect(notes.notesSnapshot().notes['two-sum']).toMatchObject({
      body: 'v2',
      archivedAt: ARCHIVED_AT,
    });
  });

  it('takes the archive state from a pull, whichever body wins', async () => {
    const { notes } = await setup();
    const at = new Date(Date.now() - 60_000).toISOString();
    pullNotesMock.mockResolvedValue({
      ok: true,
      status: 200,
      data: [
        { itemId: 'two-sum', kind: 'note', body: 'server', updatedAt: at, archivedAt: at },
        { itemId: 'three-sum', kind: 'note', body: 'working', updatedAt: at },
      ],
    });
    expect(await notes.notesSyncForTests.hydrateReplace()).toBe(true);
    expect(notes.notesSnapshot().notes['two-sum']?.archivedAt).toBe(Date.parse(at));
    expect(notes.notesSnapshot().notes['three-sum']?.archivedAt).toBeUndefined();

    // A local edit newer than the server keeps its body, but the server still
    // owns the flag: restored elsewhere means restored here.
    notes.setItemNote('two-sum', 'local edit');
    pushNotesMock.mockResolvedValue({ ok: false, retryable: true, status: 503, code: 'x' });
    await vi.advanceTimersByTimeAsync(2500);
    pullNotesMock.mockResolvedValue({
      ok: true,
      status: 200,
      data: [{ itemId: 'two-sum', kind: 'note', body: 'server', updatedAt: at }],
    });
    expect(await notes.notesSyncForTests.hydrateReplace()).toBe(true);
    expect(notes.notesSnapshot().notes['two-sum']).toMatchObject({ body: 'local edit' });
    expect(notes.notesSnapshot().notes['two-sum']?.archivedAt).toBeUndefined();
  });

  it('refuses the scratch pad note and a note that does not exist', async () => {
    const { notes } = await setup();
    notes.setItemNote(notes.SCRATCH_PAD_ITEM_ID, 'todo');
    await expect(notes.setItemNoteArchived(notes.SCRATCH_PAD_ITEM_ID, true)).resolves.toBe(false);
    await expect(notes.setItemNoteArchived('missing', true)).resolves.toBe(false);
    expect(archiveMock).not.toHaveBeenCalled();
    expect(notes.notesSnapshot().notes[notes.SCRATCH_PAD_ITEM_ID]?.archivedAt).toBeUndefined();
  });

  it('leaves the note as it was when the server refuses', async () => {
    const { notes } = await setup();
    notes.setItemNote('two-sum', 'hash map');
    await vi.advanceTimersByTimeAsync(2500);
    archiveMock.mockResolvedValueOnce({ ok: false, status: 503, error: 'down' } as never);
    await expect(notes.setItemNoteArchived('two-sum', true)).resolves.toBe(false);
    expect(notes.notesSnapshot().notes['two-sum']?.archivedAt).toBeUndefined();
  });

  it('lands a not-yet-pushed note before archiving it', async () => {
    const { notes } = await setup();
    notes.setItemNote('two-sum', 'just typed');
    archiveMock.mockResolvedValueOnce({ ok: false, status: 404, error: 'not found' } as never);
    await expect(notes.setItemNoteArchived('two-sum', true)).resolves.toBe(true);
    expect(pushNotesMock).toHaveBeenCalledTimes(1);
    expect(archiveMock).toHaveBeenCalledTimes(2);
    expect(notes.notesSnapshot().notes['two-sum']?.archivedAt).toBe(ARCHIVED_AT);
  });
});
