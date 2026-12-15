/** @vitest-environment happy-dom */
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { IdeaNote } from './ideaBoardDocument';
import { copyIdeaSelection, type IdeaClipboard } from './ideaBoardClipboard';
import { useIdeaBoardClipboard } from './useIdeaBoardClipboard';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

function makeNote(over: Partial<IdeaNote>): IdeaNote {
  return {
    id: 'n',
    title: 'Two Sum',
    body: '',
    blocksJson: '',
    rich: '',
    color: 'sky',
    kind: 'code',
    status: 'open',
    assignee: '',
    tags: [],
    priority: false,
    votes: [],
    referenceId: '',
    palaceId: '',
    language: 'java',
    shape: 'card',
    meta: {},
    media: '',
    strokes: [],
    x: 0,
    y: 0,
    sectionId: null,
    author: 'me',
    createdAt: 0,
    ...over,
  };
}

function copySelection(
  type: 'copy' | 'cut',
  board: IdeaBoardApi,
  ids: string[],
  hideRoomNames = false,
  notify: (message: string) => void = () => {},
) {
  const clipboardRef: { current: IdeaClipboard | null } = { current: null };
  const hook = renderHook(() =>
    useIdeaBoardClipboard({
      active: true,
      hideRoomNames,
      notify,
      board,
      presentingRef: { current: false },
      clipboardRef,
      pointerWorld: () => null,
      centerWorld: () => ({ x: 0, y: 0 }),
      selectedNoteIds: () => ids,
      clearSelection: vi.fn(),
      pasteClip: vi.fn(),
      addImageFiles: vi.fn(),
      addNote: vi.fn(),
      centredAt: (point) => point,
    }),
  );
  const setData = vi.fn();
  const event = new Event(type, { cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: { setData } });
  window.dispatchEvent(event);
  hook.unmount();
  return { clip: clipboardRef.current, text: String(setData.mock.calls[0]?.[1] ?? '') };
}

describe('useIdeaBoardClipboard', () => {
  it('copies a reference solution without its code when this viewer may not read it', () => {
    const reference = makeNote({
      id: 'ref',
      body: 'int secret() {}',
      blocksJson: '[{"id":"b","type":"paragraph","content":"int secret() {}"}]',
      meta: { problem: 'two-sum', reference: true },
    });
    const plain = makeNote({ id: 'mine', body: 'int mine() {}' });
    const board = {
      canEdit: true,
      notes: [reference, plain],
      links: [],
      checkpoint: vi.fn(),
      removeItems: vi.fn(),
    } as unknown as IdeaBoardApi;

    const { clip, text } = copySelection('copy', board, ['ref', 'mine']);
    expect(text).not.toContain('secret');
    expect(text).toContain('int mine() {}');
    expect(clip?.notes.find((note) => note.id === 'ref')).toMatchObject({
      body: '',
      blocksJson: '',
      title: 'Two Sum',
    });

    // Cut leaves the withheld card on the board instead of losing its code.
    copySelection('cut', board, ['ref', 'mine']);
    expect(board.removeItems).toHaveBeenCalledWith({ notes: ['mine'] });
  });

  it('copies a memory room nameless for a candidate under hidden hints, and cut keeps it', () => {
    const room = makeNote({
      id: 'room',
      kind: 'room',
      title: 'Sliding Window Station',
      body: 'slide the frame',
      referenceId: 'sliding-window',
      palaceId: 'algorithms-house',
      meta: { cue: 'slide' },
    });
    const plain = makeNote({ id: 'mine', kind: 'idea', title: 'Clarify' });
    const board = {
      canEdit: true,
      notes: [room, plain],
      links: [],
      checkpoint: vi.fn(),
      removeItems: vi.fn(),
    } as unknown as IdeaBoardApi;

    const { text } = copySelection('copy', board, ['room', 'mine'], true);
    expect(text).not.toMatch(/Sliding Window|slide|algorithms-house/);
    expect(text).toContain('Memory room');
    expect(text).toContain('Clarify');
    // The host (no hidden hints) copies the room whole.
    expect(copySelection('copy', board, ['room'], false).text).toContain('Sliding Window Station');

    copySelection('cut', board, ['room', 'mine'], true);
    expect(board.removeItems).toHaveBeenCalledWith({ notes: ['mine'] });
  });

  it('cuts only the cards that fit on the clipboard, leaving the rest on the board', () => {
    const notes = Array.from({ length: 75 }, (_, index) =>
      makeNote({ id: `n${index}`, kind: 'idea', title: `Card ${index}` }),
    );
    const board = {
      canEdit: true,
      notes,
      links: [],
      checkpoint: vi.fn(),
      removeItems: vi.fn(),
    } as unknown as IdeaBoardApi;

    const ids = notes.map((note) => note.id);
    const notify = vi.fn();
    const { clip } = copySelection('cut', board, ids, false, notify);
    const copied = clip?.notes.map((note) => note.id) ?? [];
    expect(copied).toHaveLength(60);
    expect(board.removeItems).toHaveBeenCalledWith({ notes: copied });
    expect(notify).toHaveBeenCalledWith('Cut 60 of 75 cards: cut up to 60 at a time');
  });

  it('says a copy of more cards than the clipboard holds carried only the first 60', () => {
    const notes = Array.from({ length: 75 }, (_, index) =>
      makeNote({ id: `n${index}`, kind: 'idea', title: `Card ${index}` }),
    );
    const board = {
      canEdit: true,
      notes,
      links: [],
      checkpoint: vi.fn(),
      removeItems: vi.fn(),
    } as unknown as IdeaBoardApi;

    const notify = vi.fn();
    copySelection(
      'copy',
      board,
      notes.map((note) => note.id),
      false,
      notify,
    );
    expect(notify).toHaveBeenCalledWith('Copied 60 of 75 cards: copy up to 60 at a time');
    expect(board.removeItems).not.toHaveBeenCalled();

    // A selection that fits copies quietly.
    const quiet = vi.fn();
    copySelection(
      'copy',
      board,
      notes.slice(0, 60).map((note) => note.id),
      false,
      quiet,
    );
    expect(quiet).not.toHaveBeenCalled();
  });

  it('pastes where the pointer is under the camera at paste time, not at its last move', () => {
    const card = makeNote({ id: 'card' });
    const clip = copyIdeaSelection({ notes: [card], links: [] }, ['card'])!;
    let under = { x: 10, y: 20 };
    const pasteClip = vi.fn();
    const hook = renderHook(() =>
      useIdeaBoardClipboard({
        active: true,
        board: { canEdit: true, notes: [card], links: [] } as unknown as IdeaBoardApi,
        presentingRef: { current: false },
        clipboardRef: { current: null },
        pointerWorld: () => under,
        centerWorld: () => ({ x: 0, y: 0 }),
        selectedNoteIds: () => [],
        clearSelection: vi.fn(),
        pasteClip,
        addImageFiles: vi.fn(),
        addNote: vi.fn(),
        centredAt: (point) => point,
      }),
    );
    // The camera fitted the board (no pointer move): the same screen point is elsewhere.
    under = { x: 900, y: 40 };
    const event = new Event('paste', { cancelable: true });
    Object.defineProperty(event, 'clipboardData', {
      value: { getData: () => JSON.stringify(clip), files: [] },
    });
    window.dispatchEvent(event);
    hook.unmount();
    expect(pasteClip).toHaveBeenCalledWith(expect.objectContaining({ notes: expect.any(Array) }), {
      x: 900,
      y: 40,
    });
  });
});
