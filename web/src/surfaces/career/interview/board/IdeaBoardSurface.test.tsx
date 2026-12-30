/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { menuItem } from './boardMenuTestUtils';
import * as Y from 'yjs';
import { YjsCollabProvider } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import { getBoardMode } from './boardModeRegistry';
import { IdeaBoardSurface } from './IdeaBoardSurface';
import {
  IDEA_RICH_LIMIT,
  addIdeaNote,
  readIdeaBoard,
  removeIdeaNote,
  updateIdeaNoteRich,
} from './ideaBoardDocument';
import { preloadAllNodeKinds } from './ideaNodeLoader';
import { resetLocalIdeaBoard } from './localIdeaBoardDoc';

// Card kinds are code-split: load them so a render draws every body at once.
let runtime: AppRuntime;
beforeEach(() => {
  runtime = createTestRuntime();
  return preloadAllNodeKinds(runtime);
});

const { collabState, optionalCollab, mockCollab } = vi.hoisted(() => {
  const collabState = { isHost: false, isCollaborating: false };
  function mockCollab(isHost: boolean, isCollaborating: boolean) {
    return {
      // Keep the host id stable for vote/assignee assertions across surface tests.
      self: { id: 'host-1', name: isHost ? 'Host' : 'Guest' },
      players: [] as unknown[],
      spectators: [] as unknown[],
      session: { boardTitle: 'Interview plan', boardPurpose: 'study' },
      isHost,
      isCollaborating,
    };
  }
  const optionalCollab = { current: null as ReturnType<typeof mockCollab> | null };
  return { collabState, optionalCollab, mockCollab };
});
vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => mockCollab(collabState.isHost, collabState.isCollaborating),
  useCanvasPresence: () => ({ peers: [] }),
}));
vi.mock('@/surfaces/collaboration/collab/canvasCollabContext', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/collaboration/collab/canvasCollabContext')>();
  return { ...actual, useCanvasCollabOptional: () => optionalCollab.current };
});
vi.mock('@/surfaces/collaboration/collab/yjs/yjsConfig', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/collaboration/collab/yjs/yjsConfig')>();
  return { ...actual, isYjsTransportEnabled: () => true };
});
beforeEach(() => {
  resetLocalIdeaBoard();
  collabState.isHost = false;
  collabState.isCollaborating = false;
  optionalCollab.current = null;
});
vi.mock('@/surfaces/collaboration/collab/useInterviewInviteUrl', () => ({
  useInterviewInviteUrl: () => null,
}));
// The problem card reads its brief and memory scene over the network; the surface tests only place cards.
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

function addNoteFromShortcut() {
  fireEvent.keyDown(window, { key: 'n' });
}

function addSectionFromShortcut() {
  fireEvent.keyDown(window, { key: 's' });
}

function addCodeFromComponents() {
  fireEvent.click(screen.getByRole('button', { name: 'Search components' }));
  const palette = screen.getByRole('complementary', { name: 'Components' });
  fireEvent.change(within(palette).getByRole('searchbox', { name: 'Search components' }), {
    target: { value: 'Code' },
  });
  fireEvent.click(within(palette).getByRole('button', { name: 'Code' }));
}

