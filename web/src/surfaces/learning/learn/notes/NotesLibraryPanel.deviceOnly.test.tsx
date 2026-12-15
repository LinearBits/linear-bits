/** @vitest-environment happy-dom */
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NoteRow } from '@/platform';
import type { PlatformResult } from '@/platform/api/platformClient';
import { setLiveCatalog } from '@/content/catalogStore';
import { staticCatalog } from '@/content/staticCatalog';
import { setItemNote } from '@/store/persistence/notes';
import { setSyncActive } from '@/store/persistence/sync/syncSession';
import { NotesLibraryPanel } from './NotesLibraryPanel';

const pushNotesMock = vi.hoisted(() => vi.fn());
const deleteNoteMock = vi.hoisted(() => vi.fn());
const pullNotesMock = vi.hoisted(() =>
  vi.fn<() => Promise<PlatformResult<NoteRow[]>>>(async () => ({
    ok: false,
    status: 0,
    error: 'offline',
  })),
);

vi.mock('@/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform')>()),
  pullNotes: pullNotesMock,
  pushNotes: pushNotesMock,
  deleteNote: deleteNoteMock,
}));

const HINT = 'Over the 50 KB sync cap · on this device only';

describe('NotesLibraryPanel device-only notes', () => {
  beforeEach(() => {
    localStorage.clear();
    setLiveCatalog(staticCatalog, 'static');
    pushNotesMock.mockReset();
    pushNotesMock.mockImplementation(async (rows) => ({
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value: rows,
    }));
    deleteNoteMock.mockReset();
    deleteNoteMock.mockResolvedValue({ ok: true, retryable: false, status: 200, code: 'synced' });
  });

  afterEach(() => {
    setSyncActive(false);
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('flags the note the sync push kept off the server, and only that one', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.useFakeTimers();
    setSyncActive(true);
    setItemNote('binary-search', 'x'.repeat(60_000));
    setItemNote('two-sum-sorted', 'keep me');
    render(<NotesLibraryPanel onOpenProblem={vi.fn()} />);
    expect(screen.queryByText(HINT)).toBeNull();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });

    expect(pushNotesMock).toHaveBeenCalled();
    const hints = screen.getAllByText(HINT);
    expect(hints).toHaveLength(1);
    const row = hints[0]!.closest('.learning-notes__item');
    expect(row?.textContent).toContain(staticCatalog.getItem('binary-search')!.title);
  });
});
