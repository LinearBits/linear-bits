/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { pushQuestionSetToBoard } from '@/lib/interview/boardQuestions';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import {
  act,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import * as Y from 'yjs';
import { CanvasPeerSelectionContext } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { YjsCollabProvider } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import {
  clearPendingCanvasAddition,
  peekPendingCanvasAddition,
  setPendingCanvasAddition,
} from '@/store/canvas/pendingProblemDrop';
import { IdeaBoardSurface } from './IdeaBoardSurface';
import { getBoardMode, type BoardModeId } from './boardModeRegistry';
import { IDEA_NOTE_LIMIT, addIdeaNote, addIdeaSection, readIdeaBoard } from './ideaBoardDocument';
import { addIdeaPage, moveToIdeaPage } from './ideaBoardPages';
import { setBoardAppearance } from './ideaBoardAppearance';
import { encodeBoardShare } from './ideaBoardShare';
import {
  pushNoteToBoard,
  pushNotesToBoard,
  pushQuestionToBoard,
  PUSH_NOTES_EVENT,
  didToolCardsLand,
  writeToolCardsDrag,
  type PushNoteDetail,
} from './boardPushEvents';
import { LOCAL_IDEA_BOARD_SAVE_EVENT } from './localIdeaBoardDoc';
import { BOARD_FULL_NOTICE } from './boardCapNotices';
import { PRIVATE_LAYER_SAVE_EVENT } from './ideaBoardPrivateLayer';
import { REVEAL_INTERVIEW_PANEL_EVENT } from './ideaInterviewPanels';

const liveRoom = vi.hoisted(() => ({ room: null as string | null }));
const mockCollab = () => ({
  self: { id: 'host-1', name: 'Host' },
  players: [],
  spectators: [],
  patchInterviewRuntime: vi.fn(),
  session: {
    kind: liveRoom.room ? 'interview' : 'solo',
    boardTitle: 'Interview plan',
    boardPurpose: liveRoom.room ? 'interview' : 'study',
  },
  room: liveRoom.room,
  isHost: !!liveRoom.room,
  isCollaborating: !!liveRoom.room,
  status: 'open',
});
vi.mock('@/surfaces/collaboration/collab/canvasCollabContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/collaboration/collab/canvasCollabContext')>()),
  useCanvasCollabOptional: () => (liveRoom.room ? mockCollab() : null),
}));
vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => mockCollab(),
  useCanvasPresence: () => ({ peers: [] }),
}));
vi.mock('@/surfaces/collaboration/collab/useInterviewInviteUrl', () => ({
  useInterviewInviteUrl: () => null,
}));
vi.mock('@/surfaces/learning/sync/useProblemBrief', () => ({
  useProblemBrief: () => ({ brief: null, retry: () => {} }),
}));
vi.mock('@/surfaces/learning/panels/problem/problemStudioMemory', () => ({
  useProblemStudioMemory: () => ({ memory: undefined, isCovered: false, isLoading: false }),
  enrichProblemBriefWithMemory: (brief: unknown) => brief,
}));
vi.mock('@/content/catalogStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/content/catalogStore')>();
  const twoSum = {
    id: 'two-sum',
    title: 'Two Sum',
    kind: 'problem',
    tags: ['array'],
    difficulty: 'Easy',
    summary: 'Find two numbers',
  };
  const catalog = {
    items: [twoSum],
    getItem: (id: string) => (id === 'two-sum' ? twoSum : undefined),
    getTopic: () => undefined,
    getCourse: () => undefined,
  };
  return {
    ...actual,
    subscribeCatalog: () => () => {},
    useLiveCatalog: () => catalog,
    getLiveCatalog: () => catalog,
    useCatalogItem: (id?: string) => catalog.getItem(id ?? ''),
  };
});

type SurfaceProps = Partial<Parameters<typeof IdeaBoardSurface>[0]>;

let runtime: AppRuntime;

beforeEach(() => {
  runtime = createTestRuntime();
});

