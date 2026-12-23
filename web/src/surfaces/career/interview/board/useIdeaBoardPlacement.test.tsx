/** @vitest-environment happy-dom */
import { useRef, type ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { copyIdeaSelection } from './ideaBoardClipboard';
import { IDEA_NOTE_LIMIT, addIdeaNote, readIdeaBoard } from './ideaBoardDocument';
import type { IdeaCatalogItem } from './ideaNodeCatalog';
import { resetPrivateLayers } from './ideaBoardPrivateLayer';
import { getLocalIdeaBoardDoc, resetLocalIdeaBoard } from './localIdeaBoardDoc';
import { useIdeaBoardDocument, type IdeaBoardApi } from './useIdeaBoardDocument';
import {
  BOARD_FULL_NOTICE,
  INTERVIEWER_RESULTS_NOTICE,
  useIdeaBoardPlacement,
} from './useIdeaBoardPlacement';

vi.mock('@/surfaces/collaboration/collab/yjs/YjsCollabContext', () => ({
  useYjsCollab: () => ({
    doc: null,
    synced: false,
    mode: 'off',
    rejoin: false,
    status: 'idle',
    persistenceError: null,
    retry: () => {},
  }),
}));
const image = vi.hoisted(() => ({
  resolve: null as ((value: { dataUrl: string; width: number; height: number }) => void) | null,
}));
vi.mock('./ideaBoardImage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./ideaBoardImage')>();
  return {
    ...actual,
    prepareBoardImage: () =>
      new Promise((resolve) => {
        image.resolve = resolve;
      }),
  };
});
vi.mock('@/content/catalogStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/content/catalogStore')>();
  const twoSum = { id: 'two-sum', title: 'Two Sum', kind: 'problem', tags: [] };
  const catalog = {
    items: [twoSum],
    getItem: (id: string) => (id === 'two-sum' ? twoSum : undefined),
  };
  return { ...actual, getLiveCatalog: () => catalog };
});
vi.mock('@/surfaces/collaboration/collab/canvasCollabContext', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/collaboration/collab/canvasCollabContext')>();
  return { ...actual, useCanvasCollabOptional: () => null };
});

let runtime: AppRuntime;
const wrapper = ({ children }: { children: ReactNode }) => (
  <RuntimeProvider runtime={runtime}>{children}</RuntimeProvider>
);

beforeEach(() => {
  runtime = createTestRuntime();
});

/** The solo board holding `count` cards; returns their ids. */
function fillBoard(count: number): string[] {
  const doc = getLocalIdeaBoardDoc(runtime);
  const ids: string[] = [];
  doc.transact(() => {
    for (let index = 0; index < count; index += 1) {
      const id = addIdeaNote(doc, { x: (index % 30) * 320, y: Math.floor(index / 30) * 220 }, 'me');
      if (id) ids.push(id);
    }
  });
  return ids;
}

function renderPlacement(
  selected: string[] = [],
  interviewAudience = false,
  openLibrary: (tab: string) => void = () => {},
) {
  const notify = vi.fn();
  let latest: IdeaBoardApi | null = null;
  const hook = renderHook(
    () => {
      const board = useIdeaBoardDocument('me', true);
      latest = board;
      const boardRef = useRef(board);
      boardRef.current = board;
      return useIdeaBoardPlacement({
        appearance: { kindColors: {} },
        board,
        boardRef,
        notesById: new Map(board.notes.map((note) => [note.id, note])),
        hitSections: [],
        centerWorld: () => ({ x: 0, y: 0 }),
        reveal: () => {},
        notify,
        stageRef: { current: null },
        viewportRef: { current: { x: 0, y: 0, zoom: 1 } },
        linkDefaultsRef: { current: {} },
        setSelectedId: () => {},
        setSelectedLink: () => {},
        setRenamingId: () => {},
        openLibrary,
        nodeEnv: {},
        selectNotes: () => {},
        selectedNoteIds: () => selected,
        selectionRects: (ids) =>
          ids.map((id) => ({ id, rect: { x: 0, y: 0, width: 280, height: 180 } })),
        interviewAudience,
      });
    },
    { wrapper },
  );
  return { notify, placement: () => hook.result.current, board: () => latest!, hook };
}

/** A clipboard of `count` cards from another board. */
function clipOf(count: number) {
  const other = new Y.Doc();
  const ids = Array.from({ length: count }, (_, index) =>
    addIdeaNote(other, { x: index * 320, y: 0 }, 'me', null, { title: `C${index}` })!,
  );
  return copyIdeaSelection(readIdeaBoard(other), ids)!;
}

afterEach(() => {
  resetLocalIdeaBoard(runtime);
  resetPrivateLayers({ clear: true }, runtime);
});

