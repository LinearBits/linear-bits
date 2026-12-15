/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import {
  IDEA_META_VALUE_LIMIT,
  addIdeaNote,
  readIdeaBoard,
  setIdeaNoteMeta,
  type IdeaNote,
} from './ideaBoardDocument';
import {
  CARD_COMMENTS_FULL,
  IdeaNodeNotePopover,
  openCardNodeCommentCount,
} from './IdeaNodeNotePopover';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

function makeNote(over: Partial<IdeaNote> = {}): IdeaNote {
  return {
    id: 'card',
    title: 'Cache layer',
    body: '',
    blocksJson: '',
    rich: '',
    color: 'sky',
    kind: 'idea',
    status: 'open',
    assignee: '',
    tags: [],
    priority: false,
    votes: [],
    referenceId: '',
    palaceId: '',
    language: '',
    shape: 'card',
    meta: {},
    media: '',
    strokes: [],
    x: 0,
    y: 0,
    sectionId: null,
    author: 'Alice',
    createdAt: 0,
    ...over,
  };
}

function postComment(note: IdeaNote, text: string) {
  const setNoteMeta = vi.fn();
  const board = { canEdit: true, setNoteMeta } as unknown as IdeaBoardApi;
  render(
    <IdeaNodeNotePopover
      note={note}
      board={board}
      author={{ id: 'bob-1', name: 'Bob' }}
      onClose={vi.fn()}
    />,
  );
  const input = screen.getByTestId('card-comment-input');
  fireEvent.change(input, { target: { value: text } });
  fireEvent.click(screen.getByTestId('card-comment-submit'));
  return { setNoteMeta, input: input as HTMLInputElement };
}

describe('IdeaNodeNotePopover', () => {
  it("is read-only on a card this viewer may not edit (a commenting guest on someone else's)", () => {
    const setNoteMeta = vi.fn();
    const board = {
      canEdit: true,
      setNoteMeta,
      mayEditNote: (id: string) => id !== 'card',
    } as unknown as IdeaBoardApi;
    render(<IdeaNodeNotePopover note={makeNote()} board={board} onClose={vi.fn()} />);
    expect(screen.queryByTestId('card-comment-input')).toBeNull();
    expect(screen.getByRole('button', { name: 'Open board thread' })).toBeTruthy();
  });

  it('signs a comment with the person posting it, not the card author', () => {
    const { setNoteMeta } = postComment(makeNote(), 'Add a TTL');
    const patch = setNoteMeta.mock.calls[0]?.[1] as { nodeComments: string };
    const [comment] = JSON.parse(patch.nodeComments) as { authorName: string; authorId: string }[];
    expect(comment).toMatchObject({ authorName: 'Bob', authorId: 'bob-1' });
  });

  it('keeps both of two comments added at once on different screens', () => {
    const a = new Y.Doc();
    const id = addIdeaNote(a, { x: 0, y: 0 }, 'Ann', null, { title: 'Cache' })!;
    const b = new Y.Doc();
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
    const post = (doc: Y.Doc, name: string, text: string) => {
      const board = {
        canEdit: true,
        setNoteMeta: (noteId: string, patch: Parameters<typeof setIdeaNoteMeta>[2]) =>
          setIdeaNoteMeta(doc, noteId, patch),
      } as unknown as IdeaBoardApi;
      const note = readIdeaBoard(doc).notes[0]!;
      render(<IdeaNodeNotePopover note={note} board={board} author={{ name }} onClose={vi.fn()} />);
      fireEvent.change(screen.getByTestId('card-comment-input'), { target: { value: text } });
      fireEvent.click(screen.getByTestId('card-comment-submit'));
      cleanup();
    };
    post(a, 'Ann', 'Add a TTL');
    post(b, 'Bob', 'Shard by user');
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
    Y.applyUpdate(a, Y.encodeStateAsUpdate(b));
    const merged = readIdeaBoard(a).notes.find((note) => note.id === id)!;
    expect(openCardNodeCommentCount(merged)).toBe(2);
    // The next write folds the pending comments into the list.
    post(a, 'Ann', 'Agreed');
    const folded = readIdeaBoard(a).notes[0]!;
    expect(Object.keys(folded.meta).filter((key) => key.startsWith('row-'))).toHaveLength(1);
    expect(openCardNodeCommentCount(folded)).toBe(3);
  });

  it('keeps the draft and says so when the card has no room for the comment', () => {
    // A thread that still fits the card, a few bytes short of its limit.
    const existing: object[] = [];
    while (JSON.stringify(existing).length < IDEA_META_VALUE_LIMIT - 250) {
      const id = `c${existing.length}`;
      existing.push({
        id,
        authorName: 'Alice',
        author: 'Alice',
        text: 'x'.repeat(100),
        createdAt: 1,
      });
    }
    const meta = { nodeComments: JSON.stringify(existing) };
    expect(meta.nodeComments.length).toBeLessThanOrEqual(IDEA_META_VALUE_LIMIT);
    const draft = 'y'.repeat(300);
    const { setNoteMeta, input } = postComment(makeNote({ meta }), draft);
    expect(setNoteMeta).not.toHaveBeenCalled();
    expect(input.value).toBe(draft);
    expect(screen.getByRole('alert').textContent).toBe(CARD_COMMENTS_FULL);
  });
});
