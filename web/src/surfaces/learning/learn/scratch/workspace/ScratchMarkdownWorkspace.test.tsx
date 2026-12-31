// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ScratchMarkdownWorkspace } from './ScratchMarkdownWorkspace';
import {
  createScratch,
  getMultiScratches,
  getVisitScratchNote,
  resetMultiScratchesForTests,
  setMultiScratchScope,
} from '@/store/persistence/multiScratchStore';
import { plainTextFromNoteBlocks } from '@/store/persistence/scratchNoteBlocks';

const mockCopy = vi.fn();
vi.mock('@/hooks/useCopyFeedback', () => ({
  useCopyFeedback: () => ({ copied: false, copy: mockCopy }),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ openProblem: vi.fn() }),
}));

const mockAccess = vi.hoisted(() => ({
  canMark: true,
  canSave: true,
  savesToAccount: true,
  needsSignIn: false,
  pending: false,
  planUnresolved: false,
  requireAccount: vi.fn(),
}));
vi.mock('@/surfaces/learning/learn/marks/useProblemMarksAccount', () => ({
  usePersonalizationAccess: () => mockAccess,
}));
// The save-to-account hint reads the same verdict.
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => mockAccess,
}));
const FREE = { canMark: false, canSave: true, savesToAccount: false };
/** A read-only staff view: identity settled, nothing may be written. */
const READ_ONLY = { canMark: false, canSave: false, savesToAccount: false };

/** What the host answered the last change with (`false` = the editor drops it). */
const editorAnswer = vi.hoisted(() => ({ last: undefined as boolean | void }));

// The block editor, reduced to its contract: a block document in, JSON out.
vi.mock('@/components/shared/TiptapBlockEditor', () => ({
  TiptapBlockNotesEditor: ({
    value,
    onChange: save,
  }: {
    value: string;
    onChange: (json: string) => boolean | void;
  }) => {
    const onChange = (json: string) => {
      editorAnswer.last = save(json);
    };
    return (
      <div>
        <output data-testid="blocks">{value}</output>
        <button
          tabIndex={0}
          type="button"
          onClick={() =>
            onChange(
              JSON.stringify([
                { id: 'b1', type: 'heading-1', content: 'Plan', props: {} },
                { id: 'b2', type: 'check-list', content: 'edge cases', props: { checked: true } },
              ]),
            )
          }
        >
          Write blocks
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={() =>
            onChange(
              JSON.stringify([
                { id: 'big', type: 'paragraph', content: 'x'.repeat(60_000), props: {} },
              ]),
            )
          }
        >
          Write too much
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={() =>
            onChange(
              JSON.stringify([
                { id: 'p1', type: 'paragraph', content: 'keep me', props: {} },
                {
                  id: 'pdf',
                  type: 'pdf',
                  content: '',
                  props: {
                    url: `data:application/pdf;base64,${'A'.repeat(60_000)}`,
                    filename: 'slides.pdf',
                  },
                },
              ]),
            )
          }
        >
          Attach a PDF
        </button>
      </div>
    );
  },
}));

function storedNote(id: string) {
  return getMultiScratches().find((s) => s.id === id);
}