describe('a full Ideas board', () => {
  it('says so when adding or duplicating a card is refused', () => {
    const [first] = fillBoard(IDEA_NOTE_LIMIT);
    const { notify, placement } = renderPlacement();

    let added: string | undefined = 'x';
    act(() => {
      added = placement().addNote(undefined, { kind: 'idea' }, { x: 9000, y: 9000 });
    });
    expect(added).toBeUndefined();
    expect(notify).toHaveBeenLastCalledWith(BOARD_FULL_NOTICE);

    notify.mockClear();
    act(() => placement().duplicateNote(first!));
    expect(notify).toHaveBeenLastCalledWith(BOARD_FULL_NOTICE);
    expect(readIdeaBoard(getLocalIdeaBoardDoc(runtime)).notes).toHaveLength(IDEA_NOTE_LIMIT);
  });

  it('names a paste the board cut short, and refuses one it has no room for', () => {
    fillBoard(IDEA_NOTE_LIMIT - 2);
    const { notify, placement } = renderPlacement();

    let pasted: string[] = [];
    act(() => {
      pasted = placement().pasteClip(clipOf(5), { x: 9000, y: 9000 });
    });
    expect(pasted).toHaveLength(2);
    expect(notify).toHaveBeenLastCalledWith(
      `Pasted 2 of 5 cards: the board holds up to ${IDEA_NOTE_LIMIT}`,
    );

    act(() => {
      pasted = placement().pasteClip(clipOf(1), { x: 9000, y: 9000 });
    });
    expect(pasted).toHaveLength(0);
    expect(notify).toHaveBeenLastCalledWith(BOARD_FULL_NOTICE);
  });

  it('names cards sent in from tools that the board cut short, and linked cards it refused', () => {
    const [first] = fillBoard(IDEA_NOTE_LIMIT - 2);
    const { notify, placement } = renderPlacement();

    let placed = 0;
    const sent = Array.from({ length: 5 }, (_, index) => ({
      kind: 'idea' as const,
      title: `T${index}`,
    }));
    act(() => {
      placed = placement().placeCards(sent);
    });
    expect(placed).toBe(2);
    expect(notify).toHaveBeenLastCalledWith(
      `Added 2 of 5 cards: the board holds up to ${IDEA_NOTE_LIMIT}`,
    );

    notify.mockClear();
    act(() => {
      placement().addLinkedCards(first!, [{ preset: { kind: 'idea' } }], 'right');
    });
    expect(notify).toHaveBeenLastCalledWith(BOARD_FULL_NOTICE);
  });

  it('says nothing about room when the paste fits', () => {
    fillBoard(3);
    const { notify, placement } = renderPlacement();
    act(() => {
      placement().pasteClip(clipOf(3), { x: 9000, y: 9000 });
    });
    expect(notify).not.toHaveBeenCalled();
  });
});

describe('duplicating a big selection', () => {
  it('says how many of the selected cards one duplicate copied', () => {
    const ids = fillBoard(75);
    const { notify, placement } = renderPlacement(ids);
    act(() => placement().duplicateSelection());
    expect(readIdeaBoard(getLocalIdeaBoardDoc(runtime)).notes).toHaveLength(135);
    expect(notify).toHaveBeenLastCalledWith(
      'Duplicated 60 of 75 cards: duplicate up to 60 at a time',
    );
  });
});

describe('cards made from a private card', () => {
  it('stay private, from a dragged-out connection or a + on its connection', () => {
    const [secret, open] = fillBoard(2);
    const { notify, placement, board } = renderPlacement();
    act(() => {
      board().addLink(secret!, open!);
      expect(board().setVisibility({ notes: [secret!] }, 'private')).toBe(true);
    });
    const idea = {
      id: 'idea',
      action: { type: 'note', preset: { kind: 'idea' } },
    } as unknown as IdeaCatalogItem;
    act(() => placement().addConnectedAt(secret!, idea, { x: 4000, y: 4000 }));
    const dragged = board().notes.find((note) => note.x > 3000);
    expect(dragged?.visibility).toBe('private');

    const link = board().links.find(
      (item) => item.source === secret && item.target === dragged?.id,
    );
    expect(link).toBeTruthy();
    act(() => placement().insertOnLink(link!.id, { x: 6000, y: 6000 }));
    const step = board().notes.find((note) => note.title === 'New step');
    expect(step?.visibility).toBe('private');
    expect(notify).not.toHaveBeenCalled();
    expect(readIdeaBoard(getLocalIdeaBoardDoc(runtime)).notes.map((note) => note.id)).toEqual([
      open,
    ]);
  });
});

describe('results from the interview panel', () => {
  const calibration = { kind: 'idea' as const, title: 'Panel calibration', tags: ['calibration'] };
  const decision = { kind: 'idea' as const, title: 'Decisions', tags: ['notes'] };

  it('stay off a board a candidate is on, with a notice', () => {
    const { notify, placement } = renderPlacement([], true);
    let placed = 0;
    act(() => {
      placed = placement().placeCards([calibration, decision]);
    });
    expect(placed).toBe(1);
    expect(notify).toHaveBeenCalledWith(INTERVIEWER_RESULTS_NOTICE);
    expect(readIdeaBoard(getLocalIdeaBoardDoc(runtime)).notes.map((note) => note.title)).toEqual([
      'Decisions',
    ]);
  });

  it('land anywhere else', () => {
    const { notify, placement } = renderPlacement();
    let placed = 0;
    act(() => {
      placed = placement().placeCards([calibration]);
    });
    expect(placed).toBe(1);
    expect(notify).not.toHaveBeenCalled();
  });
});

describe('cards that need a problem', () => {
  it('opens the problem library for an Animation card when the board has no problem', () => {
    const openLibrary = vi.fn();
    const { placement } = renderPlacement([], false, openLibrary);
    act(() => placement().addAnimationCard());
    expect(openLibrary).toHaveBeenCalledWith('problem');
    expect(readIdeaBoard(getLocalIdeaBoardDoc(runtime)).notes).toHaveLength(0);
  });
});

describe('an image still being prepared', () => {
  it('is dropped once the board it was added to is gone', async () => {
    const { placement, hook } = renderPlacement();
    act(() => {
      placement().addImageFiles([new File(['x'], 'shot.png', { type: 'image/png' })], {
        x: 0,
        y: 0,
      });
    });
    expect(image.resolve).not.toBeNull();
    hook.unmount();
    await act(async () => {
      image.resolve?.({ dataUrl: 'data:image/png;base64,AAAA', width: 10, height: 10 });
      await Promise.resolve();
    });
    expect(readIdeaBoard(getLocalIdeaBoardDoc(runtime)).notes).toHaveLength(0);
  });
});
