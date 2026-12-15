/** @vitest-environment happy-dom */
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setLiveCatalog } from '@/content/catalogStore';
import { authoringCatalog as staticCatalog } from '@/plugins/authoringCatalog.testSupport';
import { setBookmarks } from '@/store/persistence/bookmarks';
import {
  clearItemNote,
  notesSnapshot,
  setItemNote,
  setItemNoteArchived,
} from '@/store/persistence/notes';
import { useScratchMarks } from './useScratchMarks';

vi.mock('@/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform')>()),
  setNoteArchived: vi.fn(async (itemId: string, kind: string, archived: boolean) => ({
    ok: true as const,
    status: 200,
    data: { itemId, kind, archivedAt: archived ? '2026-11-02T08:00:00.000Z' : null },
  })),
}));

const archivedId = 'binary-search';
const workingId = 'two-sum-sorted';

describe('useScratchMarks note badge', () => {
  beforeEach(async () => {
    localStorage.clear();
    setLiveCatalog(staticCatalog, 'static');
    for (const id of Object.keys(notesSnapshot().notes)) clearItemNote(id);
    setBookmarks([archivedId, workingId]);
    setItemNote(archivedId, 'archived note');
    setItemNote(workingId, 'working note');
    await setItemNoteArchived(archivedId, true);
  });

  it('shows the note badge only for notes the Notes view lists', () => {
    const { result } = renderHook(() => useScratchMarks(false));
    const hasNote = (id: string) => result.current.rows.find((row) => row.item.id === id)?.hasNote;

    expect(hasNote(workingId)).toBe(true);
    // The Notes view hides archived notes, so the badge would open an empty search.
    expect(hasNote(archivedId)).toBe(false);
  });
});