function board(doc: Y.Doc, props: SurfaceProps = {}) {
  return (
    <RuntimeProvider runtime={runtime}>
      <YjsCollabProvider
        value={{
          doc,
          synced: true,
          mode: 'transport',
          status: 'connected',
          retry: vi.fn(),
          mirrorSnapshots: vi.fn(),
          writeGraph: vi.fn(),
        }}
      >
        <IdeaBoardSurface canEdit {...props} />
      </YjsCollabProvider>
    </RuntimeProvider>
  );
}

const card = (id: string) => document.querySelector(`[data-note-id="${id}"]`) as HTMLElement;
const notice = () => document.querySelector('.idea-board__notice')?.textContent ?? '';
const go = (url: string) => window.history.replaceState(null, '', url);

afterEach(() => {
  liveRoom.room = null;
  go('/');
  clearPendingCanvasAddition();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe('ideas board intake', () => {
  it('selects the card a ?card= link names and drops the parameter', async () => {
    const doc = new Y.Doc();
    addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'First' });
    const second = addIdeaNote(doc, { x: 400, y: 0 }, 'Host', null, { title: 'Second' })!;
    go(`/board?card=${second}&tab=ideas`);
    render(board(doc));
    await waitFor(() => expect(card(second).getAttribute('data-selected')).toBe('true'));
    expect(window.location.search).toBe('?tab=ideas');
  });

  it('drops a ?card= link to a card the board no longer has, and says so', async () => {
    const doc = new Y.Doc();
    addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'First' });
    go('/board?card=deleted-card&tab=ideas');
    render(board(doc));
    await waitFor(() => expect(window.location.search).toBe('?tab=ideas'));
    expect(notice()).toBe('That card is no longer on this board');
  });

  it('turns to the page a ?card= link names before selecting the card', async () => {
    const doc = new Y.Doc();
    addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'On page one' });
    const page = addIdeaPage(doc, 'Later')!;
    const later = addIdeaNote(doc, { x: 300, y: 0 }, 'Host', null, { title: 'On page two' })!;
    moveToIdeaPage(doc, { notes: [later] }, page);
    go(`/board?card=${later}`);
    render(board(doc));
    const tabs = screen.getByRole('tablist', { name: 'Board pages' });
    await waitFor(() =>
      expect(within(tabs).getByRole('tab', { name: /Later/ }).getAttribute('aria-selected')).toBe(
        'true',
      ),
    );
    await waitFor(() => expect(card(later).getAttribute('data-selected')).toBe('true'));
    expect(window.location.search).toBe('');
  });

  it('offers a #board= share link and adds it only when accepted', async () => {
    const source = new Y.Doc();
    addIdeaNote(source, { x: 0, y: 0 }, 'Host', null, { title: 'Shared one' });
    addIdeaNote(source, { x: 300, y: 0 }, 'Host', null, { title: 'Shared two' });
    const encoded = await encodeBoardShare(readIdeaBoard(source), { title: 'Team plan' });
    go(`/board#board=${encoded}`);
    const doc = new Y.Doc();
    render(board(doc));
    const offer = await screen.findByRole('alertdialog', { name: 'Shared board' });
    expect(offer.textContent).toContain('“Team plan”');
    expect(offer.textContent).toContain('2 cards');
    expect(window.location.hash).not.toContain('board=');
    expect(readIdeaBoard(doc).notes).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Add it' }));
    expect(
      readIdeaBoard(doc)
        .notes.map((note) => note.title)
        .sort(),
    ).toEqual(['Shared one', 'Shared two']);
    expect(notice()).toBe('Added the shared board — 2 cards');
    expect(screen.queryByRole('alertdialog', { name: 'Shared board' })).toBeNull();
  });

  it('says when a share link cannot be read, and dismissing writes nothing', async () => {
    go('/board#board=b1j.not-a-board');
    render(board(new Y.Doc()));
    await waitFor(() => expect(notice()).toBe('That share link could not be read'));
    expect(screen.queryByRole('alertdialog', { name: 'Shared board' })).toBeNull();
  });

  it('places a pending canvas bundle as a section with its problem and palace', () => {
    setPendingCanvasAddition({ kind: 'bundle', id: 'two-sum' });
    const doc = new Y.Doc();
    render(board(doc));
    const snapshot = readIdeaBoard(doc);
    expect(snapshot.sections).toHaveLength(1);
    expect(snapshot.sections[0]).toMatchObject({ title: 'Two Sum', color: 'sky' });
    expect(snapshot.notes.map((note) => [note.kind, note.title, note.sectionId]).sort()).toEqual([
      ['problem', 'Two Sum', snapshot.sections[0]!.id],
      ['room', 'Two Sum Palace', snapshot.sections[0]!.id],
    ]);
    expect(peekPendingCanvasAddition()).toBeNull();
  });

  it('says so instead of leaving an empty frame when a bundle finds the board full', () => {
    const doc = new Y.Doc();
    doc.transact(() => {
      for (let index = 0; index < IDEA_NOTE_LIMIT - 1; index += 1)
        addIdeaNote(doc, { x: (index % 30) * 320, y: Math.floor(index / 30) * 220 }, 'Host');
    });
    setPendingCanvasAddition({ kind: 'bundle', id: 'two-sum' });
    render(board(doc));
    expect(readIdeaBoard(doc).sections).toHaveLength(0);
    expect(readIdeaBoard(doc).notes).toHaveLength(IDEA_NOTE_LIMIT - 1);
    expect(notice()).toBe(
      `Not enough room for 2 cards: the board takes 1 more (up to ${IDEA_NOTE_LIMIT})`,
    );
    // Refused, not lost: it waits for room.
    expect(peekPendingCanvasAddition()).toMatchObject({ kind: 'bundle', id: 'two-sum' });
  });

  it('keeps a pinned problem the full board refused, to place once there is room', () => {
    const doc = new Y.Doc();
    doc.transact(() => {
      for (let index = 0; index < IDEA_NOTE_LIMIT; index += 1)
        addIdeaNote(doc, { x: (index % 30) * 320, y: Math.floor(index / 30) * 220 }, 'Host');
    });
    setPendingCanvasAddition({ kind: 'problem', id: 'two-sum' });
    render(board(doc));
    expect(readIdeaBoard(doc).notes).toHaveLength(IDEA_NOTE_LIMIT);
    expect(peekPendingCanvasAddition()).toMatchObject({ kind: 'problem', id: 'two-sum' });
  });

  it('names a full board once when a library card cannot be added', async () => {
    const doc = new Y.Doc();
    doc.transact(() => {
      for (let index = 0; index < IDEA_NOTE_LIMIT; index += 1)
        addIdeaNote(doc, { x: (index % 30) * 320, y: Math.floor(index / 30) * 220 }, 'Host');
    });
    render(board(doc));
    fireEvent.keyDown(window, { key: 'm' });
    await waitFor(() =>
      expect(document.querySelector('.idea-board__drawer-list button')).toBeTruthy(),
    );
    fireEvent.click(document.querySelector('.idea-board__drawer-list button')!);
    expect(readIdeaBoard(doc).notes).toHaveLength(IDEA_NOTE_LIMIT);
    // The precise notice stays: no vaguer "may be full" over it.
    expect(notice()).toBe(BOARD_FULL_NOTICE);
  });

  it('places a bundle sent while the board is already open', async () => {
    const doc = new Y.Doc();
    render(board(doc));
    act(() => setPendingCanvasAddition({ kind: 'bundle', id: 'two-sum' }));
    await waitFor(() => expect(readIdeaBoard(doc).sections).toHaveLength(1));
    expect(
      readIdeaBoard(doc)
        .notes.map((note) => note.kind)
        .sort(),
    ).toEqual(['problem', 'room']);
  });

  it('adds the problem a ?addProblem= link names and keeps the rest of the URL', () => {
    go('/board?addProblem=two-sum&tab=ideas#here');
    const doc = new Y.Doc();
    render(board(doc));
    expect(readIdeaBoard(doc).notes).toEqual([
      expect.objectContaining({ kind: 'problem', title: 'Two Sum', referenceId: 'two-sum' }),
    ]);
    expect(window.location.search).toBe('?tab=ideas');
    expect(window.location.hash).toBe('#here');
  });

  it('places additions set while the board is open, and none for a read-only viewer', async () => {
    const doc = new Y.Doc();
    const view = render(board(doc));
    act(() => setPendingCanvasAddition({ kind: 'problem', id: 'two-sum' }));
    await waitFor(() =>
      expect(readIdeaBoard(doc).notes).toEqual([
        expect.objectContaining({ kind: 'problem', title: 'Two Sum' }),
      ]),
    );
    view.unmount();
    setPendingCanvasAddition({ kind: 'problem', id: 'two-sum' });
    const readOnly = new Y.Doc();
    render(board(readOnly, { canEdit: false }));
    expect(readIdeaBoard(readOnly).notes).toHaveLength(0);
  });

  it('shows save failures from the local board and the private layer', () => {
    render(board(new Y.Doc()));
    act(() => {
      window.dispatchEvent(
        new CustomEvent(LOCAL_IDEA_BOARD_SAVE_EVENT, { detail: 'Browser storage is full' }),
      );
    });
    expect(notice()).toBe('Browser storage is full');
    act(() => {
      window.dispatchEvent(
        new CustomEvent(PRIVATE_LAYER_SAVE_EVENT, { detail: 'Private cards are not saving' }),
      );
    });
    expect(notice()).toBe('Private cards are not saving');
    // A recovered save (no error) leaves the notice alone.
    act(() => {
      window.dispatchEvent(new CustomEvent(LOCAL_IDEA_BOARD_SAVE_EVENT, { detail: null }));
    });
    expect(notice()).toBe('Private cards are not saving');
  });

  it('ignores a notes push without a notes list instead of throwing', () => {
    const doc = new Y.Doc();
    render(board(doc));
    const errors: unknown[] = [];
    const onError = (event: ErrorEvent) => errors.push(event.error);
    window.addEventListener('error', onError);
    try {
      act(() => {
        window.dispatchEvent(new CustomEvent(PUSH_NOTES_EVENT, { detail: {} }));
        window.dispatchEvent(new CustomEvent(PUSH_NOTES_EVENT));
      });
    } finally {
      window.removeEventListener('error', onError);
    }
    expect(errors).toEqual([]);
    expect(readIdeaBoard(doc).notes).toHaveLength(0);
  });

  it('places pushed questions and notes and reports how many landed', () => {
    const doc = new Y.Doc();
    render(board(doc));
    let added = 0;
    act(() => {
      added = pushQuestionToBoard('How would you scale it?', 'Design');
    });
    expect(added).toBe(1);
    act(() => {
      added = pushNoteToBoard({ body: 'Candidate asked about limits' });
    });
    expect(added).toBe(1);
    act(() => {
      added = pushNotesToBoard([
        { title: 'One', body: 'First point', kind: 'question', color: 'mint', tags: ['x'] },
        { title: 'Skipped', body: '' },
        { title: 'Two', body: 'Second point' },
      ]);
    });
    expect(added).toBe(2);
    const notes = readIdeaBoard(doc).notes;
    expect(notes.find((note) => note.body === 'How would you scale it?')).toMatchObject({
      kind: 'question',
      title: 'Question · Design',
      color: 'sky',
    });
    expect(notes.find((note) => note.body === 'Candidate asked about limits')).toMatchObject({
      kind: 'idea',
      title: 'Session note',
      color: 'sun',
    });
    const one = notes.find((note) => note.title === 'One')!;
    const two = notes.find((note) => note.title === 'Two')!;
    expect(one).toMatchObject({ kind: 'question', color: 'mint', tags: ['x'] });
    expect(notes.some((note) => note.title === 'Skipped')).toBe(false);
    // A batch lands selected as a group, every card of it.
    expect(card(one.id).getAttribute('data-selected')).toBe('true');
    expect(card(two.id).getAttribute('data-selected')).toBe('true');
    act(() => {
      added = pushQuestionToBoard('');
    });
    expect(added).toBe(0);
  });

  it('shares only a complete set on the confirmed live board, once', () => {
    liveRoom.room = 'room-a';
    const doc = new Y.Doc();
    render(board(doc));
    const prompts = '1. How would you scale it?\n\n2. What could fail?';
    act(() => {
      expect(pushQuestionSetToBoard('room-b', prompts)).toBe('blocked');
      expect(pushQuestionSetToBoard('room-a', 'x'.repeat(4001))).toBe('blocked');
      expect(pushQuestionSetToBoard('room-a', prompts)).toBe('added');
    });
    act(() => {
      expect(pushQuestionSetToBoard('room-a', prompts)).toBe('duplicate');
    });
    expect(readIdeaBoard(doc).notes).toMatchObject([{ kind: 'question', body: prompts }]);
  });

  it('drops dragged tool items where they land, or wires them to the card under them', () => {
    const doc = new Y.Doc();
    const target = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'Code' })!;
    const section = addIdeaSection(doc, { x: 3000, y: 0 })!;
    render(board(doc));
    const stage = screen.getByLabelText('Board canvas');
    const world = document.querySelector<HTMLElement>('.idea-board__world')!;
    const [, vx, vy, zoom] = /translate\(([-\d.]+)px, ([-\d.]+)px\) scale\(([-\d.]+)\)/
      .exec(world.style.transform)!
      .map(Number);
    const drop = (x: number, y: number, cards: PushNoteDetail[]) => {
      const values = new Map<string, string>();
      const dataTransfer = {
        get types() {
          return [...values.keys()];
        },
        setData: (type: string, value: string) => void values.set(type, value),
        getData: (type: string) => values.get(type) ?? '',
        files: [],
      } as unknown as DataTransfer;
      writeToolCardsDrag(dataTransfer, cards);
      // happy-dom's drag events take no pointer position: set it on the event.
      const event = createEvent.drop(stage, { dataTransfer });
      Object.defineProperty(event, 'clientX', { value: x * zoom! + vx! });
      Object.defineProperty(event, 'clientY', { value: y * zoom! + vy! });
      fireEvent(stage, event);
    };

    // On the canvas: centred where it fell, the camera left alone.
    drop(2000, 1500, [{ title: 'Poll', body: 'Ship it?', color: 'sky' }]);
    const poll = readIdeaBoard(doc).notes.find((note) => note.body === 'Ship it?')!;
    expect(poll).toMatchObject({ title: 'Poll', color: 'sky' });
    expect(Math.abs(poll.x - 2000)).toBeLessThan(400);
    expect(Math.abs(poll.y - 1500)).toBeLessThan(400);
    expect(world.style.transform).toContain(`translate(${vx}px, ${vy}px)`);
    // The drag source learns its cards landed (a dragged question logs its beat).
    expect(didToolCardsLand(runtime)).toBe(true);

    // On a card: beside it, connected from it.
    drop(20, 20, [{ body: 'Ask about limits', kind: 'question' }]);
    const after = readIdeaBoard(doc);
    const asked = after.notes.find((note) => note.body === 'Ask about limits')!;
    expect(asked.kind).toBe('question');
    expect(after.links.some((link) => link.source === target && link.target === asked.id)).toBe(
      true,
    );
    expect(notice()).toContain('Connected 1 card to “Code”');

    // Into a section: inside it, and part of it.
    drop(3300, 200, [{ body: 'Edge cases', kind: 'idea' }]);
    const edge = readIdeaBoard(doc).notes.find((note) => note.body === 'Edge cases')!;
    expect(edge.sectionId).toBe(section);
    expect(edge.x).toBeGreaterThanOrEqual(3000);
    expect(edge.x + 10).toBeLessThan(3660);
  });

  it('offers one whole-problem import on an empty board, only to editors', () => {
    const doc = new Y.Doc();
    const { unmount } = render(board(doc));
    for (const kind of ['idea', 'question', 'code', 'sketch']) {
      expect(screen.getByRole('button', { name: `Add ${kind} card` })).toBeTruthy();
    }
    fireEvent.click(screen.getByRole('button', { name: 'Import a problem' }));
    expect(screen.getByLabelText('Learning library')).toBeTruthy();
    unmount();
    const editable = render(board(doc));
    fireEvent.click(screen.getByRole('button', { name: 'Add idea card' }));
    expect(readIdeaBoard(doc).notes).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Add idea card' })).toBeNull();
    editable.unmount();
    render(board(new Y.Doc(), { canEdit: false }));
    expect(screen.queryByRole('button', { name: 'Import a problem' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add idea card' })).toBeNull();
  });

  it.each([
    ['interview', 'Set up an interview', 'Import a problem'],
    ['retro', 'Start a retrospective', 'Choose a layout'],
    ['study', 'Study together', 'Import a problem'],
    ['workshop', 'Shape ideas together', 'Choose a layout'],
    ['freeform', 'Make this space yours', 'Add a note'],
  ] as const)('shows the %s welcome and next action', async (mode, title, action) => {
    const doc = new Y.Doc();
    render(board(doc, { mode: getBoardMode(mode as BoardModeId) }));
    expect(screen.getByRole('heading', { name: title })).toBeTruthy();
    expect(screen.getByRole('button', { name: action })).toBeTruthy();
    if (action === 'Choose a layout') {
      fireEvent.click(screen.getByRole('button', { name: action }));
      expect(
        await screen.findByRole('dialog', { name: 'Templates' }, { timeout: 20_000 }),
      ).toBeTruthy();
    } else if (action === 'Add a note') {
      fireEvent.click(screen.getByRole('button', { name: action }));
      expect(readIdeaBoard(doc).notes).toHaveLength(1);
      expect(screen.queryByRole('button', { name: 'Add idea card' })).toBeNull();
    }
  });

  it('names a teammate at the corner of the card they have selected', () => {
    const doc = new Y.Doc();
    const card = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'Code' })!;
    const other = addIdeaNote(doc, { x: 400, y: 0 }, 'Host', null, { title: 'Plan' })!;
    render(
      <CanvasPeerSelectionContext.Provider
        value={[
          { id: 'p2', name: 'Maya Patel', color: '#3b82f6', selection: [card] },
          { id: 'p3', name: 'Henry', color: '#a855f7', selection: [card] },
        ]}
      >
        {board(doc)}
      </CanvasPeerSelectionContext.Provider>,
    );
    const tag = (id: string) =>
      document.querySelector(`[data-note-id="${id}"] .idea-node__peer-tag`)?.textContent;
    expect(tag(card)).toBe('Maya Patel+1');
    expect(tag(other)).toBeUndefined();
  });

  it('draws the Space background in place of the dot grid', () => {
    setBoardAppearance({ background: 'space' });
    try {
      render(board(new Y.Doc()));
      expect(document.querySelector('.idea-board__space')).not.toBeNull();
      expect(document.querySelector('.idea-board__grid')).toBeNull();
    } finally {
      setBoardAppearance({ background: 'dots' });
    }
  });

  it('adds nothing a read-only viewer is pushed', () => {
    const doc = new Y.Doc();
    render(board(doc, { canEdit: false }));
    let added = -1;
    act(() => {
      added = pushNoteToBoard({ body: 'Nope' });
    });
    expect(added).toBe(0);
    expect(readIdeaBoard(doc).notes).toHaveLength(0);
  });

  it('opens a requested interview panel in the dock when the board has no card for it', () => {
    render(board(new Y.Doc()));
    act(() => {
      window.dispatchEvent(
        new CustomEvent(REVEAL_INTERVIEW_PANEL_EVENT, { detail: { panel: 'setup' } }),
      );
    });
    expect(notice()).toBe('Opened Interview setup in the dock below');
    act(() => {
      window.dispatchEvent(
        new CustomEvent('studio-focus-prep', { detail: { kind: 'prep-agenda' } }),
      );
    });
    expect(notice()).toBe('Opened Interview plan in the dock below');
  });

  it('only frames the board for reveal-only requests and hidden interview tools', () => {
    const { rerender } = render(board(new Y.Doc()));
    act(() => {
      window.dispatchEvent(
        new CustomEvent(REVEAL_INTERVIEW_PANEL_EVENT, { detail: { panel: 'setup', add: false } }),
      );
      window.dispatchEvent(
        new CustomEvent(REVEAL_INTERVIEW_PANEL_EVENT, { detail: { panel: 'no-such-panel' } }),
      );
    });
    expect(notice()).toBe('');
    rerender(board(new Y.Doc(), { hideInterviewTools: true }));
    act(() => {
      window.dispatchEvent(
        new CustomEvent(REVEAL_INTERVIEW_PANEL_EVENT, { detail: { panel: 'setup' } }),
      );
    });
    expect(notice()).toBe('');
  });

  it('holds a panel request made while the board is hidden until it is shown', async () => {
    const doc = new Y.Doc();
    const { rerender } = render(board(doc, { active: false }));
    act(() => {
      window.dispatchEvent(
        new CustomEvent(REVEAL_INTERVIEW_PANEL_EVENT, { detail: { panel: 'setup' } }),
      );
    });
    expect(notice()).toBe('');
    rerender(board(doc, { active: true }));
    await waitFor(() => expect(notice()).toBe('Opened Interview setup in the dock below'));
  });

  it('selects the card a timeline beat names', () => {
    const doc = new Y.Doc();
    const first = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'First' })!;
    const second = addIdeaNote(doc, { x: 400, y: 0 }, 'Host', null, { title: 'Second' })!;
    render(board(doc));
    act(() => {
      window.dispatchEvent(new CustomEvent('studio-jump-beat', { detail: { panelId: second } }));
    });
    expect(card(second).getAttribute('data-selected')).toBe('true');
    expect(card(first).hasAttribute('data-selected')).toBe(false);
    act(() => {
      window.dispatchEvent(new CustomEvent('studio-jump-beat', { detail: { panelId: 'gone' } }));
    });
    expect(card(second).getAttribute('data-selected')).toBe('true');
  });

  it('seeds a new board with its template once, as no undo step', () => {
    const doc = new Y.Doc();
    const view = render(board(doc, { seedTemplate: 'problem-solving' }));
    expect(
      readIdeaBoard(doc)
        .sections.map((section) => section.title)
        .sort(),
    ).toEqual(['Code', 'Plan', 'Test', 'Understand']);
    expect(readIdeaBoard(doc).notes).toHaveLength(7);
    expect(window.localStorage.getItem('linear-pad:idea-board-seeded:solo:problem-solving')).toBe(
      '1',
    );
    expect((screen.getByRole('button', { name: 'Undo' }) as HTMLButtonElement).disabled).toBe(true);
    view.unmount();
    // Seeded once: a later board with the same template starts empty.
    const later = new Y.Doc();
    render(board(later, { seedTemplate: 'problem-solving' }));
    expect(readIdeaBoard(later).notes).toHaveLength(0);
  });

  it('does not seed a board someone is about to join a room from', () => {
    go('/board?room=ABC123');
    const doc = new Y.Doc();
    render(board(doc, { seedTemplate: 'problem-solving' }));
    expect(readIdeaBoard(doc).notes).toHaveLength(0);
    expect(window.localStorage.getItem('linear-pad:idea-board-seeded:solo:problem-solving')).toBe(
      null,
    );
  });
});
