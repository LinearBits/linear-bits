/** @vitest-environment happy-dom */
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { IdeaNote } from './ideaBoardDocument';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const seen = vi.hoisted(() => [] as string[]);
const refused = vi.hoisted(() => [] as boolean[]);
vi.mock('@/components/shared/TiptapRichNotesEditor', () => ({
  TiptapRichNotesEditor: ({
    value,
    onChange,
  }: {
    value: string;
    onChange: (raw: string) => void;
  }) => {
    seen.push(value);
    return (
      <textarea
        aria-label="Mock draft editor"
        defaultValue={value}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  },
}));
vi.mock('@/components/shared/TiptapBlockEditor', () => ({
  TiptapBlockNotesEditor: ({
    value,
    onChange,
  }: {
    value: string;
    onChange: (json: string, baseJson?: string) => boolean | void;
  }) => (
    <textarea
      aria-label="Mock block editor"
      defaultValue={value}
      onChange={(event) => {
        refused.push(onChange(event.target.value, value) === false);
      }}
    />
  ),
}));
vi.mock('../console/overlays', () => ({
  ConsoleDialog: ({ children }: { children: ReactNode }) => <div role="dialog">{children}</div>,
}));

import { RichNoteDialog } from './RichNoteDialog';

function makeNote(over: Partial<IdeaNote> = {}): IdeaNote {
  return {
    id: 'idea-1',
    title: 'Idea',
    body: 'plain words',
    blocksJson: '',
    rich: '',
    kind: 'idea',
    meta: {},
    ...over,
  } as IdeaNote;
}

function makeBoard(): IdeaBoardApi {
  return {
    canEdit: true,
    updateNote: vi.fn(),
    updateNoteRich: vi.fn(),
    updateNoteBlocks: vi.fn(),
    pageFits: vi.fn((_id: string, json: string) => json.length <= 100),
    checkpoint: vi.fn(),
  } as unknown as IdeaBoardApi;
}

afterEach(() => {
  cleanup();
  seen.length = 0;
  refused.length = 0;
});

describe('RichNoteDialog', () => {
  it('seeds a plain card once, so board re-renders never reset the editor', async () => {
    const note = makeNote();
    const board = makeBoard();
    const view = render(
      <RichNoteDialog
        open
        onClose={vi.fn()}
        title="Idea"
        description=""
        note={note}
        board={board}
      />,
    );
    await screen.findByLabelText('Mock draft editor');
    view.rerender(
      <RichNoteDialog
        open
        onClose={vi.fn()}
        title="Idea"
        description=""
        note={note}
        board={board}
      />,
    );
    expect(seen.length).toBeGreaterThan(1);
    expect(new Set(seen).size).toBe(1);
    expect(JSON.parse(seen[0]!).blocks[0].text).toBe('plain words');
  });

  it('keeps a Draft document past the card limit out of the board and says so', async () => {
    const board = makeBoard();
    render(
      <RichNoteDialog
        open
        onClose={vi.fn()}
        title="Idea"
        description=""
        note={makeNote()}
        board={board}
      />,
    );
    const editor = await screen.findByLabelText('Mock draft editor');
    fireEvent.change(editor, { target: { value: 'x'.repeat(40_001) } });
    expect(board.updateNoteRich).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toContain('This note is full');
    const ok = JSON.stringify({ blocks: [{ key: 'a', text: 'short' }], entityMap: {} });
    fireEvent.change(editor, { target: { value: ok } });
    expect(board.updateNoteRich).toHaveBeenCalledWith('idea-1', ok);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('refuses a doc page past the limit, so the editor shows the saved page, and says so', async () => {
    const board = makeBoard();
    render(
      <RichNoteDialog
        open
        onClose={vi.fn()}
        title="Doc"
        description=""
        note={makeNote({ kind: 'doc', blocksJson: '[]' })}
        board={board}
      />,
    );
    const editor = await screen.findByLabelText('Mock block editor');
    fireEvent.change(editor, { target: { value: 'x'.repeat(101) } });
    expect(refused).toEqual([true]);
    expect(board.updateNoteBlocks).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toContain('This page is full');
    fireEvent.change(editor, { target: { value: '[1]' } });
    expect(refused).toEqual([true, false]);
    expect(board.updateNoteBlocks).toHaveBeenCalledWith('idea-1', '[1]', '[]');
    expect(screen.queryByRole('status')).toBeNull();
  });
});
