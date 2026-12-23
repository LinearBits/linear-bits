/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { menuItem } from './boardMenuTestUtils';
import * as Y from 'yjs';
import { YjsCollabProvider } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import { IdeaBoardSurface } from './IdeaBoardSurface';
import { addIdeaLink, addIdeaNote, addIdeaSection, readIdeaBoard } from './ideaBoardDocument';
import { DEFAULT_BOARD_APPEARANCE, setBoardAppearance } from './ideaBoardAppearance';

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    self: { id: 'host-1', name: 'Host' },
    players: [],
    session: { boardTitle: 'Interview plan', boardPurpose: 'study' },
    isHost: false,
  }),
  useCanvasPresence: () => ({ peers: [] }),
}));
vi.mock('@/surfaces/collaboration/collab/useInterviewInviteUrl', () => ({
  useInterviewInviteUrl: () => null,
}));
vi.mock('@/content/catalogStore', () => {
  const catalog = { items: [], getItem: () => undefined };
  return {
    subscribeCatalog: () => () => {},
    useLiveCatalog: () => catalog,
    getLiveCatalog: () => catalog,
    useCatalogItem: () => undefined,
  };
});

let runtime: AppRuntime;

beforeEach(() => {
  runtime = createTestRuntime();
});

function renderBoard(doc: Y.Doc) {
  return render(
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
        <IdeaBoardSurface canEdit />
      </YjsCollabProvider>
    </RuntimeProvider>,
  );
}