describe('ideas board controls', () => {
  it('starts a component-search card in view', () => {
    const doc = new Y.Doc();
    render(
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
    addNoteFromShortcut();
    addCodeFromComponents();
    const [note, code] = readIdeaBoard(doc).notes;
    expect(code).toMatchObject({ kind: 'code' });
    // The component picker has no world point, so the card starts in view.
    expect([code!.x, code!.y]).not.toEqual([0, 0]);
    expect(Math.abs(code!.x - note!.x)).toBeLessThan(600);
    expect(Math.abs(code!.y - note!.y)).toBeLessThan(600);
  });

  it('places new notes and sections without covering existing content', () => {
    const doc = new Y.Doc();
    render(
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
    const overlaps = (
      a: { x: number; y: number },
      b: { x: number; y: number },
      width: number,
      height: number,
    ) => Math.abs(a.x - b.x) < width && Math.abs(a.y - b.y) < height;

    addNoteFromShortcut();
    addNoteFromShortcut();
    let snapshot = readIdeaBoard(doc);
    expect(overlaps(snapshot.notes[0]!, snapshot.notes[1]!, 240, 148)).toBe(false);

    addSectionFromShortcut();
    snapshot = readIdeaBoard(doc);
    const section = snapshot.sections[0]!;
    expect(
      snapshot.notes.some(
        (note) =>
          note.x < section.x + section.width &&
          note.x + 240 > section.x &&
          note.y < section.y + section.height &&
          note.y + 148 > section.y,
      ),
    ).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: `Add note to ${section.title}` }));
    fireEvent.click(screen.getByRole('button', { name: `Add note to ${section.title}` }));
    fireEvent.click(screen.getByRole('button', { name: `Add note to ${section.title}` }));
    snapshot = readIdeaBoard(doc);
    const members = snapshot.notes.filter((note) => note.sectionId === section.id);
    expect(members).toHaveLength(3);
    expect(overlaps(members[0]!, members[1]!, 240, 148)).toBe(false);
    expect(overlaps(members[0]!, members[2]!, 240, 148)).toBe(false);
    expect(overlaps(members[1]!, members[2]!, 240, 148)).toBe(false);
    // Members sit fully inside the frame (it grows when they would not).
    const frame = snapshot.sections[0]!;
    expect(members.every((note) => note.y + 148 <= frame.y + frame.height)).toBe(true);
    expect(members.every((note) => note.x >= section.x && note.y >= section.y)).toBe(true);
    expect(screen.getByText('5 cards · 1 section · 0 links')).toBeTruthy();
  });

  it('creates, edits, connects, and organizes shared notes', async () => {
    const doc = new Y.Doc();
    render(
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
    addNoteFromShortcut();
    let cards = screen.getAllByRole('article');
    renameCard(cards[0]!, 'Idea A');
    // Text cards edit in place; the overflow's "Open in editor" opens the rich-text dialog.
    fireEvent.click(within(cards[0]!).getByRole('button', { name: 'Edit text' }));
    expect(cards[0]!.getAttribute('data-editing')).toBe('true');
    fireEvent.blur(await within(cards[0]!).findByTestId('idea-rich-editor'), {
      relatedTarget: document.body,
    });
    expect(cards[0]!.getAttribute('data-editing')).not.toBe('true');
    fireEvent.click(within(cards[0]!).getByRole('button', { name: 'More actions for Idea A' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Open in editor' }));
    const dialog = await screen.findByRole('dialog', { name: 'Idea A' });
    // The editor bundle loads lazily; a busy parallel run needs the headroom.
    await within(dialog).findByRole('textbox', { name: 'Rich notes editor' }, { timeout: 30_000 });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close Idea A' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Idea A' })).toBeNull());
    addNoteFromShortcut();
    cards = screen.getAllByRole('article');
    renameCard(cards[1]!, 'Idea B');
    // Actions live on the selected card's floating toolbar.
    fireEvent.click(cards[0]!);
    fireEvent.click(
      within(cards[0]!).getByRole('button', { name: 'Connect Idea A to another note' }),
    );
    fireEvent.click(cards[1]!);
    fireEvent.click(within(cards[1]!).getByRole('button', { name: 'Connect to Idea B' }));
    expect(readIdeaBoard(doc).links).toHaveLength(1);
    addSectionFromShortcut();
    expect(readIdeaBoard(doc).sections).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Arrange board' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Tidy into sections/ }));
    expect(readIdeaBoard(doc).notes).toHaveLength(2);
    expect(screen.getByRole('status', { name: 'Live sync on' }).textContent).toContain(
      'Live sync on',
    );
  }, 60_000);

  it('uses a problem template and shares card workflow, votes, and the timer', async () => {
    await import('./IdeaBoardTemplateGallery');
    const doc = new Y.Doc();
    render(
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
    // Templates live in the top bar (the dock's Arrange menu no longer repeats them).
    fireEvent.click(screen.getByRole('button', { name: 'Board views and templates' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Template gallery' }));
    const gallery = await screen.findByRole('dialog', { name: 'Templates' });
    fireEvent.click(within(gallery).getByRole('button', { name: 'Problem solving' }));
    expect(
      readIdeaBoard(doc)
        .sections.map((section) => section.title)
        .sort(),
    ).toEqual(['Code', 'Plan', 'Test', 'Understand']);
    expect(readIdeaBoard(doc).notes).toHaveLength(7);
    const problemCard = screen.getByRole('article', { name: /: What is asked\?$/ });
    fireEvent.click(problemCard);
    openCardMenu(problemCard, /^Card settings/);
    const settings = screen.getByRole('dialog', { name: 'Board settings' });
    fireEvent.click(
      within(within(settings).getByRole('group', { name: 'Status' })).getByRole('button', {
        name: 'Working',
      }),
    );
    fireEvent.change(within(settings).getByLabelText('Owner'), {
      target: { value: 'Jordan Rivera' },
    });
    fireEvent.blur(within(settings).getByLabelText('Owner'));
    fireEvent.change(within(settings).getByLabelText('Tags'), {
      target: { value: 'array, two pointers' },
    });
    fireEvent.blur(within(settings).getByLabelText('Tags'));
    fireEvent.click(within(settings).getByRole('switch', { name: 'Focus' }));
    fireEvent.click(within(settings).getByRole('button', { name: 'Close board settings' }));
    fireEvent.click(within(problemCard).getByRole('button', { name: /^More actions for/ }));
    fireEvent.click(menuItem(problemCard, 'Vote'));
    expect(readIdeaBoard(doc).notes.find((note) => note.title === 'What is asked?')).toMatchObject({
      status: 'working',
      assignee: 'Jordan Rivera',
      tags: ['array', 'two pointers'],
      priority: true,
      votes: ['host-1'],
    });
    openCardMenu(problemCard, /^Duplicate/);
    expect(readIdeaBoard(doc).notes).toHaveLength(8);
    // The outline's Voted filter lists only the cards people voted for.
    fireEvent.click(screen.getByRole('button', { name: 'Board views and templates' }));
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Board outline' }));
    const outline = screen.getByRole('region', { name: 'Board outline' });
    fireEvent.click(within(outline).getByRole('button', { name: /^Voted/ }));
    expect(within(outline).getByText('What is asked?')).toBeTruthy();
    expect(within(outline).queryByText('Pseudocode')).toBeNull();
  });

  it('places catalog problems and memory rooms as linked cards', async () => {
    const doc = new Y.Doc();
    render(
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
    fireEvent.click(screen.getByRole('button', { name: 'Import problem' }));
    fireEvent.click(
      within(screen.getByLabelText('Learning library')).getByRole('button', {
        name: 'Import Two Sum with all study cards',
      }),
    );
    await waitFor(() =>
      expect(
        readIdeaBoard(doc).notes.some(
          (note) => note.kind === 'problem' && note.referenceId === 'two-sum',
        ),
      ).toBe(true),
    );
    expect(readIdeaBoard(doc).sections.length).toBeGreaterThan(1);
    fireEvent.keyDown(window, { key: 'm' });
    await waitFor(() =>
      expect(document.querySelector('.idea-board__drawer-list button')).toBeTruthy(),
    );
    fireEvent.click(document.querySelector('.idea-board__drawer-list button')!);
    expect(
      readIdeaBoard(doc).notes.some(
        (note) => note.kind === 'room' && note.palaceId && note.referenceId,
      ),
    ).toBe(true);
    fireEvent.change(screen.getByRole('combobox', { name: 'Find a card' }), {
      target: { value: 'Two Sum' },
    });
    fireEvent.click(
      within(screen.getByLabelText('Matching cards')).getAllByRole('option', {
        name: /Two Sum/,
      })[0]!,
    );
    // A hit jumps to its card and selects it, the same as Enter in the field.
    expect(
      screen
        .getAllByRole('article', { name: /Two Sum/ })
        .some((card) => card.getAttribute('data-selected') === 'true'),
    ).toBe(true);
    expect(screen.queryByRole('complementary', { name: 'Details for Two Sum' })).toBeNull();
  });

  it('keeps the local search when hidden and ignores shortcuts until active again', () => {
    const doc = new Y.Doc();
    const view = (active: boolean) => (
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
        <IdeaBoardSurface active={active} canEdit />
      </YjsCollabProvider>
    );
    const { rerender } = render(view(true));
    fireEvent.change(screen.getByRole('combobox', { name: 'Find a card' }), {
      target: { value: 'continuity' },
    });
    rerender(view(false));
    expect(document.querySelector('.idea-board')?.getAttribute('aria-hidden')).toBe('true');
    fireEvent.keyDown(window, { key: 'n' });
    expect(readIdeaBoard(doc).notes).toHaveLength(0);
    rerender(view(true));
    expect((screen.getByRole('combobox', { name: 'Find a card' }) as HTMLInputElement).value).toBe(
      'continuity',
    );
    fireEvent.keyDown(window, { key: 'n' });
    expect(readIdeaBoard(doc).notes).toHaveLength(1);
  });

  it('shows top panel on note click, updates color via swatches, and dismisses on Escape', () => {
    const doc = new Y.Doc();
    render(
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
    addNoteFromShortcut();
    const card = screen.getByRole('article');

    // A new card is selected (its toolbar shows); Escape clears the selection.
    expect(screen.getByRole('toolbar', { name: /Tools for note/ })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('toolbar', { name: /Tools for note/ })).toBeNull();

    // Click on note card
    fireEvent.click(card);

    // Top panel appears with color swatches
    const topPanel = screen.getByRole('toolbar', { name: /Tools for note/ });
    expect(topPanel).toBeTruthy();

    // The colour button opens the swatches; picking one closes them.
    fireEvent.click(within(topPanel).getByRole('button', { name: 'Card color' }));
    fireEvent.click(within(topPanel).getByRole('button', { name: 'Set color to Purple' }));
    expect(readIdeaBoard(doc).notes[0]?.color).toBe('lavender');
    expect(within(topPanel).queryByRole('button', { name: 'Set color to Orange' })).toBeNull();

    fireEvent.click(within(topPanel).getByRole('button', { name: 'Card color' }));
    fireEvent.click(within(topPanel).getByRole('button', { name: 'Set color to Orange' }));
    expect(readIdeaBoard(doc).notes[0]?.color).toBe('amber');

    // Press Escape to dismiss
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('toolbar', { name: /Tools for note/ })).toBeNull();
  });

  it('opens a context menu for cards, sections and the canvas', () => {
    const doc = new Y.Doc();
    render(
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
    // Empty canvas: right-click offers quick creation at the pointer.
    const stage = document.querySelector('.idea-board__stage') as HTMLElement;
    fireEvent.contextMenu(stage, { clientX: 300, clientY: 200 });
    const radial = screen.getByRole('menu', { name: 'Add here' });
    fireEvent.click(within(radial).getByRole('menuitem', { name: /^Basics \(/ }));
    fireEvent.click(
      within(within(radial).getByRole('group', { name: 'Basics' })).getByRole('menuitem', {
        name: 'Section',
      }),
    );
    expect(readIdeaBoard(doc).sections).toHaveLength(1);
    expect(screen.queryByRole('menu')).toBeNull();
    // Shift+right-click keeps the list menu with arrange and paste.
    fireEvent.contextMenu(stage, { clientX: 300, clientY: 200, shiftKey: true });
    expect(screen.getByRole('menu', { name: 'Add here menu' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });

    addNoteFromShortcut();
    const card = screen.getByRole('article');
    renameCard(card, 'Idea A');
    fireEvent.contextMenu(card, { clientX: 320, clientY: 240 });
    const noteMenu = screen.getByRole('menu', { name: 'Idea A menu' });
    fireEvent.click(within(noteMenu).getByRole('button', { name: 'Card color: Pink' }));
    expect(readIdeaBoard(doc).notes[0]?.color).toBe('rose');
    fireEvent.click(within(noteMenu).getByRole('button', { name: 'Done' }));
    expect(readIdeaBoard(doc).notes[0]?.status).toBe('done');
    expect(menuItem(noteMenu, /Make private/)).toBeTruthy();
    fireEvent.click(menuItem(noteMenu, /Duplicate/));
    expect(readIdeaBoard(doc).notes).toHaveLength(2);
    expect(screen.queryByRole('menu')).toBeNull();

    const section = document.querySelector('.idea-board__section') as HTMLElement;
    fireEvent.contextMenu(section, { clientX: 100, clientY: 100 });
    const sectionMenu = screen.getByRole('menu', { name: 'New section menu' });
    expect(menuItem(sectionMenu, /Make private/)).toBeTruthy();
    fireEvent.click(within(sectionMenu).getByRole('menuitem', { name: /Delete section/ }));
    expect(readIdeaBoard(doc).sections).toHaveLength(0);
    expect(readIdeaBoard(doc).notes).toHaveLength(2);
  });

  it('moves a card by dragging anywhere on it, and undoes with Cmd+Z', async () => {
    const doc = new Y.Doc();
    render(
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
    addNoteFromShortcut();
    const before = readIdeaBoard(doc).notes[0]!;
    const card = screen.getByRole('article');
    const body = card.querySelector('.idea-text__body') as HTMLElement;
    // Press on the body (not a control), travel past the threshold, release.
    fireEvent.pointerDown(body, { button: 0, pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 70, clientY: 50 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 130, clientY: 90 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 130, clientY: 90 });
    const after = readIdeaBoard(doc).notes[0]!;
    expect(after.x - before.x).toBe(120);
    expect(after.y - before.y).toBe(80);
    // The click that lands after a drag must not open anything.
    fireEvent.click(body);
    expect(screen.queryByRole('dialog')).toBeNull();

    // The title is part of the handle too: a press there moves the card.
    fireEvent.pointerDown(within(card).getByRole('heading'), {
      button: 0,
      pointerId: 2,
      clientX: 10,
      clientY: 10,
    });
    fireEvent.pointerMove(window, { pointerId: 2, clientX: 50, clientY: 10 });
    fireEvent.pointerUp(window, { pointerId: 2, clientX: 50, clientY: 10 });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(readIdeaBoard(doc).notes[0]!.x).toBe(after.x + 40);

    // While renaming, the title input owns its presses.
    renameCard(card, 'Moved');
    fireEvent.pointerDown(within(card).getByRole('textbox', { name: 'Note title' }), {
      button: 0,
      pointerId: 3,
      clientX: 10,
      clientY: 10,
    });
    fireEvent.pointerMove(window, { pointerId: 3, clientX: 90, clientY: 90 });
    fireEvent.pointerUp(window, { pointerId: 3, clientX: 90, clientY: 90 });
    expect(readIdeaBoard(doc).notes[0]!.x).toBe(after.x + 40);

    fireEvent.keyDown(window, { key: 'z', metaKey: true });
    await waitFor(() => expect(readIdeaBoard(doc).notes[0]!.title).toBe('New note'));
    fireEvent.keyDown(window, { key: 'z', metaKey: true });
    await waitFor(() => expect(readIdeaBoard(doc).notes[0]!.x).toBe(after.x));
    fireEvent.keyDown(window, { key: 'z', metaKey: true });
    await waitFor(() => expect(readIdeaBoard(doc).notes[0]!.x).toBe(before.x));
    fireEvent.keyDown(window, { key: 'z', metaKey: true, shiftKey: true });
    await waitFor(() => expect(readIdeaBoard(doc).notes[0]!.x).toBe(after.x));

    // Delete removes the selected card; undo brings it back.
    fireEvent.click(card);
    fireEvent.keyDown(window, { key: 'Backspace' });
    expect(readIdeaBoard(doc).notes).toHaveLength(0);
    fireEvent.keyDown(window, { key: 'z', metaKey: true });
    await waitFor(() => expect(readIdeaBoard(doc).notes).toHaveLength(1));
  });

  it('links cards in Connect mode, chaining links until Esc', () => {
    const doc = new Y.Doc();
    renderBoard(doc);
    addNoteFromShortcut();
    addNoteFromShortcut();
    addNoteFromShortcut();
    const cards = screen.getAllByRole('article');

    const modeButton = screen.getByRole('button', { name: 'Canvas mode' });
    fireEvent.click(modeButton);
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Connect mode' }));
    expect(modeButton.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('toolbar', { name: /Tools for note/ })).toBeNull();

    fireEvent.click(cards[0]!);
    expect(screen.getByText(/Choose another card to connect/)).toBeTruthy();
    fireEvent.click(cards[1]!);
    fireEvent.click(cards[1]!);
    fireEvent.click(cards[2]!);
    const ids = cards.map((card) => card.getAttribute('data-note-id'));
    const links = readIdeaBoard(doc).links.map((link) => `${link.source}>${link.target}`);
    expect(links.sort()).toEqual([`${ids[0]}>${ids[1]}`, `${ids[1]}>${ids[2]}`].sort());

    // A click picks a link end, so cards stay unselected until Esc leaves the mode.
    expect(screen.queryByRole('toolbar', { name: /Tools for note/ })).toBeNull();
    fireEvent.click(cards[0]!);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(modeButton.classList.contains('is-active')).toBe(true);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(modeButton.classList.contains('is-active')).toBe(false);
    fireEvent.click(cards[0]!);
    expect(screen.getByRole('toolbar', { name: /Tools for note/ })).toBeTruthy();
    expect(readIdeaBoard(doc).links).toHaveLength(2);

    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyDown(window, { key: 'c' });
    expect(modeButton.classList.contains('is-active')).toBe(true);
  });

  it('edits every card type, its language, color, and section from card settings', () => {
    const doc = new Y.Doc();
    renderBoard(doc);
    addNoteFromShortcut();
    addSectionFromShortcut();
    const section = readIdeaBoard(doc).sections[0]!;
    const card = screen.getAllByRole('article')[0]!;

    fireEvent.click(card);
    openCardMenu(card, /^Card settings/);
    const settings = screen.getByRole('dialog', { name: 'Board settings' });
    const type = within(settings).getByLabelText('Card type') as HTMLSelectElement;
    // Text kinds and code share the text body, so they convert in place.
    expect([...type.options].map((option) => option.value)).toEqual([
      'idea',
      'question',
      'decision',
      'code',
    ]);

    fireEvent.change(type, { target: { value: 'code' } });
    fireEvent.change(within(settings).getByLabelText('Code language'), {
      target: { value: 'python' },
    });
    fireEvent.click(within(settings).getByRole('button', { name: 'Card color: Blue' }));
    fireEvent.change(within(settings).getByLabelText('Section'), {
      target: { value: section.id },
    });

    const note = readIdeaBoard(doc).notes[0]!;
    expect(note).toMatchObject({
      kind: 'code',
      language: 'python',
      color: 'sky',
      sectionId: section.id,
    });
    expect(note.x).toBeGreaterThanOrEqual(section.x);
    expect(note.y).toBeGreaterThanOrEqual(section.y);
    // The code card's header badge follows the language.
    expect(card.querySelector('.idea-code-badge')?.getAttribute('title')).toContain('Python');

    fireEvent.change(within(settings).getByLabelText('Section'), { target: { value: '' } });
    expect(readIdeaBoard(doc).notes[0]!.sectionId).toBeNull();
  });

  it('stores a code card language when component search adds one', () => {
    const doc = new Y.Doc();
    renderBoard(doc);
    addCodeFromComponents();
    expect(readIdeaBoard(doc).notes[0]).toMatchObject({ kind: 'code', language: 'java' });
  });

  it('works smoothly in solo mode without a session or Yjs transport', () => {
    render(
      <YjsCollabProvider
        value={{
          doc: null,
          synced: false,
          mode: 'off',
          status: 'idle',
          retry: vi.fn(),
          mirrorSnapshots: vi.fn(),
          writeGraph: vi.fn(),
        }}
      >
        <IdeaBoardSurface canEdit />
      </YjsCollabProvider>,
    );

    // Keyboard insertion remains available without a room session.
    addNoteFromShortcut();

    // Note appears on the board immediately
    expect(screen.getByRole('article', { name: /^Idea: / })).toBeTruthy();
  });

  it('edits locally while transport has not synced, instead of asking for a live room', () => {
    collabState.isHost = true;
    collabState.isCollaborating = true;
    // Null optional collab still stages locally (`!collab`); the surface mock
    // marks the session collaborating so "Not shared" would fire without the fix.
    optionalCollab.current = null;
    render(
      <YjsCollabProvider
        value={{
          doc: null,
          synced: false,
          mode: 'transport',
          status: 'connecting',
          retry: vi.fn(),
          mirrorSnapshots: vi.fn(),
          writeGraph: vi.fn(),
        }}
      >
        <IdeaBoardSurface canEdit />
      </YjsCollabProvider>,
    );
    expect(
      screen.queryByRole('heading', { name: 'Open a live room to use this board' }),
    ).toBeNull();
    expect(screen.queryByText('Not shared')).toBeNull();
    expect(screen.getByText('Connecting')).toBeTruthy();
    addNoteFromShortcut();
    expect(screen.getByRole('article', { name: /^Idea: / })).toBeTruthy();
  });

  it('shows connecting copy while a guest waits for the room', () => {
    collabState.isHost = false;
    collabState.isCollaborating = true;
    optionalCollab.current = mockCollab(false, true);
    render(
      <YjsCollabProvider
        value={{
          doc: null,
          synced: false,
          mode: 'transport',
          status: 'connecting',
          retry: vi.fn(),
          mirrorSnapshots: vi.fn(),
          writeGraph: vi.fn(),
        }}
      >
        <IdeaBoardSurface canEdit />
      </YjsCollabProvider>,
    );
    expect(screen.getByRole('heading', { name: 'Connecting to the room' })).toBeTruthy();
    expect(screen.getByText('Your work stays on this device until the room syncs.')).toBeTruthy();
    expect(screen.getByText('Connecting')).toBeTruthy();
    expect(screen.queryByText('Waiting for room')).toBeNull();
  });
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

/** Double-click the title to rename, then type. */
function renameCard(card: HTMLElement, value: string) {
  fireEvent.doubleClick(within(card).getByRole('heading'));
  fireEvent.change(within(card).getByRole('textbox', { name: 'Note title' }), {
    target: { value },
  });
}

/** Open the selected card's ⋯ overflow and pick an item. */
function openCardMenu(card: HTMLElement, item: string | RegExp) {
  fireEvent.click(within(card).getByRole('button', { name: /^More actions for/ }));
  fireEvent.click(menuItem(card, item));
}

describe('ideas board navigation', () => {
  const mount = (doc: Y.Doc) =>
    render(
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
  const card = (id: string) => document.querySelector(`[data-note-id="${id}"]`) as HTMLElement;
  const selectedToolbar = () =>
    screen.getByRole('toolbar', { name: /^Tools for note/ }).getAttribute('aria-label');

  it('toggles the selected card between done and reopened with D', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'First' })!;
    mount(doc);
    fireEvent.click(card(a));
    fireEvent.keyDown(window, { key: 'd' });
    expect(readIdeaBoard(doc).notes[0]!.status).toBe('done');
    expect(card(a).getAttribute('data-status')).toBe('done');
    fireEvent.keyDown(window, { key: 'd' });
    expect(readIdeaBoard(doc).notes[0]!.status).toBe('open');
  });

  it('marks done and moves on to the next unfinished card with Shift+D', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'First' })!;
    addIdeaNote(doc, { x: 300, y: 0 }, 'Host', null, { title: 'Second' })!;
    mount(doc);
    fireEvent.click(card(a));
    fireEvent.keyDown(window, { key: 'D', shiftKey: true });
    expect(readIdeaBoard(doc).notes.find((note) => note.id === a)!.status).toBe('done');
    expect(selectedToolbar()).toBe('Tools for note Second');
  });

  it('walks cards in reading order with . and ,', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'First' })!;
    addIdeaNote(doc, { x: 300, y: 0 }, 'Host', null, { title: 'Second' })!;
    addIdeaNote(doc, { x: 0, y: 200 }, 'Host', null, { title: 'Third' })!;
    mount(doc);
    fireEvent.click(card(a));
    fireEvent.keyDown(window, { key: '.' });
    expect(selectedToolbar()).toBe('Tools for note Second');
    fireEvent.keyDown(window, { key: '.' });
    expect(selectedToolbar()).toBe('Tools for note Third');
    fireEvent.keyDown(window, { key: '.' });
    expect(selectedToolbar()).toBe('Tools for note First');
    fireEvent.keyDown(window, { key: ',' });
    expect(selectedToolbar()).toBe('Tools for note Third');
  });

  it('pins with X, shows the pin in the tray, and jumps back with 1', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'First' })!;
    const b = addIdeaNote(doc, { x: 300, y: 0 }, 'Host', null, { title: 'Second' })!;
    mount(doc);
    fireEvent.click(card(b));
    fireEvent.keyDown(window, { key: 'x' });
    const pinOf = () => readIdeaBoard(doc).notes.find((note) => note.id === b)!.meta.pin;
    expect(typeof pinOf()).toBe('number');
    expect(card(b).getAttribute('data-pinned')).toBe('true');
    const tray = screen.getByRole('toolbar', { name: 'Pinned cards' });
    expect(within(tray).getByRole('button', { name: 'Go to Second (1)' })).toBeTruthy();
    expect(within(tray).getByRole('button', { name: /0 of 2 cards done/ })).toBeTruthy();

    fireEvent.click(card(a));
    expect(selectedToolbar()).toBe('Tools for note First');
    fireEvent.keyDown(window, { key: '1' });
    expect(selectedToolbar()).toBe('Tools for note Second');
    expect(card(b).hasAttribute('data-jumped')).toBe(true);

    // The toolbar's own pin button unpins; the tray chip goes with it.
    fireEvent.click(
      within(screen.getByRole('toolbar', { name: 'Tools for note Second' })).getByRole('button', {
        name: 'Unpin Second',
      }),
    );
    expect(pinOf()).toBeUndefined();
    expect(within(tray).queryByRole('button', { name: /^Go to / })).toBeNull();
  });

  it('starts editing a selected text card when you type', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { kind: 'decision', title: 'Pick' })!;
    mount(doc);
    fireEvent.click(card(a));
    fireEvent.keyDown(card(a), { key: 'q' });
    expect(card(a).getAttribute('data-editing')).toBe('true');
  });

  it('cancels edge auto-pan when the board unmounts mid-drag', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 80, y: 80 }, 'Host', null, { title: 'Drag me' })!;
    const view = mount(doc);
    const stage = view.container.querySelector('.idea-board__stage') as HTMLElement;
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      width: 800,
      height: 600,
      right: 800,
      bottom: 600,
      toJSON: () => ({}),
    });
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 77);
    const caf = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    raf.mockClear();
    caf.mockClear();

    fireEvent.pointerDown(card(a), { button: 0, pointerId: 1, clientX: 200, clientY: 200 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 8, clientY: 200 });
    expect(raf).toHaveBeenCalled();
    const pending = raf.mock.results.at(-1)?.value as number;

    view.unmount();
    expect(caf).toHaveBeenCalledWith(pending);
    raf.mockRestore();
    caf.mockRestore();
  });
});

