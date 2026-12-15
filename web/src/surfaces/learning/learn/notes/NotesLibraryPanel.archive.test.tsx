/** @vitest-environment happy-dom */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setLiveCatalog } from '@/content/catalogStore';
import { authoringCatalog as staticCatalog } from '@/plugins/authoringCatalog.testSupport';
import {
  SCRATCH_PAD_ITEM_ID,
  clearItemNote,
  getItemNote,
  notesSnapshot,
  setItemNote,
  setItemNoteArchived,
} from '@/store/persistence/notes';
import { NotesLibraryPanel } from './NotesLibraryPanel';

const archiveMock = vi.hoisted(() =>
  vi.fn(async (itemId: string, kind: string, archived: boolean) => ({
    ok: true as const,
    status: 200,
    data: { itemId, kind, archivedAt: archived ? '2026-11-02T08:00:00.000Z' : null },
  })),
);

vi.mock('@/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform')>()),
  setNoteArchived: archiveMock,
}));

const archivedId = 'binary-search';
const workingId = 'two-sum-sorted';
const titleOf = (id: string) => staticCatalog.getItem(id)!.title;

describe('NotesLibraryPanel archive', () => {
  beforeEach(async () => {
    localStorage.clear();
    setLiveCatalog(staticCatalog, 'static');
    for (const id of Object.keys(notesSnapshot().notes)) clearItemNote(id);
    archiveMock.mockClear();
    setItemNote(archivedId, 'archived note');
    setItemNote(workingId, 'working note');
    await setItemNoteArchived(archivedId, true);
    archiveMock.mockClear();
  });

  it('keeps archived notes out of the library and lists them under Archived', () => {
    render(<NotesLibraryPanel onOpenProblem={vi.fn()} />);
    expect(screen.getByText('working note')).toBeTruthy();
    expect(screen.queryByText('archived note')).toBeNull();
    expect(screen.getByText('1 note, newest first.')).toBeTruthy();

    const filter = screen.getByTestId('notes-filter-archived');
    expect(within(filter).getByText('1')).toBeTruthy();
    fireEvent.click(filter);
    expect(filter.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('archived note')).toBeTruthy();
    expect(screen.queryByText('working note')).toBeNull();
    expect(screen.getByText('1 archived note, newest first.')).toBeTruthy();
  });

  it('archives a note from the list without deleting it from its problem', async () => {
    render(<NotesLibraryPanel onOpenProblem={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: `Archive note for ${titleOf(workingId)}` }));
    await waitFor(() => expect(screen.queryByText('working note')).toBeNull());
    expect(archiveMock).toHaveBeenCalledWith(workingId, 'note', true);
    expect(screen.getByText('Every note is archived. Open Archived to read them.')).toBeTruthy();
    expect(getItemNote(workingId)).toBe('working note');
    expect(within(screen.getByTestId('notes-filter-archived')).getByText('2')).toBeTruthy();
  });

  it('restores an archived note back into the library', async () => {
    render(<NotesLibraryPanel onOpenProblem={vi.fn()} />);
    fireEvent.click(screen.getByTestId('notes-filter-archived'));
    fireEvent.click(
      screen.getByRole('button', { name: `Restore note for ${titleOf(archivedId)}` }),
    );
    await waitFor(() => expect(screen.getByText('No archived notes.')).toBeTruthy());
    expect(archiveMock).toHaveBeenCalledWith(archivedId, 'note', false);
    fireEvent.click(screen.getByTestId('notes-filter-archived'));
    expect(screen.getByText('archived note')).toBeTruthy();
    expect(screen.queryByTestId('notes-filter-archived')).toBeNull();
  });

  it('searches within the view that is open', () => {
    render(<NotesLibraryPanel onOpenProblem={vi.fn()} />);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'archived' } });
    expect(screen.getByText('No note matches “archived”.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('notes-filter-archived'));
    expect(screen.getByText('archived note')).toBeTruthy();
  });

  it('says so and keeps the note listed when the archive fails', async () => {
    archiveMock.mockResolvedValueOnce({ ok: false, status: 503, error: 'down' } as never);
    render(<NotesLibraryPanel onOpenProblem={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: `Archive note for ${titleOf(workingId)}` }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('working note')).toBeTruthy();
  });

  it('never offers to archive the scratch pad note', async () => {
    clearItemNote(archivedId);
    clearItemNote(workingId);
    setItemNote(SCRATCH_PAD_ITEM_ID, 'scratch');
    render(<NotesLibraryPanel onOpenProblem={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /archive note/i })).toBeNull();
    await expect(setItemNoteArchived(SCRATCH_PAD_ITEM_ID, true)).resolves.toBe(false);
    expect(archiveMock).not.toHaveBeenCalled();
  });
});
