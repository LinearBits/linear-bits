/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { menuItem } from './boardMenuTestUtils';
import * as Y from 'yjs';
import { YjsCollabProvider } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import type { BoardToolkitRequest } from './boardToolkitBridge';
import { IdeaBoardSurface } from './IdeaBoardSurface';
import { addIdeaLink, addIdeaNote, readIdeaBoard, updateIdeaNoteBlocks } from './ideaBoardDocument';
import { DEFAULT_BOARD_APPEARANCE, setBoardAppearance } from './ideaBoardAppearance';
import { preloadAllNodeKinds } from './ideaNodeLoader';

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
vi.mock('@/content/catalogStore', () => ({
  getLiveCatalogSource: () => 'static',
  subscribeCatalog: () => () => {},
  useLiveCatalog: () => ({ items: [], getItem: () => undefined }),
  useCatalogItem: () => undefined,
}));
vi.mock(import('@/surfaces/learning/learn/premium/CatalogItemGate'), async (importOriginal) => {
  const gate = await importOriginal();
  return {
    ...gate,
    useCatalogItemAccess: (id: string) => {
      const access = gate.useCatalogItemAccess(id);
      return id === 'board-pro-fixture' ? { state: 'locked', reason: 'plan' } : access;
    },
  };
});

let runtime: AppRuntime;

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

/** Pretend the interview stage's toolkit bridge is mounted and record what cards send. */
function listenToToolkit() {
  const requests: BoardToolkitRequest[] = [];
  const handle = (event: Event) => {
    const detail = (event as CustomEvent<{ request: BoardToolkitRequest; handled: boolean }>)
      .detail;
    detail.handled = true;
    requests.push(detail.request);
  };
  window.addEventListener('linear-pad:board-to-toolkit', handle);
  cleanups.push(() => window.removeEventListener('linear-pad:board-to-toolkit', handle));
  return requests;
}

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((fn) => fn());
  setBoardAppearance(DEFAULT_BOARD_APPEARANCE);
});

const card = (id: string) => document.querySelector(`[data-note-id="${id}"]`) as HTMLElement;
const notes = (doc: Y.Doc) => readIdeaBoard(doc).notes;

