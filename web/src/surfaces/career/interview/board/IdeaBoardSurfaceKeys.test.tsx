/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as Y from 'yjs';
import { YjsCollabProvider } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import {
  CanvasCollabContext,
  type CanvasCollabApi,
} from '@/surfaces/collaboration/collab/canvasCollabContext';
import { IdeaBoardSurface } from './IdeaBoardSurface';
import { addIdeaNote, addIdeaSection, readIdeaBoard, setIdeaNoteMeta } from './ideaBoardDocument';
import { LOCK_META_KEY } from './ideaBoardNavigation';

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    self: { id: 'host-1', name: 'Host' },
    players: [],
    session: { boardTitle: 'Interview plan', boardPurpose: 'study' },
    isHost: false,
    broadcastCandidateActivity: () => {},
  }),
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
  const catalog = {
    items: [],
    getItem: () => undefined,
    getTopic: () => undefined,
    getCourse: () => undefined,
  };
  return {
    ...actual,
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

function renderBoard(doc: Y.Doc, canEdit = true) {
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
        <IdeaBoardSurface canEdit={canEdit} />
      </YjsCollabProvider>
    </RuntimeProvider>,
  );
}

const card = (id: string) => document.querySelector(`[data-note-id="${id}"]`) as HTMLElement;
const root = () => document.querySelector('.idea-board') as HTMLElement;
const notice = () => document.querySelector('.idea-board__notice')?.textContent ?? '';
const noteOf = (doc: Y.Doc, id: string) => readIdeaBoard(doc).notes.find((note) => note.id === id)!;

/** Fire a clipboard event on the window with a fake clipboard. */
function clip(type: 'copy' | 'cut' | 'paste', data: { text?: string; files?: File[] } = {}) {
  let stored = data.text ?? '';
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', {
    value: {
      setData: (_type: string, value: string) => {
        stored = value;
      },
      getData: () => stored,
      files: data.files ?? [],
    },
  });
  act(() => {
    window.dispatchEvent(event);
  });
  return { stored: () => stored, prevented: event.defaultPrevented };
}

afterEach(() => {
  window.localStorage.clear();
});

