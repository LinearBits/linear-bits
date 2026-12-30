// @vitest-environment happy-dom

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setLiveCatalog } from '@/content/catalogStore';
import { staticCatalog } from '@/content/staticCatalog';
import { setBookmarks } from '@/store/persistence/bookmarks';
import {
  SCRATCH_PAD_ITEM_ID,
  clearItemNote,
  getItemNote,
  notesSnapshot,
  setItemNote,
} from '@/store/persistence/notes';
import { openInPane, resetMultiScratchesForTests } from '@/store/persistence/multiScratchStore';
import { scratchViewId } from '@/store/persistence/scratchViews';
import { ScratchPadContent } from './ScratchPadContent';

const panel = vi.hoisted(() => ({ renders: 0 }));

// Stands in for the notes panel only to count how often the page re-renders it.
vi.mock('@/surfaces/learning/learn/notes/NotesLibraryPanel', () => ({
  NotesLibraryPanel: () => {
    panel.renders += 1;
    return null;
  },
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({
    configured: true,
    loading: false,
    authUnavailable: false,
    isAnonymous: false,
    profile: { id: 'learner-1', plan_id: 'pro', subscription_status: 'active' },
  }),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({
    openProblem: vi.fn(),
    enterBrowse: vi.fn(),
    enterMemoryRooms: vi.fn(),
  }),
  useOptionalWorkspaceNavigation: () => ({
    openProblem: vi.fn(),
    enterBrowse: vi.fn(),
    route: 'scratch',
  }),
}));

// Reads the account's comments from the server; covered in its own test.
vi.mock('./ScratchCommentsPanel', () => ({ ScratchCommentsPanel: () => null }));

vi.mock('@/surfaces/learning/learn/premium/useLockedAccessPrompt', () => ({
  useLockedAccessPrompt: () => ({ promptLockedAccess: vi.fn() }),
}));

// The block editor, reduced to a textarea over the document's plain text.
vi.mock('@/components/shared/TiptapBlockEditor', async () => {
  const blocks = await import('@/store/persistence/scratchNoteBlocks');
  return {
    TiptapBlockNotesEditor: ({
      value,
      onChange,
    }: {
      value: string;
      onChange: (json: string) => void;
    }) => (
      <textarea
        aria-label="Scratch note"
        value={blocks.plainTextFromNoteBlocks(value)}
        onChange={(event) => onChange(blocks.blocksJsonFromMarkdown(event.target.value))}
      />
    ),
  };
});

describe('ScratchPadContent while the scratch note autosaves', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMultiScratchesForTests();
    setLiveCatalog(staticCatalog, 'static');
    setBookmarks([]);
    for (const id of Object.keys(notesSnapshot().notes)) clearItemNote(id);
    panel.renders = 0;
  });

  it('leaves the library views and the notes panel alone on each keystroke', async () => {
    setBookmarks(['two-sum-sorted']);
    setItemNote('binary-search', 'remember the mid overflow');
    // The account note in pane 1, Problem notes beside it in pane 2.
    openInPane(1, scratchViewId('notes'));
    render(<ScratchPadContent />);
    await waitFor(() => expect(panel.renders).toBeGreaterThan(0));
    const editor = await screen.findByRole('textbox', { name: 'Scratch note' });
    // Counted once the lazy editor has resolved: React 19 re-renders a Suspense
    // boundary's siblings when it settles, which is not a keystroke render.
    const before = panel.renders;
    fireEvent.change(editor, { target: { value: 'a' } });
    fireEvent.change(editor, { target: { value: 'ab' } });

    expect(getItemNote(SCRATCH_PAD_ITEM_ID)).toMatch(/^ab\n\n<!--scratch-blocks/);
    expect(panel.renders).toBe(before);
  });
});