describe('ideas board node shell', () => {
  // Card kinds are code-split: load them so a render draws every body at once.
  beforeEach(() => {
    runtime = createTestRuntime();
    return preloadAllNodeKinds(runtime);
  });

  it('adds a linked card from a + knob and opens its title for typing', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'Root', kind: 'question' })!;
    renderBoard(doc);
    fireEvent.click(card(a).querySelector('[data-side="right"]')!);
    const board = readIdeaBoard(doc);
    const created = board.notes.find((note) => note.id !== a)!;
    expect(created).toMatchObject({ kind: 'question' });
    expect(created.x).toBeGreaterThan(240);
    expect(board.links).toMatchObject([{ source: a, target: created.id }]);
    expect(within(card(created.id)).getByRole('textbox', { name: 'Note title' })).toBeTruthy();
  });

  it("grows a resized flowchart shape's text with it, and leaves plain cards alone", () => {
    const doc = new Y.Doc();
    const shaped = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, {
      title: 'Ship it?',
      shape: 'diamond',
      width: 480,
      height: 444,
    })!;
    const small = addIdeaNote(doc, { x: 600, y: 0 }, 'Host', null, {
      title: 'Small',
      shape: 'diamond',
    })!;
    const plain = addIdeaNote(doc, { x: 0, y: 600 }, 'Host', null, {
      title: 'Plain',
      width: 480,
      height: 444,
    })!;
    renderBoard(doc);
    expect(card(shaped).dataset.shapeScaled).toBe('true');
    expect(card(shaped).style.getPropertyValue('--idea-shape-scale')).toBe('2');
    expect(card(small).dataset.shapeScaled).toBeUndefined();
    expect(card(plain).dataset.shapeScaled).toBeUndefined();
  });

  it('grows a mind map with Alt+Arrow keys', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'Root' })!;
    renderBoard(doc);
    fireEvent.click(card(a));
    fireEvent.keyDown(card(a), { key: 'ArrowRight', altKey: true });
    fireEvent.click(card(a));
    fireEvent.keyDown(card(a), { key: 'ArrowDown', altKey: true });
    const [right, below] = notes(doc).filter((note) => note.id !== a);
    expect(right!.x).toBeGreaterThan(240);
    expect(below!.y).toBeGreaterThan(148);
    expect(readIdeaBoard(doc).links).toHaveLength(2);
  });

  it('advances status from the header dot', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'Root' })!;
    renderBoard(doc);
    fireEvent.click(within(card(a)).getByRole('button', { name: /^Status: Open/ }));
    expect(notes(doc)[0]!.status).toBe('working');
    fireEvent.click(within(card(a)).getByRole('button', { name: /^Status: Working/ }));
    expect(notes(doc)[0]!.status).toBe('done');
  });

  it('changes a card between text and code types from its hover toolbar without losing content', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, {
      kind: 'idea',
      title: 'Plan',
      body: 'Check the invariant',
    })!;
    renderBoard(doc);
    fireEvent.click(card(id));
    fireEvent.click(within(card(id)).getByRole('button', { name: 'Change card type' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Code' }));
    expect(notes(doc)[0]).toMatchObject({
      id,
      kind: 'code',
      title: 'Plan',
      body: 'Check the invariant',
    });
    expect(within(card(id)).queryByText('This card could not be shown.')).toBeNull();

    fireEvent.click(within(card(id)).getByRole('button', { name: 'Change card type' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Question' }));
    expect(notes(doc)[0]).toMatchObject({
      id,
      kind: 'question',
      title: 'Plan',
      body: 'Check the invariant',
    });
  });

  it('switches note type, paper and size from the header type chip', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, {
      kind: 'idea',
      title: 'Plan',
      body: 'Check the invariant',
    })!;
    renderBoard(doc);
    // A Note is written on lined paper until another paper is picked.
    expect(card(id).getAttribute('data-paper')).toBe('lined');
    const chip = within(card(id)).getByRole('button', { name: 'Change card type' });
    fireEvent.click(chip);
    const menu = screen.getByRole('menu', { name: 'Change type of Plan' });
    expect(within(menu).getByRole('menuitem', { name: 'Note' }).getAttribute('aria-current')).toBe(
      'true',
    );

    fireEvent.click(within(menu).getByRole('menuitemradio', { name: 'Grid paper' }));
    expect(notes(doc)[0]!.meta.paper).toBe('grid');
    expect(card(id).getAttribute('data-paper')).toBe('grid');
    fireEvent.click(within(menu).getByRole('menuitemradio', { name: 'Plain paper' }));
    expect(card(id).hasAttribute('data-paper')).toBe(false);
    fireEvent.click(within(menu).getByRole('menuitemradio', { name: 'Lined paper' }));
    expect(notes(doc)[0]!.meta.paper).toBeUndefined();

    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Wide' }));
    const wide = notes(doc)[0]!;
    expect(wide.width!).toBeGreaterThan(wide.height!);
    const height = within(menu).getByRole('spinbutton', { name: 'Card height' });
    fireEvent.change(height, { target: { value: '300' } });
    fireEvent.keyDown(height, { key: 'Enter' });
    expect(notes(doc)[0]!.height).toBe(300);
    fireEvent.keyDown(height, { key: 'ArrowUp', shiftKey: true });
    expect(notes(doc)[0]!.height).toBe(350);

    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Document' }));
    expect(notes(doc)[0]).toMatchObject({ id, kind: 'doc', title: 'Plan' });
    expect(screen.queryByRole('menu', { name: 'Change type of Plan' })).toBeNull();
    // A page has no ruled paper of its own; its chip still switches it back.
    expect(card(id).hasAttribute('data-paper')).toBe(false);
    fireEvent.click(within(card(id)).getByRole('button', { name: 'Change card type' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Note' }));
    expect(notes(doc)[0]).toMatchObject({ id, kind: 'idea', body: 'Check the invariant' });
  });

  it('hands focus back to the type chip on Escape and keeps paper off shaped cards', async () => {
    const doc = new Y.Doc();
    const shaped = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, {
      kind: 'decision',
      title: 'Ship?',
      shape: 'diamond',
    })!;
    renderBoard(doc);
    const chip = within(card(shaped)).getByRole('button', { name: 'Change card type' });
    expect(card(shaped).hasAttribute('data-paper')).toBe(false);
    fireEvent.click(chip);
    const menu = screen.getByRole('menu', { name: 'Change type of Ship?' });
    expect(within(menu).queryByRole('group', { name: 'Paper' })).toBeNull();
    expect(menu.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('menu', { name: 'Change type of Ship?' })).toBeNull();
    await act(() => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined))));
    expect(document.activeElement).toBe(chip);
    // Escape closed the popover only: the card is still on the board.
    expect(notes(doc)).toHaveLength(1);
  });

  it('opens on the card’s own type and closes when focus leaves it', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { kind: 'question', title: 'Why?' })!;
    const other = addIdeaNote(doc, { x: 600, y: 0 }, 'Host', null, { kind: 'idea', title: 'B' })!;
    renderBoard(doc);
    fireEvent.click(within(card(id)).getByRole('button', { name: 'Change card type' }));
    const menu = screen.getByRole('menu', { name: 'Change type of Why?' });
    const current = within(menu).getByRole('menuitem', { name: 'Question' });
    expect(document.activeElement).toBe(current);
    // A press on the menu's own labels keeps it open…
    fireEvent.focusOut(current, { relatedTarget: menu });
    expect(screen.getByRole('menu', { name: 'Change type of Why?' })).toBe(menu);
    // …focus moving to another card closes it.
    const away = within(card(other)).getByRole('button', { name: 'Change card type' });
    fireEvent.focusOut(current, { relatedTarget: away });
    expect(screen.queryByRole('menu', { name: 'Change type of Why?' })).toBeNull();
  });

  it('keeps a typed size when a press outside closes the popover', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { kind: 'idea', title: 'Plan' })!;
    renderBoard(doc);
    fireEvent.click(within(card(id)).getByRole('button', { name: 'Change card type' }));
    const width = screen.getByRole('spinbutton', { name: 'Card width' });
    fireEvent.change(width, { target: { value: '400' } });
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('menu', { name: 'Change type of Plan' })).toBeNull();
    expect(notes(doc)[0]!.width).toBe(400);

    // Escape cancels what was typed.
    fireEvent.click(within(card(id)).getByRole('button', { name: 'Change card type' }));
    const again = screen.getByRole('spinbutton', { name: 'Card width' });
    fireEvent.change(again, { target: { value: '900' } });
    fireEvent.keyDown(again, { key: 'Escape' });
    expect(screen.queryByRole('menu', { name: 'Change type of Plan' })).toBeNull();
    expect(notes(doc)[0]!.width).toBe(400);
  });

  it('shows viewers the plain type icon and keeps type in the toolbar of mini tiles', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { kind: 'question', title: 'Why?' })!;
    const view = render(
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
        <IdeaBoardSurface canEdit={false} />
      </YjsCollabProvider>,
    );
    expect(within(card(id)).queryByRole('button', { name: 'Change card type' })).toBeNull();
    expect(card(id).querySelector('.idea-node__kind')).toBeTruthy();
    view.unmount();

    setBoardAppearance({ ...DEFAULT_BOARD_APPEARANCE, density: 'mini' });
    renderBoard(doc);
    fireEvent.click(card(id));
    // No header on a mini tile: the selection toolbar keeps the type switch.
    expect(within(card(id)).getAllByRole('button', { name: 'Change card type' })).toHaveLength(1);
    expect(card(id).hasAttribute('data-paper')).toBe(false);
  });

  it('switches a metric tier from its header chip and gives other cards a size-only chip', () => {
    const doc = new Y.Doc();
    const metric = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, {
      kind: 'metric',
      title: 'KPI',
      meta: { tier: 'kpi', agg: 'avg' },
    })!;
    const image = addIdeaNote(doc, { x: 600, y: 0 }, 'Host', null, {
      kind: 'image',
      title: 'Shot',
    })!;
    renderBoard(doc);

    fireEvent.click(within(card(metric)).getByRole('button', { name: 'Change card type' }));
    const menu = screen.getByRole('menu', { name: 'Change type of KPI' });
    expect(within(menu).getByText('Metric tier')).toBeTruthy();
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'North star' }));
    expect(notes(doc).find((n) => n.id === metric)).toMatchObject({
      kind: 'metric',
      title: 'North star',
      // The KPI's stock average follows the tier.
      meta: { tier: 'north-star', agg: 'sum' },
    });

    expect(within(card(image)).queryByRole('button', { name: 'Change card type' })).toBeNull();
    fireEvent.click(within(card(image)).getByRole('button', { name: 'Card size' }));
    const size = screen.getByRole('menu', { name: 'Size of Shot' });
    expect(within(size).queryByRole('group', { name: 'Paper' })).toBeNull();
    fireEvent.click(within(size).getByRole('menuitem', { name: 'Wide' }));
    const wide = notes(doc).find((n) => n.id === image)!;
    expect(wide.width!).toBeGreaterThan(wide.height!);
  });

  it('keeps the problem a view card points at when it switches view', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, {
      kind: 'similar',
      title: 'Similar problems',
      referenceId: 'two-sum',
    })!;
    renderBoard(doc);
    fireEvent.click(within(card(id)).getByRole('button', { name: 'Change card type' }));
    const menu = screen.getByRole('menu', { name: 'Change type of Similar problems' });
    expect(within(menu).getByText('Problem view')).toBeTruthy();
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Doodles' }));
    expect(notes(doc)[0]).toMatchObject({
      kind: 'doodle',
      referenceId: 'two-sum',
      title: 'Doodles',
    });
  });

  it('says why a locked card cannot change type', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, {
      kind: 'code',
      title: 'Solution.java',
      body: 'class Solution {}',
      meta: { problem: 'board-pro-fixture', reference: true },
    })!;
    renderBoard(doc);
    fireEvent.click(within(card(id)).getByRole('button', { name: 'Change card type' }));
    const note = screen.getByRole('menuitem', { name: 'Note' }) as HTMLButtonElement;
    expect(note.disabled).toBe(true);
    expect(note.title).toBe('Not available on this card');
  });

  it('decides on an option and logs the decision into Session Notes', () => {
    const requests = listenToToolkit();
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, {
      kind: 'decision',
      title: 'Cache store',
      meta: { options: 'Redis\nMemcached' },
    })!;
    renderBoard(doc);
    fireEvent.click(within(card(id)).getByRole('button', { name: 'Memcached' }));
    expect(notes(doc)[0]).toMatchObject({ status: 'done', meta: { choice: 'Memcached' } });
    fireEvent.click(card(id));
    fireEvent.click(within(card(id)).getByRole('button', { name: 'Log the decision' }));
    expect(requests.at(-1)).toMatchObject({
      intents: [{ type: 'note', list: 'decisions', text: 'Cache store: Memcached' }],
    });
    expect(document.querySelector('.idea-board__notice')?.textContent).toContain('Decisions');
    fireEvent.click(within(card(id)).getByRole('button', { name: 'Vote on the options' }));
    expect(requests.at(-1)).toMatchObject({
      intents: [{ type: 'poll', kind: 'custom', options: ['Redis', 'Memcached'] }],
      open: 'polls',
    });
  });

  it.each(['mouse', 'touch', 'pen'])('opens a sketch without adding ink with %s', (pointerType) => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { kind: 'whiteboard' })!;
    renderBoard(doc);
    fireEvent.click(card(id));
    const canvas = card(id).querySelector('svg.idea-sketch__svg')!;
    const click = (detail: number) => {
      const pointer = { button: 0, pointerType, pointerId: 1, clientX: 50, clientY: 50 };
      fireEvent.pointerDown(canvas, pointer);
      fireEvent.pointerUp(canvas, pointer);
      fireEvent.click(canvas, { detail });
    };
    click(1);
    if (pointerType === 'mouse') {
      expect(card(id).hasAttribute('data-editing')).toBe(false);
      click(2);
      fireEvent.doubleClick(canvas);
    }
    expect(card(id).getAttribute('data-editing')).toBe('true');
    expect(notes(doc)[0]!.strokes).toHaveLength(0);
  });

  it('edits decision options inline after a double-click', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { kind: 'decision', title: 'Pick' })!;
    renderBoard(doc);
    fireEvent.doubleClick(card(id).querySelector('.idea-node__body')!);
    const input = within(card(id)).getByRole('textbox', { name: /Decision options/ });
    fireEvent.change(input, { target: { value: 'A\nB\nC' } });
    expect(notes(doc)[0]!.meta.options).toBe('A\nB\nC');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(within(card(id)).getAllByRole('button', { name: /^[ABC]$/ })).toHaveLength(3);
  });

  it('asks a question in the session and marks it in progress', () => {
    const requests = listenToToolkit();
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, {
      kind: 'question',
      title: 'How do you shard?',
    })!;
    renderBoard(doc);
    fireEvent.click(card(id));
    fireEvent.click(within(card(id)).getByRole('button', { name: 'Ask now' }));
    expect(requests.at(-1)).toMatchObject({
      intents: [{ type: 'ask', text: 'How do you shard?' }],
    });
    expect(notes(doc)[0]).toMatchObject({ status: 'working' });
    expect(typeof notes(doc)[0]!.meta.askedAt).toBe('number');
    expect(within(card(id)).getByText('Asked in session')).toBeTruthy();
  });

  it('breaks an idea down into linked step cards', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, {
      title: 'Plan',
      body: '- Clarify\n- Brute force\n- Optimise',
    })!;
    renderBoard(doc);
    fireEvent.click(card(id));
    fireEvent.click(within(card(id)).getByRole('button', { name: /Split 3 lines into cards/ }));
    const board = readIdeaBoard(doc);
    expect(board.notes.map((note) => note.title)).toEqual(
      expect.arrayContaining(['Clarify', 'Brute force', 'Optimise']),
    );
    expect(board.links.filter((link) => link.source === id)).toHaveLength(3);
  });

  it('offers kind features in the right-click menu and says when tools are missing', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'Idea A' })!;
    renderBoard(doc);
    fireEvent.contextMenu(card(id), { clientX: 100, clientY: 100 });
    const menu = screen.getByRole('menu', { name: 'Idea A menu' });
    fireEvent.click(menuItem(menu, 'Thumbs poll'));
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.querySelector('.idea-board__notice')?.textContent).toContain('not available');
  });

  it('draws CARTO-style tiles in mini density and full cards again in comfortable', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'Join', kind: 'code' })!;
    setBoardAppearance({ density: 'mini' }, runtime);
    renderBoard(doc);
    expect(card(id).querySelector('.idea-node__mini')).toBeTruthy();
    expect(card(id).querySelector('.idea-node__body')).toBeNull();
    expect(card(id).style.width).toBe('112px');
    expect(card(id).querySelector('.idea-board__resize-handle')).toBeNull();
    act(() => setBoardAppearance({ density: 'comfortable' }, runtime));
    expect(card(id).querySelector('.idea-node__body')).toBeTruthy();
    expect(card(id).style.width).toBe('380px');
  });

  it('shows a tall kind’s summary in compact density until it is selected or edited', () => {
    const doc = new Y.Doc();
    const matrix = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, {
      title: 'Edges',
      kind: 'test-matrix',
    })!;
    const idea = addIdeaNote(doc, { x: 400, y: 0 }, 'Host', null, { title: 'Short', body: 'Hi' })!;
    setBoardAppearance({ density: 'compact' }, runtime);
    renderBoard(doc);
    expect(card(matrix).querySelector('.idea-algo--far')).toBeTruthy();
    expect(card(idea).querySelector('.idea-text__body')?.textContent).toBe('Hi');
    // Selecting it brings the working body back, even for kinds with no edit mode.
    fireEvent.click(card(matrix));
    expect(card(matrix).querySelector('.idea-algo--far')).toBeNull();
    fireEvent.click(card(idea));
    expect(card(matrix).querySelector('.idea-algo--far')).toBeTruthy();
    act(() => setBoardAppearance({ density: 'comfortable' }, runtime));
    expect(card(matrix).querySelector('.idea-algo--far')).toBeNull();
  });

  it('dims cards outside the selected card’s connections', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'A' })!;
    const b = addIdeaNote(doc, { x: 400, y: 0 }, 'Host', null, { title: 'B' })!;
    const c = addIdeaNote(doc, { x: 0, y: 400 }, 'Host', null, { title: 'C' })!;
    addIdeaLink(doc, a, b);
    renderBoard(doc);
    fireEvent.click(card(a));
    expect(card(b).hasAttribute('data-unfocused')).toBe(false);
    expect(card(c).hasAttribute('data-unfocused')).toBe(true);
    act(() => setBoardAppearance({ focusLinks: false }, runtime));
    expect(card(c).hasAttribute('data-unfocused')).toBe(false);
  });

  it('tracks checklist progress and ticks items on the card', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'Launch' })!;
    updateIdeaNoteBlocks(
      doc,
      id,
      JSON.stringify([
        { id: 'a', type: 'check-list', content: 'Write tests', props: { checked: true } },
        { id: 'b', type: 'check-list', content: 'Ship', props: {} },
      ]),
    );
    renderBoard(doc);
    expect(within(card(id)).getByText('50% done')).toBeTruthy();
    expect(within(card(id)).getByText('In progress')).toBeTruthy();
    fireEvent.click(within(card(id)).getByRole('checkbox', { name: 'Ship' }));
    expect(notes(doc)[0]!.status).toBe('done');
    expect(within(card(id)).getByText('100% done')).toBeTruthy();
  });

  it('authors inline node notes, status tags, and threaded comments on board cards and collapses cards into compact chips', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, {
      title: 'Auth Service',
      kind: 'question',
    })!;
    renderBoard(doc);

    const cardEl = card(id);
    const noteBtn = within(cardEl).getByTestId('card-note-btn');
    expect(noteBtn.getAttribute('aria-label')).toBe('Annotations for Auth Service');
    fireEvent.click(noteBtn);

    expect(within(cardEl).getByTestId('card-note-popover')).toBeTruthy();
    fireEvent.click(within(cardEl).getByTestId('card-note-tag-security'));
    fireEvent.change(within(cardEl).getByTestId('card-note-input'), {
      target: { value: 'mTLS + short-lived JWTs (5 min TTL)' },
    });

    expect(within(cardEl).getByTestId('card-note-strip').textContent).toContain(
      'mTLS + short-lived JWTs (5 min TTL)',
    );

    fireEvent.change(within(cardEl).getByTestId('card-comment-input'), {
      target: { value: 'Rotate signing keys weekly via KMS' },
    });
    fireEvent.click(within(cardEl).getByTestId('card-comment-submit'));

    const savedMeta = notes(doc)[0]!.meta;
    expect(savedMeta.nodeNote).toBe('mTLS + short-lived JWTs (5 min TTL)');
    expect(savedMeta.nodeNoteTag).toBe('security');
    const comments = JSON.parse(String(savedMeta.nodeComments));
    expect(comments).toHaveLength(1);
    expect(comments[0].author).toBe('Host');
    expect(comments[0].text).toBe('Rotate signing keys weekly via KMS');

    // Close note popover and collapse card into a compact 32px chip
    fireEvent.click(noteBtn);
    const collapseBtn = within(cardEl).getByTestId('card-collapse-btn');
    fireEvent.click(collapseBtn);
    expect(cardEl.getAttribute('data-collapsed')).toBe('true');
    expect(notes(doc)[0]!.meta.collapsed).toBe(true);

    // Expand card back
    fireEvent.click(collapseBtn);
    expect(cardEl.hasAttribute('data-collapsed')).toBe(false);
    expect(notes(doc)[0]!.meta.collapsed).toBeUndefined();
  });

  it('supports node Move handle, Max/Restore toggle, Resize presets + edge handles, and 1-click Arrange of connected cards', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 100, y: 120 }, 'Host', null, {
      title: 'Step 1',
      kind: 'idea',
    })!;
    const b = addIdeaNote(doc, { x: 80, y: 80 }, 'Host', null, {
      title: 'Step 2',
      kind: 'idea',
    })!;
    addIdeaLink(doc, a, b);
    renderBoard(doc);

    const cardA = card(a);
    fireEvent.click(cardA);

    // 1. Move handle nudges card with Arrow keys
    const moveHandle = within(cardA).getByTestId('card-move-handle');
    fireEvent.keyDown(moveHandle, { key: 'ArrowRight' });
    expect(notes(doc).find((n) => n.id === a)!.x).toBe(120);

    // 2. Multi-edge resize handles are rendered
    expect(within(cardA).getByTestId('card-resize-handle')).toBeTruthy();
    expect(within(cardA).getByTestId('card-resize-handle-e')).toBeTruthy();
    expect(within(cardA).getByTestId('card-resize-handle-s')).toBeTruthy();

    // 3. Max button in card header maximizes card and restores previous dimensions
    const maxBtn = within(cardA).getByTestId('card-max-btn');
    fireEvent.click(maxBtn);
    expect(cardA.getAttribute('data-maximized')).toBe('true');
    expect(notes(doc).find((n) => n.id === a)!.meta.maximized).toBe(true);
    expect(notes(doc).find((n) => n.id === a)!.width).toBeGreaterThanOrEqual(560);

    fireEvent.click(maxBtn);
    expect(cardA.hasAttribute('data-maximized')).toBe(false);
    expect(notes(doc).find((n) => n.id === a)!.meta.maximized).toBeUndefined();

    // 4. Resize menu in node top toolbar applies presets (Large / Small / Fit)
    fireEvent.click(within(cardA).getByTestId('node-resize-btn'));
    const resizeMenu = screen.getByTestId('node-resize-menu');
    fireEvent.click(menuItem(resizeMenu, 'Large (L)'));
    const largeW = notes(doc).find((n) => n.id === a)!.width!;
    expect(largeW).toBeGreaterThan(240);

    fireEvent.click(within(cardA).getByTestId('node-resize-btn'));
    fireEvent.click(menuItem(screen.getByTestId('node-resize-menu'), 'Small (S)'));
    const smallW = notes(doc).find((n) => n.id === a)!.width!;
    expect(smallW).toBeLessThan(largeW);

    // 5. Arrange button on node toolbar lays out connected flow (Step 1 -> Step 2 left-to-right)
    fireEvent.click(within(cardA).getByTestId('node-arrange-btn'));
    const updatedA = notes(doc).find((n) => n.id === a)!;
    const updatedB = notes(doc).find((n) => n.id === b)!;
    expect(updatedB.x).toBeGreaterThan(updatedA.x);
  });
});
