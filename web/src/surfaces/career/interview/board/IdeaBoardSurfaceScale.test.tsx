/** @vitest-environment happy-dom */
import { Profiler } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import * as Y from 'yjs';
import { YjsCollabProvider } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import { IdeaBoardSurface } from './IdeaBoardSurface';
import { addIdeaLink, addIdeaNote, readIdeaBoard, updateIdeaNote } from './ideaBoardDocument';

// A card's content renders its shape first: counting shapes counts content renders.
const counts = vi.hoisted(() => ({ content: 0, commits: 0 }));
vi.mock('./IdeaNoteShape', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./IdeaNoteShape')>();
  return {
    ...actual,
    IdeaNoteShape: (props: Parameters<typeof actual.IdeaNoteShape>[0]) => {
      counts.content++;
      return actual.IdeaNoteShape(props);
    },
  };
});
vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    self: { id: 'host-1', name: 'Host' },
    players: [],
    session: { boardTitle: 'Scale', boardPurpose: 'study' },
    isHost: false,
  }),
  useCanvasPresence: () => ({ peers: [] }),
}));
vi.mock('@/surfaces/collaboration/collab/useInterviewInviteUrl', () => ({
  useInterviewInviteUrl: () => null,
}));
vi.mock('@/content/catalogStore', () => ({
  subscribeCatalog: () => () => {},
  isLiveCatalogReady: () => true,
  useLiveCatalog: () => ({ items: [], getItem: () => undefined }),
  getLiveCatalog: () => ({ items: [], getItem: () => undefined }),
}));

const COLUMNS = 25;

/** `count` cards in a 260 × 200 grid from the origin, every other pair linked. */
function gridBoard(count: number) {
  const doc = new Y.Doc();
  const notes: { id: string; x: number; y: number }[] = [];
  doc.transact(() => {
    for (let i = 0; i < count; i++) {
      const at = { x: (i % COLUMNS) * 260, y: Math.floor(i / COLUMNS) * 200 };
      notes.push({ id: addIdeaNote(doc, at, 'Host', null, { title: `Card ${i}` })!, ...at });
    }
    for (let i = 0; i + 1 < Math.min(count, 400); i += 2)
      addIdeaLink(doc, notes[i]!.id, notes[i + 1]!.id);
  });
  return { doc, notes };
}

function renderBoard(doc: Y.Doc) {
  return render(
    <Profiler
      id="board"
      onRender={() => {
        counts.commits++;
      }}
    >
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
    </Profiler>,
  );
}

const card = (id: string) => document.querySelector<HTMLElement>(`[data-note-id="${id}"]`);
const mounted = () => document.querySelectorAll('[data-note-id]').length;
const stage = () => document.querySelector('.idea-board__stage') as HTMLElement;
const frame = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));
const reset = () => {
  counts.content = 0;
  counts.commits = 0;
};
let pointer = 1;

/** Press `from`, move `frames` times (one animation frame each), release. */
async function drag(from: HTMLElement, frames: number) {
  const pointerId = ++pointer;
  fireEvent.pointerDown(from, { button: 0, pointerId, clientX: 300, clientY: 300 });
  for (let i = 1; i <= frames; i++) {
    fireEvent.pointerMove(window, { pointerId, clientX: 300 + i * 5, clientY: 300 + i * 3 });
    await frame();
  }
  fireEvent.pointerUp(window, { pointerId, clientX: 300 + frames * 5, clientY: 300 + frames * 3 });
  await frame();
}

/** The cards near the opening view (it shows world 0…830 × 0…510 here). */
const nearOrigin = (notes: { id: string; x: number; y: number }[]) =>
  notes.filter((note) => note.x <= 1300 && note.y <= 800).map((note) => note.id);

afterEach(() => window.localStorage.clear());