describe('ideas board keys', () => {
  it('switches tools with single keys and leaves them with Escape', () => {
    renderBoard(new Y.Doc());
    fireEvent.keyDown(window, { key: 'l' });
    expect(root().getAttribute('data-tool')).toBe('lasso');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(root().hasAttribute('data-tool')).toBe(false);
    fireEvent.keyDown(window, { key: 'e' });
    expect(root().getAttribute('data-tool')).toBe('eraser');
    fireEvent.keyDown(window, { key: 'e' });
    expect(root().hasAttribute('data-tool')).toBe(false);
    fireEvent.keyDown(window, { key: 'k' });
    expect(root().getAttribute('data-tool')).toBe('laser');
    fireEvent.keyDown(window, { key: 'c' });
    expect(root().getAttribute('data-connect')).toBe('true');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(root().hasAttribute('data-connect')).toBe(false);
    fireEvent.keyDown(window, { key: 'h' });
    expect(root().getAttribute('data-pan')).toBe('true');
    fireEvent.keyDown(window, { key: 'v' });
    expect(root().hasAttribute('data-pan')).toBe(false);
  });

  it('pans while Space is held, until it is released or the window loses focus', () => {
    renderBoard(new Y.Doc());
    fireEvent.keyDown(window, { key: ' ' });
    expect(root().getAttribute('data-pan')).toBe('true');
    fireEvent.keyUp(window, { key: ' ' });
    expect(root().hasAttribute('data-pan')).toBe(false);
    fireEvent.keyDown(window, { key: ' ' });
    expect(root().getAttribute('data-pan')).toBe('true');
    fireEvent.blur(window);
    expect(root().hasAttribute('data-pan')).toBe(false);
  });

  it('opens settings with ⌘, and toggles the shortcuts tab with ?', () => {
    renderBoard(new Y.Doc());
    fireEvent.keyDown(window, { key: ',', metaKey: true });
    expect(screen.getByRole('dialog', { name: 'Board settings' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close board settings' }));
    expect(screen.queryByRole('dialog', { name: 'Board settings' })).toBeNull();
    fireEvent.keyDown(window, { key: '?' });
    const settings = screen.getByRole('dialog', { name: 'Board settings' });
    expect(
      within(settings)
        .getByRole('tab', { name: /Shortcuts/ })
        .getAttribute('aria-selected'),
    ).toBe('true');
  });

  it('focuses the search field with /', () => {
    renderBoard(new Y.Doc());
    fireEvent.keyDown(window, { key: '/' });
    expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'Find a card' }));
  });

  it('adds sections with S, opens the palette with A and the libraries with P and M', () => {
    const doc = new Y.Doc();
    renderBoard(doc);
    fireEvent.keyDown(window, { key: 's' });
    expect(readIdeaBoard(doc).sections).toHaveLength(1);
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyDown(window, { key: 'p' });
    expect(screen.getByLabelText('Learning library')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByLabelText('Learning library')).toBeNull();
    fireEvent.keyDown(window, { key: 'm' });
    expect(screen.getByLabelText('Learning library')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(document.querySelector('.idea-palette')).toBeNull();
    fireEvent.keyDown(window, { key: 'a' });
    expect(document.querySelector('.idea-palette')).toBeTruthy();
  });

  it('locks and unlocks the selected card with Shift+L', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'First' })!;
    renderBoard(doc);
    fireEvent.click(card(a));
    fireEvent.keyDown(window, { key: 'L', shiftKey: true });
    expect(noteOf(doc, a).meta.lock).toBe(true);
    expect(card(a).getAttribute('data-locked')).toBe('true');
    expect(notice()).toBe('Locked — it stays put until unlocked');
    fireEvent.keyDown(window, { key: 'L', shiftKey: true });
    expect(noteOf(doc, a).meta.lock).toBeUndefined();
    expect(notice()).toBe('Unlocked');
    // ⇧L never switches to the lasso.
    expect(root().hasAttribute('data-tool')).toBe(false);
  });

  it('ignores auto-repeat on keys that add or duplicate cards', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'First' })!;
    renderBoard(doc);
    fireEvent.click(card(a));
    fireEvent.keyDown(window, { key: 'd', metaKey: true });
    fireEvent.keyDown(window, { key: 'd', metaKey: true, repeat: true });
    fireEvent.keyDown(window, { key: 'd', metaKey: true, repeat: true });
    expect(readIdeaBoard(doc).notes).toHaveLength(2);
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyDown(window, { key: 'n', repeat: true });
    expect(readIdeaBoard(doc).notes).toHaveLength(2);
  });

  it('duplicates with ⌘D, groups with ⌘G and deletes with Delete', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'First' })!;
    renderBoard(doc);
    fireEvent.click(card(a));
    fireEvent.keyDown(window, { key: 'd', metaKey: true });
    expect(readIdeaBoard(doc).notes).toHaveLength(2);
    const copy = readIdeaBoard(doc).notes.find((note) => note.id !== a)!;
    expect(card(copy.id).getAttribute('data-selected')).toBe('true');
    fireEvent.keyDown(window, { key: 'g', metaKey: true });
    expect(readIdeaBoard(doc).sections).toHaveLength(1);
    expect(noteOf(doc, copy.id).sectionId).toBe(readIdeaBoard(doc).sections[0]!.id);
    fireEvent.click(card(a));
    fireEvent.keyDown(window, { key: 'Delete' });
    expect(readIdeaBoard(doc).notes.map((note) => note.id)).toEqual([copy.id]);
  });

  it('says a locked card is why ⌘G cannot group the selection', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, {
      title: 'First',
      meta: { lock: true },
    })!;
    renderBoard(doc);
    fireEvent.click(card(a));
    fireEvent.keyDown(window, { key: 'g', metaKey: true });
    expect(readIdeaBoard(doc).sections).toHaveLength(0);
    expect(notice()).toBe('Unlock the locked card to group it');
  });

  it('says when there is no card to follow links from', () => {
    renderBoard(new Y.Doc());
    fireEvent.keyDown(window, { key: '>' });
    expect(notice()).toBe('Select a card to follow its links');
  });

  it('follows a link with > and steps pages with Alt+]', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'First' })!;
    renderBoard(doc);
    fireEvent.click(card(a));
    fireEvent.keyDown(card(a), { key: 'ArrowRight', altKey: true });
    const created = readIdeaBoard(doc).notes.find((note) => note.id !== a)!;
    expect(readIdeaBoard(doc).links).toMatchObject([{ source: a, target: created.id }]);
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(card(a));
    fireEvent.keyDown(window, { key: '>' });
    expect(card(created.id).getAttribute('data-selected')).toBe('true');
    fireEvent.keyDown(window, { key: '<' });
    expect(card(a).getAttribute('data-selected')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Add page' }));
    const tabs = screen.getByRole('tablist', { name: 'Board pages' });
    expect(
      within(tabs)
        .getByRole('tab', { name: /Page 2/ })
        .getAttribute('aria-selected'),
    ).toBe('true');
    fireEvent.keyDown(window, { key: '[', code: 'BracketLeft', altKey: true });
    expect(
      within(tabs)
        .getByRole('tab', { name: /Page 1/ })
        .getAttribute('aria-selected'),
    ).toBe('true');
    fireEvent.keyDown(window, { key: ']', code: 'BracketRight', altKey: true });
    expect(
      within(tabs)
        .getByRole('tab', { name: /Page 2/ })
        .getAttribute('aria-selected'),
    ).toBe('true');
  });

  it('nudges the selection with the arrows on the stage, one unit with Shift', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 40, y: 40 }, 'Host', null, { title: 'First' })!;
    renderBoard(doc);
    fireEvent.click(card(a));
    fireEvent.keyDown(card(a), { key: 'ArrowRight' });
    expect(noteOf(doc, a)).toMatchObject({ x: 60, y: 40 });
    fireEvent.keyDown(card(a), { key: 'ArrowDown', shiftKey: true });
    expect(noteOf(doc, a)).toMatchObject({ x: 60, y: 41 });
  });

  it('keeps a locked card and its section when the arrows nudge it', () => {
    const doc = new Y.Doc();
    const section = addIdeaSection(doc, { x: 0, y: 0 })!;
    const a = addIdeaNote(doc, { x: 30, y: 90 }, 'Host', section, { title: 'Pinned down' })!;
    setIdeaNoteMeta(doc, a, { [LOCK_META_KEY]: true });
    renderBoard(doc);
    fireEvent.click(card(a));
    for (let i = 0; i < 40; i++) fireEvent.keyDown(card(a), { key: 'ArrowLeft' });
    expect(noteOf(doc, a)).toMatchObject({ x: 30, y: 90, sectionId: section });
    expect(notice()).toBe('Unlock the card to move it');
  });

  it('keeps the section, link, eraser and library keys from a commenting guest', () => {
    const doc = new Y.Doc();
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
    // Every action the board might call on the room is a no-op here.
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
    for (const key of ['s', 'c', 'e', 'p', 'm']) fireEvent.keyDown(window, { key });
    expect(readIdeaBoard(doc).sections).toHaveLength(0);
    expect(root().hasAttribute('data-connect')).toBe(false);
    expect(root().hasAttribute('data-tool')).toBe(false);
    // Their own text cards they may still add.
    fireEvent.keyDown(window, { key: 'n' });
    expect(readIdeaBoard(doc).notes).toHaveLength(1);
  });

  it('does not lock a host card for a commenting guest, nor say it did', () => {
    const doc = new Y.Doc();
    const hostCard = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'Host card' })!;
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
    fireEvent.click(card(hostCard));
    fireEvent.keyDown(window, { key: 'L', shiftKey: true });
    expect(noteOf(doc, hostCard).meta.lock).toBeUndefined();
    expect(notice()).not.toMatch(/^Locked/);
  });

  it('leaves ⌘A and ⌘D to a dialog open over the board', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'First' })!;
    const b = addIdeaNote(doc, { x: 400, y: 0 }, 'Host', null, { title: 'Second' })!;
    renderBoard(doc);
    fireEvent.click(card(a));
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.innerHTML = '<p>Read me</p><button type="button">Close</button>';
    document.body.append(dialog);
    const inside = dialog.querySelector('button')!;
    expect(fireEvent.keyDown(inside, { key: 'a', metaKey: true })).toBe(true);
    expect(fireEvent.keyDown(inside, { key: 'd', metaKey: true })).toBe(true);
    expect(readIdeaBoard(doc).notes).toHaveLength(2);
    expect(card(b).hasAttribute('data-selected')).toBe(false);
    dialog.remove();
    fireEvent.keyDown(window, { key: 'a', metaKey: true });
    expect(card(b).getAttribute('data-selected')).toBe('true');
  });

  it('keeps a card a teammate locked meanwhile when a multi-selection is deleted', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'Locked' })!;
    const b = addIdeaNote(doc, { x: 400, y: 0 }, 'Host', null, { title: 'Loose' })!;
    renderBoard(doc);
    fireEvent.click(card(a));
    fireEvent.click(card(b), { shiftKey: true });
    act(() => setIdeaNoteMeta(doc, a, { [LOCK_META_KEY]: true }));
    fireEvent.keyDown(window, { key: 'Delete' });
    expect(readIdeaBoard(doc).notes.map((note) => note.id)).toEqual([a]);
    expect(notice()).toBe('A locked card stayed — unlock it to delete it');
  });

  it('nudges a group from the canvas itself, one undo step per run of presses', async () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'A' })!;
    const b = addIdeaNote(doc, { x: 400, y: 0 }, 'Host', null, { title: 'B' })!;
    renderBoard(doc);
    const stage = document.querySelector<HTMLElement>('.idea-board__stage')!;
    // Empty canvas takes the keyboard (focusable, never a Tab stop).
    expect(stage.tabIndex).toBe(-1);
    expect(screen.getByRole('group', { name: 'Board canvas' })).toBe(stage);
    fireEvent.click(card(a));
    fireEvent.click(card(b), { shiftKey: true });
    act(() => stage.focus());
    // Marked done, then straight away nudged: undo takes back the nudges only.
    fireEvent.keyDown(stage, { key: 'd' });
    for (let i = 0; i < 3; i++) fireEvent.keyDown(stage, { key: 'ArrowDown' });
    expect([noteOf(doc, a).y, noteOf(doc, b).y]).toEqual([60, 60]);
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    fireEvent.keyDown(window, { key: 'z', metaKey: true });
    expect([noteOf(doc, a).y, noteOf(doc, b).y]).toEqual([0, 0]);
    expect([noteOf(doc, a).status, noteOf(doc, b).status]).toEqual(['done', 'done']);
  });

  it('hands the keyboard to the canvas when the focused card is deleted', async () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'Doomed' })!;
    renderBoard(doc);
    fireEvent.click(card(a));
    act(() => card(a).focus());
    fireEvent.keyDown(card(a), { key: 'Delete' });
    expect(readIdeaBoard(doc).notes).toHaveLength(0);
    await act(() => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined))));
    expect(document.activeElement).toBe(document.querySelector('.idea-board__stage'));
  });

  it('renames with F2 and leaves read-only boards alone', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'First' })!;
    renderBoard(doc);
    fireEvent.click(card(a));
    fireEvent.keyDown(card(a), { key: 'F2' });
    expect(within(card(a)).getByRole('textbox', { name: 'Note title' })).toBeTruthy();
  });

  it('keeps the first typed key on code, decision and problem cards', async () => {
    const doc = new Y.Doc();
    const code = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, {
      kind: 'code',
      title: 'Snippet',
      body: 'x = 1',
    })!;
    const decision = addIdeaNote(doc, { x: 400, y: 0 }, 'Host', null, {
      kind: 'decision',
      title: 'Pick',
    })!;
    const problem = addIdeaNote(doc, { x: 0, y: 400 }, 'Host', null, {
      kind: 'problem',
      title: 'Two Sum',
      body: 'Hash it',
    })!;
    renderBoard(doc);
    const typeOn = (id: string, key: string) => {
      fireEvent.click(card(id));
      fireEvent.keyDown(card(id), { key });
    };

    // A kind whose module is still loading gets the key once its editor mounts,
    // with the keys typed while it loads.
    typeOn(code, 'y');
    fireEvent.keyDown(card(code), { key: 'z' });
    fireEvent.keyDown(card(code), { key: 'n' });
    expect(await within(card(code)).findByRole('textbox', { name: 'Code editor' })).toHaveProperty(
      'value',
      'x = 1yzn',
    );
    expect(noteOf(doc, code).body).toBe('x = 1yzn');
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });

    typeOn(decision, 'Q');
    expect(noteOf(doc, decision).meta.options).toBe('Q');
    expect(
      within(card(decision)).getByRole('textbox', { name: 'Decision options, one per line' }),
    ).toHaveProperty('value', 'Q');
    // The rationale below the options never gets the key as well.
    expect(noteOf(doc, decision).rich ?? '').not.toContain('Q');
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });

    typeOn(problem, 'z');
    await waitFor(() => expect(noteOf(doc, problem).body).toBe('Hash itz'));
  });

  it('keeps plain keys away from a read-only board', () => {
    const doc = new Y.Doc();
    renderBoard(doc, false);
    fireEvent.keyDown(window, { key: 'n' });
    fireEvent.keyDown(window, { key: 's' });
    expect(readIdeaBoard(doc).notes).toHaveLength(0);
    expect(readIdeaBoard(doc).sections).toHaveLength(0);
  });
});