const card = (id: string) => document.querySelector(`[data-note-id="${id}"]`) as HTMLElement;
const pickRadial = (menuName: string, category: RegExp, item: string) => {
  const radial = screen.getByRole('menu', { name: menuName });
  fireEvent.click(within(radial).getByRole('menuitem', { name: category }));
  const groupName = category.source.replace(/^\^/, '').replace(/ \\\($/, '');
  fireEvent.click(
    within(within(radial).getByRole('group', { name: groupName })).getByRole('menuitem', {
      name: item,
    }),
  );
};

afterEach(() => {
  setBoardAppearance(DEFAULT_BOARD_APPEARANCE);
  localStorage.clear();
});

describe('Strudel / CARTO board features', () => {
  it('adds cards from component search', () => {
    const doc = new Y.Doc();
    renderBoard(doc);
    fireEvent.click(screen.getByRole('button', { name: 'Search components' }));
    const palette = screen.getByRole('complementary', { name: 'Components' });
    const search = within(palette).getByRole('searchbox', { name: 'Search components' });
    fireEvent.change(search, { target: { value: 'north star' } });
    // Enter adds the top result.
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(readIdeaBoard(doc).notes[0]).toMatchObject({
      kind: 'metric',
      meta: { tier: 'north-star' },
    });
  });

  it('plays the board as a flow: R starts, cards show their run state', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'Warm-up' })!;
    const b = addIdeaNote(doc, { x: 400, y: 0 }, 'Host', null, { title: 'Coding' })!;
    addIdeaLink(doc, a, b);
    renderBoard(doc);
    expect(screen.getByRole('toolbar', { name: 'Board run' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'r' });
    expect(card(a).getAttribute('data-run')).toBe('active');
    expect(card(b).getAttribute('data-run')).toBe('queued');
    expect(card(b).getAttribute('data-run-order')).toBe('2');
    expect(document.querySelector('.idea-board')?.hasAttribute('data-running')).toBe(true);
    fireEvent.keyDown(window, { key: 'r' });
    expect(document.querySelector('.idea-board')?.getAttribute('data-running')).toBe('paused');
  });

  it('skips a card in the run from its overflow menu', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'Intro' })!;
    renderBoard(doc);
    fireEvent.click(card(a));
    fireEvent.click(within(card(a)).getByRole('button', { name: /^More actions for/ }));
    fireEvent.click(menuItem(card(a), 'Skip in run'));
    expect(readIdeaBoard(doc).notes[0]!.meta.muted).toBe(true);
    expect(card(a).getAttribute('data-run')).toBe('muted');
  });

  it('inserts a step on a connection from its + button', async () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'A' })!;
    const b = addIdeaNote(doc, { x: 600, y: 0 }, 'Host', null, { title: 'B' })!;
    addIdeaLink(doc, a, b);
    renderBoard(doc);
    const link = readIdeaBoard(doc).links[0]!;
    fireEvent.pointerOver(
      document.querySelector(`path.idea-board__link-hit[data-link-id="${link.id}"]`)!,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Insert a card on connection A → B' }));
    pickRadial('Insert a step', /^Decide \(/, 'Question');
    const board = readIdeaBoard(doc);
    const inserted = board.notes.find((note) => note.id !== a && note.id !== b)!;
    expect(inserted.kind).toBe('question');
    expect(board.links.map((item) => `${item.source}>${item.target}`).sort()).toEqual(
      [`${a}>${inserted.id}`, `${inserted.id}>${b}`].sort(),
    );
    expect(board.links.some((item) => item.id === link.id)).toBe(true);
  });

  it('runs a section from its frame', () => {
    const doc = new Y.Doc();
    const section = addIdeaSection(doc, { x: 0, y: 0 })!;
    addIdeaNote(doc, { x: 30, y: 300 }, 'Host', section, { title: 'Second' });
    const first = addIdeaNote(doc, { x: 30, y: 90 }, 'Host', section, { title: 'First' })!;
    renderBoard(doc);
    fireEvent.click(document.querySelector('.idea-board__section') as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: 'Run section' }));
    expect(card(first).getAttribute('data-run')).toBe('active');
  });

  it('switches to the CARTO-style mini view from appearance', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'Join' })!;
    renderBoard(doc);
    act(() => setBoardAppearance({ density: 'mini', background: 'grid' }, runtime));
    expect(document.querySelector('.idea-board')?.getAttribute('data-background')).toBe('grid');
    expect(card(a).querySelector('.idea-node__mini')).toBeTruthy();
  });

  it('collapses the tool rail to its essentials and remembers it', () => {
    const doc = new Y.Doc();
    const view = renderBoard(doc);
    expect(screen.getByRole('button', { name: 'Canvas mode' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Collapse tool rail' }));
    fireEvent.click(screen.getByRole('button', { name: 'Canvas mode' }));
    expect(screen.getByRole('menu', { name: 'Canvas modes' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Import problem' })).toBeTruthy();
    view.unmount();
    renderBoard(new Y.Doc());
    expect(screen.getByRole('button', { name: 'Expand tool rail' })).toBeTruthy();
  });

  it('scrolls the board when a card is dragged to the stage edge, and Shift locks the axis', async () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 100, y: 100 }, 'Host', null, { title: 'A' })!;
    renderBoard(doc);
    const stage = document.querySelector('.idea-board__stage') as HTMLElement;
    stage.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        right: 1000,
        bottom: 800,
        width: 1000,
        height: 800,
        x: 0,
        y: 0,
      }) as DOMRect;
    // Shift-drag: mostly horizontal travel moves only on x.
    fireEvent.pointerDown(card(a), { button: 0, pointerId: 5, clientX: 300, clientY: 300 });
    fireEvent.pointerMove(window, { pointerId: 5, clientX: 400, clientY: 330, shiftKey: true });
    fireEvent.pointerUp(window, { pointerId: 5, clientX: 400, clientY: 330, shiftKey: true });
    const moved = readIdeaBoard(doc).notes[0]!;
    expect(moved.x - 100).toBeGreaterThan(90);
    expect(moved.y).toBe(100);
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    // At the right edge the viewport pans while the pointer holds still.
    const world = document.querySelector('.idea-board__world') as HTMLElement;
    const before = world.style.transform;
    fireEvent.pointerDown(card(a), { button: 0, pointerId: 6, clientX: 300, clientY: 300 });
    fireEvent.pointerMove(window, { pointerId: 6, clientX: 990, clientY: 300 });
    // Plain wait (not act): the pan loop keeps scheduling frames until release.
    await new Promise((resolve) => setTimeout(resolve, 80));
    fireEvent.pointerUp(window, { pointerId: 6, clientX: 990, clientY: 300 });
    expect(world.style.transform).not.toBe(before);
  });
});
