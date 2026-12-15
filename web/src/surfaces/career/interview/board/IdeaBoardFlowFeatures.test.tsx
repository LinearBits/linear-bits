/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as Y from 'yjs';
import { YjsCollabProvider } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import {
  CanvasCollabContext,
  type CanvasCollabApi,
} from '@/surfaces/collaboration/collab/canvasCollabContext';
import { IdeaBoardSurface } from './IdeaBoardSurface';
import {
  addIdeaLink,
  addIdeaNote,
  addIdeaSection,
  readIdeaBoard,
  setIdeaNoteMeta,
  styleIdeaLink,
} from './ideaBoardDocument';
import { LOCK_META_KEY } from './ideaBoardNavigation';

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    self: { id: 'host-1', name: 'Host' },
    players: [],
    session: { boardTitle: 'Interview plan', boardPurpose: 'study' },
    isHost: false,
    broadcastPing: vi.fn(),
  }),
  useCanvasPresence: () => ({ peers: [] }),
}));
vi.mock('@/surfaces/collaboration/collab/useInterviewInviteUrl', () => ({
  useInterviewInviteUrl: () => null,
}));
vi.mock('@/content/catalogStore', () => ({
  subscribeCatalog: () => () => {},
  useLiveCatalog: () => ({ items: [], getItem: () => undefined }),
}));

/** The stage sits at the origin in happy-dom and the board opens at (70, 90) × 1. */
const screenAt = (x: number, y: number) => ({ clientX: 70 + x, clientY: 90 + y });
let pointer = 10;

function drag(
  from: Element,
  start: { x: number; y: number },
  path: { x: number; y: number }[],
  init: Partial<PointerEventInit> = {},
) {
  const pointerId = ++pointer;
  fireEvent.pointerDown(from, { button: 0, pointerId, ...screenAt(start.x, start.y), ...init });
  for (const point of path)
    fireEvent.pointerMove(window, { pointerId, ...screenAt(point.x, point.y), ...init });
  const end = path[path.length - 1] ?? start;
  fireEvent.pointerUp(window, { pointerId, ...screenAt(end.x, end.y), ...init });
}

function renderBoard(doc: Y.Doc) {
  return render(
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
      <IdeaBoardSurface canEdit />
    </YjsCollabProvider>,
  );
}

function seed() {
  const doc = new Y.Doc();
  const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'A' })!;
  const b = addIdeaNote(doc, { x: 500, y: 0 }, 'Host', null, { title: 'B' })!;
  const c = addIdeaNote(doc, { x: 0, y: 500 }, 'Host', null, { title: 'C' })!;
  return { doc, a, b, c };
}

const card = (id: string) => document.querySelector(`[data-note-id="${id}"]`) as HTMLElement;
const stage = () => document.querySelector('.idea-board__stage') as HTMLElement;
const linkHit = (id: string) =>
  document.querySelector(`path.idea-board__link-hit[data-link-id="${id}"]`) as SVGPathElement;