describe('ideas board at scale', () => {
  it('mounts only the cards near the view on a big board, every card on a small one', async () => {
    const big = gridBoard(500);
    const view = renderBoard(big.doc);
    await frame();
    expect(mounted()).toBeGreaterThan(10);
    expect(mounted()).toBeLessThan(120);
    expect(document.querySelector('.idea-board__count')?.textContent).toContain('500 cards');
    view.unmount();

    // Spread far apart, yet a small board keeps every card mounted.
    const doc = new Y.Doc();
    for (let i = 0; i < 20; i++) addIdeaNote(doc, { x: i * 900, y: i * 700 }, 'Host');
    renderBoard(doc);
    await frame();
    expect(mounted()).toBe(20);
  });

  it('mounts the cards a pan brings near, and a far card once it is selected', async () => {
    const { doc, notes } = gridBoard(500);
    renderBoard(doc);
    await frame();
    const far = notes.find((note) => note.x === 260 * 12 && note.y === 0)!;
    expect(card(far.id)).toBeNull();
    // Pan the board 2,600 px to the left: the cards out there come in.
    const pointerId = ++pointer;
    fireEvent.pointerDown(stage(), { button: 0, pointerId, clientX: 2700, clientY: 10 });
    fireEvent.pointerMove(window, { pointerId, clientX: 100, clientY: 10 });
    fireEvent.pointerUp(window, { pointerId, clientX: 100, clientY: 10 });
    await frame();
    expect(card(far.id)).not.toBeNull();
    // …and the ones left far behind unmount.
    expect(card(notes[0]!.id)).toBeNull();
    // Found by search, a card at the far end of the board mounts selected.
    const last = notes[notes.length - 1]!;
    expect(card(last.id)).toBeNull();
    const search = document.querySelector<HTMLInputElement>('.idea-board__search input')!;
    fireEvent.change(search, { target: { value: 'Card 499' } });
    fireEvent.keyDown(search, { key: 'Enter' });
    await frame();
    expect(card(last.id)?.getAttribute('data-selected')).toBe('true');
  });

  it('redraws a dragged card from its shell, once per frame', async () => {
    const { doc, notes } = gridBoard(500);
    renderBoard(doc);
    await frame();
    const id = nearOrigin(notes)[7]!;
    const before = readIdeaBoard(doc).notes.find((note) => note.id === id)!;
    reset();
    await drag(card(id)!, 20);
    // One board render per frame (snap guides and overlap marks ride the same
    // frame), and the card's content renders only for the committed move.
    expect(counts.commits).toBeLessThanOrEqual(24);
    expect(counts.content).toBeLessThanOrEqual(2);
    const after = readIdeaBoard(doc).notes.find((note) => note.id === id)!;
    expect(after.x).not.toBe(before.x);
  });

  it('moves a selected group without re-rendering every card on every frame', async () => {
    const { doc, notes } = gridBoard(500);
    renderBoard(doc);
    await frame();
    const group = nearOrigin(notes);
    fireEvent.click(card(group[0]!)!);
    for (const id of group.slice(1)) fireEvent.click(card(id)!, { shiftKey: true });
    await frame();
    reset();
    await drag(card(group[5]!)!, 20);
    // Each moved card's content renders once, for the committed move.
    expect(counts.content).toBeLessThanOrEqual(group.length + 5);
    expect(counts.commits).toBeLessThanOrEqual(26);
  });

  it('re-renders only the card being typed in', async () => {
    const { doc, notes } = gridBoard(500);
    renderBoard(doc);
    await frame();
    const id = nearOrigin(notes)[3]!;
    reset();
    for (let i = 1; i <= 10; i++)
      act(() => updateIdeaNote(doc, id, { title: `Typed ${'x'.repeat(i)}` }));
    expect(counts.content).toBe(10);
    expect(card(id)?.textContent).toContain('Typed xxxxxxxxxx');
  });

  it('flips search highlights without re-rendering card bodies', async () => {
    const { doc } = gridBoard(500);
    renderBoard(doc);
    await frame();
    const search = document.querySelector<HTMLInputElement>('.idea-board__search input')!;
    reset();
    for (const text of ['C', 'Ca', 'Card', 'Card 1'])
      fireEvent.change(search, { target: { value: text } });
    expect(counts.content).toBe(0);
    expect(document.querySelectorAll('[data-note-id][data-dimmed]').length).toBeGreaterThan(0);
  });
});