describe('ScratchMarkdownWorkspace', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMultiScratchesForTests();
    vi.clearAllMocks();
    Object.assign(mockAccess, {
      canMark: true,
      canSave: true,
      savesToAccount: true,
      needsSignIn: false,
      pending: false,
      planUnresolved: false,
    });
  });

  it('keeps a Free account note on its scratch in this browser and offers the account quietly', async () => {
    const scratch = createScratch({ title: 'Notes', type: 'markdown', content: 'saved text' });
    Object.assign(mockAccess, FREE);
    render(<ScratchMarkdownWorkspace scratch={scratch} />);

    expect(screen.getByText('Saved in this browser')).toBeTruthy();
    expect((await screen.findByTestId('blocks')).textContent).toContain('saved text');
    fireEvent.click(await screen.findByRole('button', { name: 'Write blocks' }));
    expect(plainTextFromNoteBlocks(storedNote(scratch.id)!.content)).toBe('Plan\n[x] edge cases');
    expect(getVisitScratchNote(scratch.id)).toBe('');
    expect(screen.getByText('Saved in this browser, not in your account.')).toBeTruthy();
    expect(screen.getByText('Keep it with Pro')).toBeTruthy();
    expect(mockAccess.requireAccount).not.toHaveBeenCalled();
  });

  it('keeps a read-only view off the saved note and scoped to the visit', async () => {
    const scratch = createScratch({ title: 'Notes', type: 'markdown', content: 'saved Pro text' });
    Object.assign(mockAccess, READ_ONLY);
    render(<ScratchMarkdownWorkspace scratch={scratch} />);

    expect(screen.getByText('For this visit only')).toBeTruthy();
    expect((await screen.findByTestId('blocks')).textContent).not.toContain('saved Pro text');
    fireEvent.click(await screen.findByRole('button', { name: 'Write blocks' }));
    expect(getVisitScratchNote(scratch.id)).toContain('edge cases');
    expect(storedNote(scratch.id)?.content).not.toContain('edge cases');
    setMultiScratchScope('other-account');
    expect(getVisitScratchNote(scratch.id)).toBe('');
  });

  it('restores a guest Markdown scratch from browser storage after switching scopes', async () => {
    Object.assign(mockAccess, { ...FREE, needsSignIn: true });
    const scratch = createScratch({ title: 'Guest Notes', type: 'markdown', content: '' });
    const view = render(<ScratchMarkdownWorkspace scratch={scratch} />);
    expect(screen.getByText('Saved in this browser')).toBeTruthy();
    expect(screen.getByText('Sign in & go Pro to keep it')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Write blocks' }));
    view.unmount();

    setMultiScratchScope('signed-in-account');
    expect(storedNote(scratch.id)).toBeUndefined();
    setMultiScratchScope(null);
    const restored = storedNote(scratch.id)!;
    expect(plainTextFromNoteBlocks(restored.content)).toBe('Plan\n[x] edge cases');
  });

  it('keeps the visit note after the saved note when saving turns on mid-visit', async () => {
    const scratch = createScratch({ title: 'Notes', type: 'markdown', content: 'saved Pro text' });
    Object.assign(mockAccess, READ_ONLY);
    const view = render(<ScratchMarkdownWorkspace scratch={scratch} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Write blocks' }));
    expect(getVisitScratchNote(scratch.id)).toContain('edge cases');

    Object.assign(mockAccess, FREE);
    view.rerender(<ScratchMarkdownWorkspace scratch={storedNote(scratch.id)!} />);

    expect(plainTextFromNoteBlocks(storedNote(scratch.id)!.content)).toBe(
      'saved Pro text\nPlan\n[x] edge cases',
    );
    expect(getVisitScratchNote(scratch.id)).toBe('');
  });

  it('holds the note and any upsell while identity is unsettled', () => {
    const scratch = createScratch({ title: 'Notes', type: 'markdown', content: 'private text' });
    Object.assign(mockAccess, { ...READ_ONLY, pending: true, planUnresolved: true });
    render(<ScratchMarkdownWorkspace scratch={scratch} />);
    expect(screen.getByRole('status').textContent).toMatch(/checking note save access/i);
    expect(screen.queryByTestId('blocks')).toBeNull();
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('edits a note tab in the block editor, keeping the text of a markdown note', async () => {
    const scratch = createScratch({
      title: 'Interview Notes',
      type: 'markdown',
      content: '# Hello World\nThis is a test note.\n- [ ] follow up',
    });
    expect(scratch.noteFormat).toBe('blocks');
    render(<ScratchMarkdownWorkspace scratch={scratch} />);

    expect(screen.getByDisplayValue('Interview Notes')).toBeTruthy();
    const blocks = JSON.parse((await screen.findByTestId('blocks')).textContent ?? '[]') as Array<{
      type: string;
      content: string;
    }>;
    expect(blocks.map((b) => [b.type, b.content])).toEqual([
      ['heading-1', 'Hello World'],
      ['paragraph', 'This is a test note.'],
      ['check-list', 'follow up'],
    ]);
    expect(screen.queryByText('Markdown Preview')).toBeNull();
  });

  it('stores the block document on the scratch and copies its plain text', async () => {
    const scratch = createScratch({ title: 'Notes', type: 'markdown', content: '' });
    render(<ScratchMarkdownWorkspace scratch={scratch} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Write blocks' }));
    const saved = storedNote(scratch.id)!;
    expect(saved.noteFormat).toBe('blocks');
    expect(plainTextFromNoteBlocks(saved.content)).toBe('Plan\n[x] edge cases');
  });

  it('refuses an edit past the byte cap instead of truncating the document', async () => {
    const scratch = createScratch({ title: 'Notes', type: 'markdown', content: 'keep me' });
    render(<ScratchMarkdownWorkspace scratch={scratch} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Write too much' }));
    expect(plainTextFromNoteBlocks(storedNote(scratch.id)!.content)).toBe('keep me');
    expect(screen.getByText(/size limit reached/i)).toBeTruthy();
  });

  it('counts an inline PDF toward the byte cap and says the change was not kept', async () => {
    const scratch = createScratch({ title: 'Notes', type: 'markdown', content: 'keep me' });
    render(<ScratchMarkdownWorkspace scratch={scratch} />);
    const before = storedNote(scratch.id)!.content;

    fireEvent.click(await screen.findByRole('button', { name: 'Attach a PDF' }));
    expect(editorAnswer.last).toBe(false);
    expect(storedNote(scratch.id)!.content).toBe(before);
    expect(screen.getByText(/size limit reached/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Write blocks' }));
    expect(editorAnswer.last).toBe(true);
    expect(plainTextFromNoteBlocks(storedNote(scratch.id)!.content)).toBe('Plan\n[x] edge cases');
  });

  it('copies the note as text', () => {
    const scratch = createScratch({ title: 'Notes', type: 'markdown', content: 'line one' });
    render(<ScratchMarkdownWorkspace scratch={scratch} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy note text' }));
    expect(mockCopy).toHaveBeenCalledWith('line one');
  });
});
