// @vitest-environment happy-dom

import { act, fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setLiveCatalog } from '@/content/catalogStore';
import { authoringCatalog as staticCatalog } from '@/plugins/authoringCatalog.testSupport';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import {
  SCRATCH_PAD_ITEM_ID,
  clearItemNote,
  getItemNote,
  notesSnapshot,
  setItemNote,
} from '@/store/persistence/notes';
import { NotesLibraryPanel } from './NotesLibraryPanel';
import * as downloads from '@/lib/utils/downloadBlob';

const itemId = 'binary-search';
const otherId = 'two-sum-sorted';
const missingId = 'retired-problem';

function clearAllNotes(): void {
  for (const id of Object.keys(notesSnapshot().notes)) clearItemNote(id);
}

describe('NotesLibraryPanel', () => {
  beforeEach(() => {
    localStorage.clear();
    setLiveCatalog(staticCatalog, 'static');
    clearAllNotes();
    // Notes are stamped with Date.now(); two writes in the same millisecond would
    // make "newest first" depend on insertion order rather than on the timestamp.
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-09T09:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('points learners at the problem Notes panel when nothing is written', () => {
    render(<NotesLibraryPanel onOpenProblem={vi.fn()} />);
    expect(screen.getByText(/write a note in the Notes panel/i)).toBeTruthy();
    expect(screen.queryByRole('searchbox')).toBeNull();
  });

  it('lists notes newest first and opens the problem they came from', () => {
    setItemNote(otherId, 'older note');
    vi.setSystemTime(new Date('2026-07-09T10:00:00.000Z'));
    setItemNote(itemId, 'newer note');
    const onOpenProblem = vi.fn();
    render(<NotesLibraryPanel onOpenProblem={onOpenProblem} />);

    const bodies = screen.getAllByText(/note$/).map((node) => node.textContent);
    expect(bodies).toEqual(['newer note', 'older note']);

    fireEvent.click(screen.getByText(staticCatalog.getItem(itemId)!.title));
    expect(onOpenProblem).toHaveBeenCalledWith(itemId);
  });

  it('formats row dates with one shared formatter, not one per row per render', () => {
    const expected = new Date('2026-07-09T09:00:00.000Z').toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    setItemNote(otherId, 'older note');
    setItemNote(itemId, 'newer note');
    const perCall = vi.spyOn(Date.prototype, 'toLocaleDateString');
    try {
      render(<NotesLibraryPanel onOpenProblem={vi.fn()} />);
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'note' } });
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'newer' } });
      expect(perCall).not.toHaveBeenCalled();
    } finally {
      perCall.mockRestore();
    }
    // Same label the per-call formatter used to print.
    expect(screen.getByText(expected)).toBeTruthy();
  });

  it('never lists the My Scratch pad note — that row belongs to the scratch page', () => {
    setItemNote(SCRATCH_PAD_ITEM_ID, 'free-form pad text');
    setItemNote(itemId, 'a real problem note');
    render(<NotesLibraryPanel onOpenProblem={vi.fn()} />);

    expect(screen.getByText('a real problem note')).toBeTruthy();
    expect(screen.queryByText('free-form pad text')).toBeNull();
    expect(screen.getByText(/1 note, newest first/)).toBeTruthy();
  });

  it('keeps a note whose problem has left the catalog, labelled by its id', () => {
    setItemNote(missingId, 'orphaned but still mine');
    render(<NotesLibraryPanel onOpenProblem={vi.fn()} />);
    expect(screen.getByRole('button', { name: missingId })).toBeTruthy();
    expect(screen.getByText('orphaned but still mine')).toBeTruthy();
  });

  it('filters by problem title and by note body', () => {
    setItemNote(itemId, 'remember the hash map trick');
    setItemNote(otherId, 'single pass minimum');
    render(<NotesLibraryPanel onOpenProblem={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Search notes'), { target: { value: 'hash map' } });
    expect(screen.getByText('remember the hash map trick')).toBeTruthy();
    expect(screen.queryByText('single pass minimum')).toBeNull();

    fireEvent.change(screen.getByLabelText('Search notes'), { target: { value: 'zzz' } });
    expect(screen.getByText(/No note matches/i)).toBeTruthy();
  });

  it('sorts notes and exports only the matches across titles and bodies', () => {
    const download = vi.spyOn(downloads, 'downloadText').mockImplementation(() => {});
    setItemNote(otherId, 'older note');
    vi.advanceTimersByTime(1000);
    setItemNote(itemId, 'newer note');
    render(<NotesLibraryPanel onOpenProblem={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Sort notes'), { target: { value: 'oldest' } });
    expect(screen.getAllByText(/note$/).map((node) => node.textContent)).toEqual([
      'older note',
      'newer note',
    ]);
    fireEvent.change(screen.getByLabelText('Search notes'), { target: { value: 'newer binary' } });
    fireEvent.click(screen.getByRole('button', { name: 'Export 1' }));
    expect(download).toHaveBeenCalledWith(
      'problem-notes.txt',
      expect.stringContaining('newer note'),
    );
    expect(download.mock.calls[0]?.[1]).not.toContain('older note');
    download.mockRestore();
  });

  it('edits a note through the existing notes store', () => {
    const title = staticCatalog.getItem(itemId)!.title;
    setItemNote(itemId, 'first draft');
    render(<NotesLibraryPanel onOpenProblem={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: `Edit note for ${title}` }));
    const editor = screen.getByRole('textbox', { name: `Edit note for ${title}` });
    fireEvent.change(editor, { target: { value: 'second draft' } });
    fireEvent.click(screen.getByRole('button', { name: `Save note for ${title}` }));

    expect(getItemNote(itemId)).toBe('second draft');
    expect(screen.getByText('second draft')).toBeTruthy();
  });

  it('asks before saving over a newer body that synced in during the edit', () => {
    const title = staticCatalog.getItem(itemId)!.title;
    setItemNote(itemId, 'base body');
    render(<NotesLibraryPanel onOpenProblem={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: `Edit note for ${title}` }));
    fireEvent.change(screen.getByRole('textbox', { name: `Edit note for ${title}` }), {
      target: { value: 'my edit' },
    });
    vi.setSystemTime(new Date('2026-07-09T09:05:00.000Z'));
    act(() => setItemNote(itemId, 'edited on another device'));
    fireEvent.click(screen.getByRole('button', { name: `Save note for ${title}` }));

    expect(getItemNote(itemId)).toBe('edited on another device');
    expect(screen.getByRole('alert').textContent).toMatch(/changed elsewhere/);

    fireEvent.click(screen.getByRole('button', { name: `Keep my edit of the note for ${title}` }));
    expect(getItemNote(itemId)).toBe('my edit');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('drops the draft for the newer synced body when the learner picks theirs', () => {
    const title = staticCatalog.getItem(itemId)!.title;
    setItemNote(itemId, 'base body');
    render(<NotesLibraryPanel onOpenProblem={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: `Edit note for ${title}` }));
    fireEvent.change(screen.getByRole('textbox', { name: `Edit note for ${title}` }), {
      target: { value: 'my edit' },
    });
    vi.setSystemTime(new Date('2026-07-09T09:05:00.000Z'));
    act(() => setItemNote(itemId, 'edited on another device'));
    fireEvent.click(screen.getByRole('button', { name: `Save note for ${title}` }));
    fireEvent.click(screen.getByRole('button', { name: `Use the newer note for ${title}` }));

    expect(getItemNote(itemId)).toBe('edited on another device');
    expect(screen.queryByRole('textbox', { name: `Edit note for ${title}` })).toBeNull();
    expect(screen.getByText('edited on another device')).toBeTruthy();
  });

  it('keeps an unsaved draft when Edit moves to another note', () => {
    const title = staticCatalog.getItem(itemId)!.title;
    const otherTitle = staticCatalog.getItem(otherId)!.title;
    setItemNote(otherId, 'original B');
    vi.setSystemTime(new Date('2026-07-09T10:00:00.000Z'));
    setItemNote(itemId, 'original A');
    render(<NotesLibraryPanel onOpenProblem={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: `Edit note for ${title}` }));
    fireEvent.change(screen.getByRole('textbox', { name: `Edit note for ${title}` }), {
      target: { value: 'unsaved A edit' },
    });
    fireEvent.click(screen.getByRole('button', { name: `Edit note for ${otherTitle}` }));

    // The other note opens on its own saved body, not note A's draft.
    expect(
      (screen.getByRole('textbox', { name: `Edit note for ${otherTitle}` }) as HTMLTextAreaElement)
        .value,
    ).toBe('original B');

    // Returning to note A resurfaces the pending text, and Save persists it.
    fireEvent.click(screen.getByRole('button', { name: `Edit note for ${title}` }));
    expect(
      (screen.getByRole('textbox', { name: `Edit note for ${title}` }) as HTMLTextAreaElement)
        .value,
    ).toBe('unsaved A edit');
    fireEvent.click(screen.getByRole('button', { name: `Save note for ${title}` }));
    expect(getItemNote(itemId)).toBe('unsaved A edit');
  });

  it('discards a draft once its edit is cancelled', () => {
    const title = staticCatalog.getItem(itemId)!.title;
    setItemNote(itemId, 'kept body');
    render(<NotesLibraryPanel onOpenProblem={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: `Edit note for ${title}` }));
    fireEvent.change(screen.getByRole('textbox', { name: `Edit note for ${title}` }), {
      target: { value: 'abandoned edit' },
    });
    fireEvent.click(screen.getByRole('button', { name: `Cancel editing note for ${title}` }));

    expect(getItemNote(itemId)).toBe('kept body');
    fireEvent.click(screen.getByRole('button', { name: `Edit note for ${title}` }));
    expect(
      (screen.getByRole('textbox', { name: `Edit note for ${title}` }) as HTMLTextAreaElement)
        .value,
    ).toBe('kept body');
  });

  it('cancels an edit and a delete confirmation with Escape', () => {
    const title = staticCatalog.getItem(itemId)!.title;
    setItemNote(itemId, 'kept body');
    render(<NotesLibraryPanel onOpenProblem={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: `Edit note for ${title}` }));
    fireEvent.change(screen.getByRole('textbox', { name: `Edit note for ${title}` }), {
      target: { value: 'abandoned edit' },
    });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('textbox', { name: `Edit note for ${title}` })).toBeNull();
    expect(getItemNote(itemId)).toBe('kept body');

    fireEvent.click(screen.getByRole('button', { name: `Edit note for ${title}` }));
    expect(
      (screen.getByRole('textbox', { name: `Edit note for ${title}` }) as HTMLTextAreaElement)
        .value,
    ).toBe('kept body');

    fireEvent.click(screen.getByRole('button', { name: `Cancel editing note for ${title}` }));
    fireEvent.click(screen.getByRole('button', { name: `Delete note for ${title}` }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('button', { name: `Confirm deleting note for ${title}` })).toBeNull();
    expect(getItemNote(itemId)).toBe('kept body');
  });

  it('keeps an open edit, and the drawer around it, when Escape clears the search box', () => {
    const title = staticCatalog.getItem(itemId)!.title;
    setItemNote(itemId, 'kept body');
    const closeDrawer = vi.fn();
    function Drawer() {
      const ref = useRef<HTMLDivElement>(null);
      useFocusTrap(true, ref, { onEscape: closeDrawer });
      return (
        <div ref={ref} role="dialog" aria-modal="true" aria-label="Quick Scratch">
          <NotesLibraryPanel onOpenProblem={vi.fn()} />
        </div>
      );
    }
    render(<Drawer />);

    fireEvent.click(screen.getByRole('button', { name: `Edit note for ${title}` }));
    fireEvent.change(screen.getByRole('textbox', { name: `Edit note for ${title}` }), {
      target: { value: 'unsaved edit' },
    });
    const search = screen.getByRole('searchbox', { name: 'Search notes' });
    search.focus();
    // Not cancelled, so the browser still clears the search box natively.
    expect(fireEvent.keyDown(search, { key: 'Escape' })).toBe(true);
    expect(closeDrawer).not.toHaveBeenCalled();

    expect(
      (screen.getByRole('textbox', { name: `Edit note for ${title}` }) as HTMLTextAreaElement)
        .value,
    ).toBe('unsaved edit');
  });

  it('keeps an open edit when Escape is pressed in a field outside the panel', () => {
    const title = staticCatalog.getItem(itemId)!.title;
    setItemNote(itemId, 'kept body');
    render(
      <>
        <NotesLibraryPanel onOpenProblem={vi.fn()} />
        <input aria-label="Code pad" />
      </>,
    );

    fireEvent.click(screen.getByRole('button', { name: `Edit note for ${title}` }));
    fireEvent.change(screen.getByRole('textbox', { name: `Edit note for ${title}` }), {
      target: { value: 'unsaved edit' },
    });
    const outside = screen.getByRole('textbox', { name: 'Code pad' });
    const outsideEscape = vi.fn();
    outside.addEventListener('keydown', outsideEscape);
    fireEvent.keyDown(outside, { key: 'Escape' });

    // The other control still gets its Escape, and the draft survives it.
    expect(outsideEscape).toHaveBeenCalledTimes(1);
    expect(outsideEscape.mock.calls[0]![0].defaultPrevented).toBe(false);
    expect(
      (screen.getByRole('textbox', { name: `Edit note for ${title}` }) as HTMLTextAreaElement)
        .value,
    ).toBe('unsaved edit');

    // An Escape inside the edit still cancels it.
    fireEvent.keyDown(screen.getByRole('textbox', { name: `Edit note for ${title}` }), {
      key: 'Escape',
    });
    expect(screen.queryByRole('textbox', { name: `Edit note for ${title}` })).toBeNull();
    expect(getItemNote(itemId)).toBe('kept body');
  });

  it('deletes a note only after the delete is confirmed', () => {
    const title = staticCatalog.getItem(itemId)!.title;
    setItemNote(itemId, 'throwaway');
    render(<NotesLibraryPanel onOpenProblem={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: `Delete note for ${title}` }));
    expect(getItemNote(itemId)).toBe('throwaway');

    fireEvent.click(screen.getByRole('button', { name: `Confirm deleting note for ${title}` }));
    expect(getItemNote(itemId)).toBe('');
    expect(screen.getByText(/write a note in the Notes panel/i)).toBeTruthy();
  });

  it('keeps the note when the delete is backed out of', () => {
    const title = staticCatalog.getItem(itemId)!.title;
    setItemNote(itemId, 'precious');
    render(<NotesLibraryPanel onOpenProblem={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: `Delete note for ${title}` }));
    fireEvent.click(screen.getByRole('button', { name: `Keep note for ${title}` }));
    expect(getItemNote(itemId)).toBe('precious');
    expect(screen.getByText('precious')).toBeTruthy();
  });
});