describe('ideas board flow features', () => {
  it('drags a link out of a handle onto a card, and onto empty canvas for a new linked card', async () => {
    const { doc, a, b, c } = seed();
    renderBoard(doc);
    const handle = card(a).querySelector('[data-side="right"]')!;
    drag(handle, { x: 280, y: 92 }, [
      { x: 400, y: 92 },
      { x: 600, y: 90 },
    ]);
    expect(readIdeaBoard(doc).links).toMatchObject([{ source: a, target: b }]);

    // Released over nothing: a fresh card appears there, already connected.
    drag(card(b).querySelector('[data-side="bottom"]')!, { x: 640, y: 184 }, [
      { x: 700, y: 500 },
      { x: 900, y: 900 },
    ]);
    // Released over nothing: a radial menu asks what to create there (Strudel Flow).
    // The click right after a drag is swallowed for one tick.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    const radial = screen.getByRole('menu', { name: 'Connect to' });
    fireEvent.click(within(radial).getByRole('menuitem', { name: /^Basics \(/ }));
    fireEvent.click(
      within(within(radial).getByRole('group', { name: 'Basics' })).getByRole('menuitem', {
        name: 'Idea',
      }),
    );
    const board = readIdeaBoard(doc);
    expect(board.notes).toHaveLength(4);
    const created = board.notes.find((note) => ![a, b, c].includes(note.id))!;
    expect(created).toMatchObject({ x: 900 - 120, y: 900 - 74 });
    expect(board.links.some((link) => link.source === b && link.target === created.id)).toBe(true);
  });

  it('offers a commenting guest no Connect or Insert menu, whose link would be refused', async () => {
    const { doc, a, b } = seed();
    addIdeaLink(doc, a, b);
    const facts: Record<string, unknown> = {
      self: { id: 'guest-1', name: 'Guest' },
      players: [],
      spectators: [],
      isHost: false,
      isCollaborating: true,
      room: 'ROOM1',
      session: {
        kind: 'collab',
        boardTitle: 'Plan',
        interviewRuntime: { boardShare: { guestAccess: 'comment' } },
      },
    };
    const guest = new Proxy(facts, {
      get: (target, key: string) => (key in target ? target[key] : () => undefined),
    }) as unknown as CanvasCollabApi;
    render(
      <CanvasCollabContext.Provider value={guest}>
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
          <IdeaBoardSurface canEdit />
        </YjsCollabProvider>
      </CanvasCollabContext.Provider>,
    );
    // Someone else's card reads as view-only to a commenting guest: no handle to drag a link from.
    expect(card(b).querySelector('[data-side="bottom"]')).toBeNull();
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(screen.queryByRole('menu', { name: 'Connect to' })).toBeNull();
    expect(readIdeaBoard(doc).notes).toHaveLength(3);
    fireEvent.click(linkHit(readIdeaBoard(doc).links[0]!.id));
    expect(screen.queryByRole('button', { name: /^Insert a card on connection/ })).toBeNull();
  });

  it('refuses duplicate links while dragging, and Escape drops a half-drawn one', () => {
    const { doc, a, b } = seed();
    addIdeaLink(doc, a, b);
    renderBoard(doc);
    drag(card(a).querySelector('[data-side="right"]')!, { x: 280, y: 92 }, [{ x: 600, y: 90 }]);
    expect(readIdeaBoard(doc).links).toHaveLength(1);

    fireEvent.pointerDown(card(a).querySelector('[data-side="top"]')!, {
      button: 0,
      pointerId: 99,
      ...screenAt(140, 0),
    });
    fireEvent.pointerMove(window, { pointerId: 99, ...screenAt(140, -300) });
    expect(document.querySelector('.idea-board__link-preview')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(document.querySelector('.idea-board__link-preview')).toBeNull();
    fireEvent.pointerUp(window, { pointerId: 99, ...screenAt(140, -300) });
    expect(readIdeaBoard(doc).notes).toHaveLength(3);
  });

  it('styles a link from its toolbar and new links reuse the last style', () => {
    const { doc, a, b, c } = seed();
    const id = addIdeaLink(doc, a, b)!;
    renderBoard(doc);
    fireEvent.click(linkHit(id));
    const tools = screen.getByRole('toolbar', { name: 'Connection tools' });
    fireEvent.change(within(tools).getByRole('textbox', { name: 'Connection label' }), {
      target: { value: 'calls' },
    });
    fireEvent.click(within(tools).getByRole('button', { name: 'Connection properties' }));
    fireEvent.click(within(tools).getByRole('button', { name: 'Route: Rounded elbow' }));
    fireEvent.click(within(tools).getByRole('button', { name: 'Connection colour mint' }));
    fireEvent.click(within(tools).getByRole('button', { name: 'Animate flow' }));
    fireEvent.click(within(tools).getByRole('button', { name: 'Arrowheads end' }));
    fireEvent.click(within(tools).getByRole('button', { name: 'Line style solid' }));
    expect(readIdeaBoard(doc).links[0]).toMatchObject({
      label: 'calls',
      path: 'smoothstep',
      color: 'mint',
      animated: true,
      marker: 'both',
      dash: 'dashed',
    });
    expect(document.querySelector('.idea-board__link-line--animated')).toBeTruthy();
    fireEvent.click(within(tools).getByRole('button', { name: 'Reverse direction' }));
    expect(readIdeaBoard(doc).links[0]).toMatchObject({ source: b, target: a });

    drag(card(c).querySelector('[data-side="top"]')!, { x: 140, y: 500 }, [{ x: 140, y: 90 }]);
    const fresh = readIdeaBoard(doc).links.find((link) => link.source === c)!;
    expect(fresh).toMatchObject({ target: a, path: 'smoothstep', color: 'mint', animated: true });
  });

  it('reconnects a link end to another card, and deletes a link dropped on empty canvas', () => {
    const { doc, a, b, c } = seed();
    const id = addIdeaLink(doc, a, b)!;
    renderBoard(doc);
    fireEvent.click(linkHit(id));
    drag(screen.getByRole('button', { name: /Drag to reconnect the end/ }), { x: 500, y: 92 }, [
      { x: 300, y: 300 },
      { x: 140, y: 590 },
    ]);
    expect(readIdeaBoard(doc).links[0]).toMatchObject({ source: a, target: c });

    fireEvent.click(linkHit(id));
    drag(screen.getByRole('button', { name: /Drag to reconnect the start/ }), { x: 140, y: 184 }, [
      { x: 1200, y: 1200 },
    ]);
    expect(readIdeaBoard(doc).links).toHaveLength(0);
    fireEvent.keyDown(window, { key: 'z', metaKey: true });
    expect(readIdeaBoard(doc).links).toHaveLength(1);
  });

  it('rewires a link end while Connect mode is on', () => {
    const { doc, a, b, c } = seed();
    const id = addIdeaLink(doc, a, b)!;
    renderBoard(doc);
    fireEvent.keyDown(window, { key: 'c' });
    fireEvent.click(linkHit(id));
    drag(screen.getByRole('button', { name: /Drag to reconnect the end/ }), { x: 500, y: 92 }, [
      { x: 300, y: 300 },
      { x: 140, y: 590 },
    ]);
    expect(readIdeaBoard(doc).links[0]).toMatchObject({ source: a, target: c });
  });

  it('snaps a dragged card to a neighbour with helper lines', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'A' })!;
    addIdeaNote(doc, { x: 400, y: 300 }, 'Host', null, { title: 'B' });
    renderBoard(doc);
    drag(card(a), { x: 100, y: 100 }, [
      { x: 105, y: 250 },
      { x: 110, y: 397 },
    ]);
    expect(readIdeaBoard(doc).notes.find((note) => note.id === a)).toMatchObject({ x: 10, y: 300 });

    // Alt drags freely.
    drag(
      card(a),
      { x: 100, y: 400 },
      [
        { x: 100, y: 403 },
        { x: 100, y: 404 },
      ],
      { altKey: true },
    );
    expect(readIdeaBoard(doc).notes.find((note) => note.id === a)!.y).toBe(304);
  });

  it('box-selects with Shift-drag, moves the group together, then groups it into a section', async () => {
    const { doc, a, b, c } = seed();
    renderBoard(doc);
    drag(
      stage(),
      { x: -20, y: -20 },
      [
        { x: 400, y: 100 },
        { x: 800, y: 200 },
      ],
      { shiftKey: true },
    );
    const bar = screen.getByRole('toolbar', { name: 'Selection tools' });
    expect(bar.textContent).toContain('2 cards');

    drag(card(a), { x: 100, y: 100 }, [
      { x: 130, y: 120 },
      { x: 160, y: 140 },
    ]);
    const moved = readIdeaBoard(doc).notes;
    expect(moved.find((note) => note.id === a)).toMatchObject({ x: 60, y: 40 });
    expect(moved.find((note) => note.id === b)).toMatchObject({ x: 560, y: 40 });
    expect(moved.find((note) => note.id === c)).toMatchObject({ x: 0, y: 500 });
    // The click right after a drag is swallowed for one tick.
    await new Promise((resolve) => setTimeout(resolve, 0));

    fireEvent.click(
      within(screen.getByRole('toolbar', { name: 'Selection tools' })).getByText('Group'),
    );
    const board = readIdeaBoard(doc);
    expect(board.sections).toHaveLength(1);
    expect(board.notes.filter((note) => note.sectionId === board.sections[0]!.id)).toHaveLength(2);
  });

  it('selects with the lasso and erases with the eraser, undoably', () => {
    const { doc, a, b, c } = seed();
    addIdeaLink(doc, a, b);
    renderBoard(doc);
    fireEvent.click(screen.getByRole('button', { name: 'Canvas mode' }));
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Lasso select mode' }));
    drag(stage(), { x: -40, y: 460 }, [
      { x: 340, y: 460 },
      { x: 340, y: 720 },
      { x: -40, y: 720 },
      { x: -40, y: 470 },
    ]);
    expect(screen.getByRole('toolbar', { name: /Tools for note C/ })).toBeTruthy();

    // Every mode has its own tile in the dock's two-column grid.
    fireEvent.click(screen.getByRole('button', { name: 'Canvas mode' }));
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Eraser mode' }));
    drag(stage(), { x: 100, y: -50 }, [
      { x: 100, y: 50 },
      { x: 120, y: 150 },
      { x: 120, y: 260 },
    ]);
    let board = readIdeaBoard(doc);
    expect(board.notes.map((note) => note.id).sort()).toEqual([b, c].sort());
    expect(board.links).toHaveLength(0);
    fireEvent.keyDown(window, { key: 'z', metaKey: true });
    board = readIdeaBoard(doc);
    expect(board.notes).toHaveLength(3);
    expect(board.links).toHaveLength(1);
  });

  it('leaves a locked card under the eraser', () => {
    const { doc, a, b, c } = seed();
    setIdeaNoteMeta(doc, a, { [LOCK_META_KEY]: true });
    renderBoard(doc);
    fireEvent.click(screen.getByRole('button', { name: 'Canvas mode' }));
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Eraser mode' }));
    drag(stage(), { x: 100, y: -50 }, [
      { x: 100, y: 50 },
      { x: 120, y: 150 },
      { x: 120, y: 260 },
    ]);
    expect(
      readIdeaBoard(doc)
        .notes.map((note) => note.id)
        .sort(),
    ).toEqual([a, b, c].sort());
  });

  it('deleting a card in the middle of a flow bridges its neighbours', () => {
    const { doc, a, b, c } = seed();
    addIdeaLink(doc, a, b);
    addIdeaLink(doc, b, c);
    renderBoard(doc);
    fireEvent.click(card(b));
    fireEvent.keyDown(window, { key: 'Backspace' });
    expect(readIdeaBoard(doc).links).toMatchObject([{ source: a, target: c }]);
  });

  it('copies, cuts and pastes cards with their links, and pastes text as a note', () => {
    const { doc, a, b } = seed();
    addIdeaLink(doc, a, b);
    renderBoard(doc);
    let stored = '';
    const clipboardData = {
      setData: (_type: string, value: string) => {
        stored = value;
      },
      getData: () => stored,
      files: [] as File[],
    };
    const clip = (type: string) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: clipboardData });
      act(() => {
        window.dispatchEvent(event);
      });
    };
    fireEvent.click(card(a));
    fireEvent.click(card(b), { shiftKey: true });
    clip('copy');
    expect(stored).toContain('linear-pad/idea-board@1');
    clip('paste');
    let board = readIdeaBoard(doc);
    expect(board.notes).toHaveLength(5);
    expect(board.links).toHaveLength(2);

    fireEvent.keyDown(window, { key: 'Escape' });
    stored = 'Cache invalidation\nTwo hard things';
    clip('paste');
    board = readIdeaBoard(doc);
    expect(board.notes.find((note) => note.title === 'Cache invalidation')?.body).toBe(
      'Two hard things',
    );

    fireEvent.keyDown(window, { key: 'a', metaKey: true });
    clip('cut');
    expect(readIdeaBoard(doc).notes).toHaveLength(0);
  });

  it('turns text cards into flowchart shapes and simplifies cards when zoomed far out', () => {
    const { doc, a } = seed();
    renderBoard(doc);
    fireEvent.click(card(a));
    // Shape lives in the card toolbar's overflow.
    fireEvent.click(within(card(a)).getByRole('button', { name: /^More actions for/ }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Card shape' }), {
      target: { value: 'diamond' },
    });
    expect(readIdeaBoard(doc).notes.find((note) => note.id === a)!.shape).toBe('diamond');
    expect(card(a).getAttribute('data-shape')).toBe('diamond');
    expect(card(a).querySelector('.idea-board__shape path')).toBeTruthy();

    const root = screen.getByLabelText('Collaborative ideas board');
    expect(root.getAttribute('data-lod')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'View options' }));
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole('menuitem', { name: 'Zoom out' }));
    expect(root.getAttribute('data-lod')).toBe('far');
  });

  it('folds a section: members hide and their links attach to the frame', () => {
    const doc = new Y.Doc();
    const section = addIdeaSection(doc, { x: 0, y: 0 })!;
    const inside = addIdeaNote(doc, { x: 30, y: 80 }, 'Host', section, { title: 'Inside' })!;
    const outside = addIdeaNote(doc, { x: 900, y: 80 }, 'Host', null, { title: 'Outside' })!;
    const link = addIdeaLink(doc, inside, outside)!;
    styleIdeaLink(doc, link, { color: 'rose' });
    renderBoard(doc);
    fireEvent.click(screen.getByRole('button', { name: 'Collapse section New section' }));
    expect(readIdeaBoard(doc).sections[0]!.collapsed).toBe(true);
    expect(card(inside)).toBeNull();
    expect(document.querySelector('.idea-board__link[data-folded]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Expand section New section' }));
    expect(card(inside)).toBeTruthy();
  });

  it('auto-lays out linked cards and spreads overlaps', async () => {
    const doc = new Y.Doc();
    const ids = ['A', 'B', 'C'].map((title, index) =>
      addIdeaNote(doc, { x: 600 - index * 300, y: index * 20 }, 'Host', null, { title })!,
    );
    addIdeaLink(doc, ids[0]!, ids[1]!);
    addIdeaLink(doc, ids[1]!, ids[2]!);
    renderBoard(doc);
    fireEvent.click(screen.getByRole('button', { name: 'Arrange board' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Auto-layout left to right/ }));
    await waitFor(() => {
      const xs = ids.map((id) => readIdeaBoard(doc).notes.find((note) => note.id === id)!.x);
      expect(xs[0]).toBeLessThan(xs[1]!);
      expect(xs[1]).toBeLessThan(xs[2]!);
    });

    const pile = new Y.Doc();
    addIdeaNote(pile, { x: 0, y: 0 }, 'Host');
    addIdeaNote(pile, { x: 20, y: 10 }, 'Host');
    renderBoard(pile);
    const menus = screen.getAllByRole('button', { name: 'Arrange board' });
    fireEvent.click(menus[menus.length - 1]!);
    fireEvent.click(screen.getByRole('menuitem', { name: /Spread overlapping cards/ }));
    const [first, second] = readIdeaBoard(pile).notes;
    expect(
      first!.x + 240 <= second!.x ||
        second!.x + 240 <= first!.x ||
        first!.y + 148 <= second!.y ||
        second!.y + 148 <= first!.y,
    ).toBe(true);
  });

  it('spreads cards around a locked card instead of half-way into it', () => {
    const doc = new Y.Doc();
    const locked = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'Locked' })!;
    const other = addIdeaNote(doc, { x: 20, y: 10 }, 'Host', null, { title: 'Other' })!;
    setIdeaNoteMeta(doc, locked, { [LOCK_META_KEY]: true });
    renderBoard(doc);
    fireEvent.click(screen.getByRole('button', { name: 'Arrange board' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Spread overlapping cards/ }));
    const notes = readIdeaBoard(doc).notes;
    const fixed = notes.find((note) => note.id === locked)!;
    const moved = notes.find((note) => note.id === other)!;
    expect([fixed.x, fixed.y]).toEqual([0, 0]);
    expect(moved.x >= 240 || moved.y >= 148).toBe(true);
  });

  it('shows a minimap that can be hidden and brought back', () => {
    const { doc } = seed();
    renderBoard(doc);
    const map = screen.getByRole('region', { name: 'Board minimap' });
    expect(map.querySelectorAll('.idea-minimap__note')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Hide minimap' }));
    expect(screen.queryByRole('region', { name: 'Board minimap' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show minimap' }));
    expect(screen.getByRole('region', { name: 'Board minimap' })).toBeTruthy();
  });
});