describe('ideas board pages', () => {
  it('adds a page, keeps each page’s cards to itself, finds cards across pages and deletes a page', () => {
    window.localStorage.clear();
    const doc = new Y.Doc();
    addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'On the first page' });
    renderBoard(doc);
    const tabs = screen.getByRole('tablist', { name: 'Board pages' });
    expect(
      within(tabs)
        .getByRole('tab', { name: /Page 1/ })
        .getAttribute('aria-selected'),
    ).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Add page' }));
    const second = within(tabs).getByRole('tab', { name: /Page 2/ });
    expect(second.getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByText('On the first page')).toBeNull();
    addNoteFromShortcut();
    // The new card lands on the new page; the first page's card is not drawn here.
    expect(readIdeaBoard(doc).notes.filter((note) => note.page)).toHaveLength(1);
    expect(screen.getAllByRole('article')).toHaveLength(1);

    // Search reaches the other page and takes you there.
    fireEvent.change(screen.getByRole('combobox', { name: 'Find a card' }), {
      target: { value: 'first page' },
    });
    fireEvent.click(screen.getByRole('option', { name: /On the first page/ }));
    expect(
      within(tabs)
        .getByRole('tab', { name: /Page 1/ })
        .getAttribute('aria-selected'),
    ).toBe('true');
    expect(screen.getByText('On the first page')).toBeTruthy();

    // Rename and delete the second page from its menu.
    fireEvent.doubleClick(within(tabs).getByRole('tab', { name: /Page 2/ }));
    const field = screen.getByRole('textbox', { name: 'Page name' });
    fireEvent.change(field, { target: { value: 'Design' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(within(tabs).getByRole('tab', { name: /Design/ })).toBeTruthy();
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true),
    );
    fireEvent.contextMenu(within(tabs).getByRole('tab', { name: /Design/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete page' }));
    vi.unstubAllGlobals();
    expect(within(tabs).queryByRole('tab', { name: /Design/ })).toBeNull();
    expect(readIdeaBoard(doc).notes).toHaveLength(1);
  });

  it('drops a selection whose cards a teammate deleted', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'A' })!;
    const b = addIdeaNote(doc, { x: 400, y: 0 }, 'Host', null, { title: 'B' })!;
    const c = addIdeaNote(doc, { x: 0, y: 300 }, 'Host', null, { title: 'C' })!;
    render(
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
    const cardOf = (id: string) => document.querySelector(`[data-note-id="${id}"]`)!;
    fireEvent.click(cardOf(a));
    fireEvent.click(cardOf(b), { shiftKey: true });
    fireEvent.click(cardOf(c), { shiftKey: true });
    expect(screen.getByText('3 cards')).toBeTruthy();
    act(() => removeIdeaNote(doc, b));
    expect(screen.getByText('2 cards')).toBeTruthy();
    act(() => removeIdeaNote(doc, c));
    expect(screen.queryByRole('toolbar', { name: 'Selection tools' })).toBeNull();
  });

  it('turns the Offline pill into a reconnect button once the room gives up', () => {
    const retry = vi.fn();
    render(
      <YjsCollabProvider
        value={{
          doc: new Y.Doc(),
          synced: true,
          mode: 'transport',
          status: 'failed',
          retry,
          mirrorSnapshots: vi.fn(),
          writeGraph: vi.fn(),
        }}
      >
        <IdeaBoardSurface canEdit />
      </YjsCollabProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Offline: reconnect' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('refreshes board-reading cards when edit rights change, with no document edit', () => {
    const doc = new Y.Doc();
    addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { kind: 'code', title: 'Solution', body: '' });
    const surface = (canEdit: boolean) => (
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
          <IdeaBoardSurface canEdit={canEdit} />
        </YjsCollabProvider>
      </RuntimeProvider>
    );
    const view = render(surface(true));
    expect(screen.getByText(/Double-click or press Enter to write or paste code/)).toBeTruthy();
    view.rerender(surface(false));
    expect(screen.getByText('No code yet.')).toBeTruthy();
  });

  it('refuses a rich text document too big to store whole', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'Big' })!;
    const before = readIdeaBoard(doc).notes[0]!.rich;
    updateIdeaNoteRich(doc, id, `{"blocks":[{"text":"${'x'.repeat(IDEA_RICH_LIMIT)}"}]}`);
    expect(readIdeaBoard(doc).notes[0]!.rich).toBe(before);
  });

  it('supports interactive beat cue & timestamp header pills, 30px micro-capsule peek, double-click resize auto-fit, and bidirectional beat focus events in isolatedCanvas mode', () => {
    const doc = new Y.Doc();
    const beatId = addIdeaNote(doc, { x: 100, y: 120 }, 'Creator', null, {
      kind: 'idea',
      title: '[00:00] Hook — The Re-Scan Trap',
      body: '[ON CAMERA]\nWhy do we throw away work we already did inside the window?\nLine 2\nLine 3\nLine 4',
      width: 310,
      height: 280,
      meta: {
        creativeRole: 'script-beat',
        beatIndex: 0,
        timestamp: '00:00',
        visualCue: 'ON CAMERA',
      },
    })!;

    const selectedEvents: Array<{ noteId: string | null; beatIndex: number | null }> = [];
    const onBeatSelected = (e: Event) => {
      const detail = (e as CustomEvent<{ noteId: string | null; beatIndex: number | null }>).detail;
      selectedEvents.push(detail);
    };
    window.addEventListener('linear-pad:creative-canvas:beat-selected', onBeatSelected);

    render(
      <IdeaBoardSurface
        canEdit
        isolatedCanvas={{ doc, key: 'creative:test' }}
        mode={getBoardMode('freeform')}
      />,
    );

    // 1. Cue badge cycles ON CAMERA -> SCREEN DEMO and syncs raw [CUE] in card body + meta.visualCue
    const cuePill = screen.getByTestId('beat-cue-pill');
    expect(cuePill.textContent).toBe('ON CAMERA');
    fireEvent.click(cuePill);
    const afterCue = readIdeaBoard(doc).notes.find((n) => n.id === beatId)!;
    expect(afterCue.meta.visualCue).toBe('SCREEN DEMO');
    expect(afterCue.body).toContain('[SCREEN DEMO]');

    // 2. Timestamp pill opens inline editor and updates [MM:SS] in title + meta.timestamp
    fireEvent.click(screen.getByTestId('beat-timestamp-pill'));
    const tsInput = screen.getByTestId('beat-timestamp-input') as HTMLInputElement;
    fireEvent.change(tsInput, { target: { value: '01:15' } });
    fireEvent.keyDown(tsInput, { key: 'Enter' });
    const afterTs = readIdeaBoard(doc).notes.find((n) => n.id === beatId)!;
    expect(afterTs.meta.timestamp).toBe('01:15');
    expect(afterTs.title).toContain('[01:15]');

    // 3. Double-clicking resize handle auto-fits card height to content
    const resizeHandle = screen.getByTestId('card-resize-handle');
    fireEvent.doubleClick(resizeHandle);
    const afterFit = readIdeaBoard(doc).notes.find((n) => n.id === beatId)!;
    expect(afterFit.height).not.toBe(280);

    // 4. Collapsing turns card into 30px micro-capsule and hovering shows floating peek tooltip
    const collapseBtn = screen.getByRole('button', { name: 'Collapse card' });
    fireEvent.click(collapseBtn);
    const cardEl = document.querySelector(`[data-note-id="${beatId}"]`) as HTMLElement;
    expect(cardEl.getAttribute('data-collapsed')).toBe('true');
    expect(cardEl.style.height).toBe('30px');
    expect(screen.getByTestId('card-capsule-peek')).toBeTruthy();

    // 5. Dispatching linear-pad:creative-canvas:focus-beat selects the beat card on canvas and emits beat-selected
    act(() => {
      window.dispatchEvent(
        new CustomEvent('linear-pad:creative-canvas:focus-beat', {
          detail: { beatIndex: 0 },
        }),
      );
    });
    expect(selectedEvents.some((ev) => ev.noteId === beatId && ev.beatIndex === 0)).toBe(true);

    window.removeEventListener('linear-pad:creative-canvas:beat-selected', onBeatSelected);
  });
});
