/**
 * @vitest-environment happy-dom
 *
 * Notes are handwritten prose, and nothing in the editors caps their length. The
 * server 400s the whole PUT for one body over 50 KB and the transport 413s any
 * body over 2 MiB — both non-retryable — so before these guards a single long
 * note, or simply enough of them, stopped every note on the device from ever
 * reaching the account again.
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NoteRow } from '@/platform';
import type { PlatformResult } from '@/platform/api/platformClient';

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

/** Comfortably under the server's 50 KB body cap. */
const BIG_BODY = 'x'.repeat(48_000);

describe('notes push budget', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    pushNotesMock.mockReset();
    deleteNoteMock.mockReset();
    deleteNoteMock.mockResolvedValue({ ok: true, retryable: false, status: 200, code: 'synced' });
    pullNotesMock.mockReset();
    pullNotesMock.mockResolvedValue({ ok: false, status: 0, error: 'offline' });
    pushNotesMock.mockImplementation(async (rows) => ({
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value: rows,
    }));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.resetModules();
  });

  it('skips a note the server would reject instead of failing the whole batch', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { notesToRows } = await import('./notes');
    const data = {
      notes: {
        huge: { body: 'x'.repeat(60_000), updatedAt: 10 },
        'two-sum': { body: 'keep me', updatedAt: 20 },
      },
      edgeCases: {},
    };

    expect(notesToRows(data).map((row) => row.itemId)).toEqual(['two-sum']);
    notesToRows(data); // a second conversion must not warn again
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![0]).toContain('50 KB');
    warn.mockRestore();
  });

  it('orders rows newest-first so the row cap drops the stalest notes', async () => {
    const { notesToRows } = await import('./notes');
    const rows = notesToRows({
      notes: {
        oldest: { body: 'a', updatedAt: 10 },
        newest: { body: 'c', updatedAt: 30 },
        middle: { body: 'b', updatedAt: 20 },
      },
      edgeCases: {},
    });
    expect(rows.map((row) => row.itemId)).toEqual(['newest', 'middle', 'oldest']);
  });

  it('splits a corpus no single body could carry into several PUTs', async () => {
    const notes = await import('./notes');
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    setSyncActive(true);
    for (let i = 0; i < 40; i += 1) notes.setItemNote(`item-${i}`, BIG_BODY);

    await vi.advanceTimersByTimeAsync(2500);

    expect(pushNotesMock.mock.calls.length).toBeGreaterThan(1);
    for (const [chunk] of pushNotesMock.mock.calls) {
      expect(JSON.stringify({ notes: chunk }).length).toBeLessThan(2 << 20);
    }
    const pushed = pushNotesMock.mock.calls.flatMap(([chunk]) => chunk as { itemId: string }[]);
    expect(new Set(pushed.map((row) => row.itemId)).size).toBe(40);
    expect(Object.keys(notes.notesSnapshot().notes)).toHaveLength(40);
    setSyncActive(false);
  });

  it('keeps a note the server withholds from the acknowledgement', async () => {
    const notes = await import('./notes');
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    pushNotesMock.mockImplementation(async (rows) => ({
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value: rows.filter((row: { itemId: string }) => row.itemId !== 'locked-item'),
    }));
    setSyncActive(true);
    notes.setItemNote('open-item', 'saved');
    notes.setItemNote('locked-item', 'rejected');

    await vi.advanceTimersByTimeAsync(2500);

    expect(notes.notesSnapshot().notes['open-item']?.body).toBe('saved');
    // The ack is not a snapshot. Dropping a withheld row used to delete the
    // local note even when the request had carried it.
    expect(notes.notesSnapshot().notes['locked-item']?.body).toBe('rejected');
    setSyncActive(false);
  });

  it('keeps an oversized note on this device without pinning the unpushed marker', async () => {
    // Learn infra flaw audit item 31: a replace-hydrate dropped the oversized
    // note, which never reached the server. Keeping the store-wide unpushed
    // marker armed for it (FE-PERSIST-012) pinned it forever: every load merged
    // instead of replacing, so a note deleted on another device was unioned
    // back. The oversized note is device-only instead, and the pull keeps it.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const notes = await import('./notes');
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    const { STORAGE_KEYS } = await import('@/store/storageKeys');
    setSyncActive(true);
    notes.setItemNote('huge', 'x'.repeat(60_000));
    notes.setItemNote('two-sum', 'keep me');
    notes.setItemNote('deleted-elsewhere', 'gone on the server');

    await vi.advanceTimersByTimeAsync(2500);

    // The notes that fit were still sent — the huge one is what's missing.
    expect(pushNotesMock).toHaveBeenCalledTimes(1);
    const [sentChunk] = pushNotesMock.mock.calls[0]!;
    expect((sentChunk as { itemId: string }[]).map((r) => r.itemId).sort()).toEqual([
      'deleted-elsewhere',
      'two-sum',
    ]);
    expect(localStorage.getItem(`${STORAGE_KEYS.LEARNER_NOTES}:unpushed`)).toBeNull();

    // Another device deleted one note; the server copy no longer has it.
    pullNotesMock.mockResolvedValue({
      ok: true,
      status: 200,
      data: [
        { itemId: 'two-sum', kind: 'note', body: 'keep me', updatedAt: new Date().toISOString() },
      ],
    });
    await expect(notes.notesSyncForTests.hydrateReplace()).resolves.toBe(true);

    const after = notes.notesSnapshot().notes;
    expect(after['huge']?.body).toHaveLength(60_000);
    expect(after['two-sum']?.body).toBe('keep me');
    expect(after['deleted-elsewhere']).toBeUndefined();
    setSyncActive(false);
  });

  it('reports a rejected batch rather than acknowledging a partial push', async () => {
    const notes = await import('./notes');
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    pushNotesMock
      .mockImplementationOnce(async (rows) => ({
        ok: true,
        retryable: false,
        status: 200,
        code: 'synced',
        value: rows,
      }))
      .mockResolvedValue({ ok: false, retryable: true, status: 503, code: 'server_error' });
    setSyncActive(true);
    for (let i = 0; i < 40; i += 1) notes.setItemNote(`item-${i}`, BIG_BODY);

    await vi.advanceTimersByTimeAsync(2500);

    // Two calls, then it stops: the engine keeps the store dirty and retries.
    expect(pushNotesMock).toHaveBeenCalledTimes(2);
    setSyncActive(false);
  });

  describe('which note stays on this device', () => {
    async function load() {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const notes = await import('./notes');
      const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
      setSyncActive(true);
      return { notes, setSyncActive };
    }

    const settle = () =>
      act(async () => {
        await vi.advanceTimersByTimeAsync(2500);
      });

    it('marks the oversized note and none of its neighbours', async () => {
      const { notes, setSyncActive } = await load();
      const huge = renderHook(() => notes.useNoteStaysOnDevice('huge'));
      const small = renderHook(() => notes.useNoteStaysOnDevice('two-sum'));

      notes.setItemNote('huge', 'x'.repeat(60_000));
      notes.setItemNote('two-sum', 'keep me');
      await settle();

      expect(huge.result.current).toBe(true);
      expect(small.result.current).toBe(false);
      setSyncActive(false);
    });

    it('unmarks a note once it fits under the cap again', async () => {
      const { notes, setSyncActive } = await load();
      const huge = renderHook(() => notes.useNoteStaysOnDevice('huge'));
      notes.setItemNote('huge', 'x'.repeat(60_000));
      await settle();
      expect(huge.result.current).toBe(true);

      notes.setItemNote('huge', 'trimmed down');
      await settle();

      expect(huge.result.current).toBe(false);
      setSyncActive(false);
    });

    it('forgets the marks when the account signs out', async () => {
      const { notes, setSyncActive } = await load();
      const huge = renderHook(() => notes.useNoteStaysOnDevice('huge'));
      notes.setItemNote('huge', 'x'.repeat(60_000));
      await settle();
      expect(huge.result.current).toBe(true);

      act(() => notes.notesSyncForTests.reset());

      expect(huge.result.current).toBe(false);
      setSyncActive(false);
    });

    it('does not mark a note because its edge-case checklist is oversized', async () => {
      const { notes, setSyncActive } = await load();
      const note = renderHook(() => notes.useNoteStaysOnDevice('two-sum'));
      notes.setItemNote('two-sum', 'keep me');
      notes.setItemEdgeCasesBody('two-sum', JSON.stringify({ big: 'x'.repeat(60_000) }));

      await settle();

      expect(note.result.current).toBe(false);
      setSyncActive(false);
    });

    it('does not call a note over the 50 KB cap when only the row cap left it behind', async () => {
      const { notes, setSyncActive } = await load();
      const oldest = renderHook(() => notes.useNoteStaysOnDevice('note-0'));
      for (let i = 0; i < 2001; i += 1) {
        vi.setSystemTime(1_000_000 + i);
        notes.setItemNote(`note-${i}`, 'short');
      }

      await settle();

      const sent = pushNotesMock.mock.calls.flatMap(([chunk]) => chunk as { itemId: string }[]);
      expect(sent.map((row) => row.itemId)).not.toContain('note-0');
      expect(oldest.result.current).toBe(false);
      setSyncActive(false);
    });
  });

  it('deletes a cleared edge-case checklist so a reload cannot restore the checks', async () => {
    const notes = await import('./notes');
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    const { STORAGE_KEYS } = await import('@/store/storageKeys');
    setSyncActive(true);
    notes.setItemEdgeCasesBody('two-sum', JSON.stringify({ 'Empty input (length 0)': true }));
    expect(notes.notesSnapshot().edgeCases['two-sum']?.body).toContain('Empty input');

    let finishDelete: (result: {
      ok: boolean;
      retryable: boolean;
      status: number;
      code: string;
    }) => void = () => undefined;
    deleteNoteMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          finishDelete = resolve;
        }),
    );
    notes.setItemEdgeCasesBody('two-sum', '{}');
    await vi.advanceTimersByTimeAsync(0);

    expect(notes.notesSnapshot().edgeCases['two-sum']).toBeUndefined();
    expect(localStorage.getItem(STORAGE_KEYS.EDGE_CASES('two-sum'))).toBeNull();
    expect(deleteNoteMock).toHaveBeenCalledWith('two-sum', 'edge_cases', expect.any(String));

    // The DELETE has not landed. A pull that still carries the old checks must
    // not paint them back over the clear.
    pullNotesMock.mockResolvedValue({
      ok: true,
      status: 200,
      data: [
        {
          itemId: 'two-sum',
          kind: 'edge_cases',
          body: JSON.stringify({ 'Empty input (length 0)': true }),
          updatedAt: new Date().toISOString(),
        },
      ],
    });
    expect(await notes.notesSyncForTests.hydrateReplace()).toBe(true);
    expect(notes.notesSnapshot().edgeCases['two-sum']).toBeUndefined();
    finishDelete({ ok: true, retryable: false, status: 200, code: 'synced' });
    setSyncActive(false);
  });

  it('does not re-stamp or re-push an edge-case checklist whose JSON did not change', async () => {
    const notes = await import('./notes');
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    setSyncActive(true);
    const body = JSON.stringify({ 'Empty input (length 0)': true });
    notes.setItemEdgeCasesBody('two-sum', body);
    await vi.advanceTimersByTimeAsync(2500);
    expect(pushNotesMock).toHaveBeenCalledTimes(1);
    const stamp = notes.notesSnapshot().edgeCases['two-sum']?.updatedAt;

    vi.setSystemTime(Date.now() + 60_000);
    notes.setItemEdgeCasesBody('two-sum', body);
    await vi.advanceTimersByTimeAsync(2500);

    expect(pushNotesMock).toHaveBeenCalledTimes(1);
    expect(notes.notesSnapshot().edgeCases['two-sum']?.updatedAt).toBe(stamp);
    notes.setItemEdgeCasesBody('two-sum', JSON.stringify({ 'Single element': true }));
    await vi.advanceTimersByTimeAsync(2500);
    expect(pushNotesMock).toHaveBeenCalledTimes(2);
    setSyncActive(false);
  });
});