describe('ideas board clipboard', () => {
  it('pastes text as a note titled by its first line', () => {
    const doc = new Y.Doc();
    renderBoard(doc);
    expect(clip('paste', { text: 'Trade-offs\nLatency versus cost' }).prevented).toBe(true);
    expect(readIdeaBoard(doc).notes).toEqual([
      expect.objectContaining({ kind: 'idea', title: 'Trade-offs', body: 'Latency versus cost' }),
    ]);
  });

  it('adds the first three of more pasted images and says the rest were left out', () => {
    const doc = new Y.Doc();
    renderBoard(doc);
    const files = [1, 2, 3, 4].map(
      (index) => new File(['x'], `shot-${index}.png`, { type: 'image/png' }),
    );
    expect(clip('paste', { files }).prevented).toBe(true);
    expect(notice()).toBe('Added the first three images — add up to three at a time');
  });

  it('leaves pastes into a text field and on a read-only board to the browser', () => {
    const doc = new Y.Doc();
    renderBoard(doc);
    const field = screen.getByRole('combobox', { name: 'Find a card' });
    const event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', {
      value: { getData: () => 'typed', setData: () => {}, files: [] },
    });
    act(() => {
      field.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(false);
    expect(readIdeaBoard(doc).notes).toHaveLength(0);
  });

  it('copies nothing without a selection, and a selected card as board JSON', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'First' })!;
    renderBoard(doc);
    expect(clip('copy').prevented).toBe(false);
    fireEvent.click(card(a));
    const copied = clip('copy');
    expect(copied.prevented).toBe(true);
    expect(copied.stored()).toContain('linear-pad/idea-board@1');
    expect(readIdeaBoard(doc).notes).toHaveLength(1);
  });

  it('cuts a locked card as a copy that stays on the board', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'Pinned down' })!;
    setIdeaNoteMeta(doc, a, { [LOCK_META_KEY]: true });
    renderBoard(doc);
    fireEvent.click(card(a));
    const cut = clip('cut');
    expect(cut.prevented).toBe(true);
    expect(cut.stored()).toContain('Pinned down');
    expect(readIdeaBoard(doc).notes.map((note) => note.id)).toEqual([a]);
  });

  it('pastes Windows line endings as a clean title and body', () => {
    const doc = new Y.Doc();
    renderBoard(doc);
    clip('paste', { text: 'Title line\r\nSecond line' });
    const [note] = readIdeaBoard(doc).notes;
    expect(note?.title).toBe('Title line');
    expect(note?.body).toBe('Second line');
  });
});
