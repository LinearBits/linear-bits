/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as Y from 'yjs';
import { YjsCollabProvider } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import { IdeaBoardSurface } from './IdeaBoardSurface';
import { addIdeaNote, addIdeaSection, readIdeaBoard } from './ideaBoardDocument';
import { readLive } from './ideaBoardPresentLive';
import { pushNotesToBoard } from './boardPushEvents';
import { isToolPinned, openToolPanel, requestToolPanel, unpinTool } from './boardToolRail';

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    self: { id: 'host-1', name: 'Host' },
    players: [],
    session: { boardTitle: 'Team board', boardPurpose: 'study' },
    isHost: false,
  }),
  useCanvasPresence: () => ({ peers: [] }),
}));
vi.mock('@/surfaces/collaboration/collab/useInterviewInviteUrl', () => ({
  useInterviewInviteUrl: () => null,
}));
vi.mock('@/content/catalogStore', () => {
  const catalog = {
    items: [],
    getItem: () => undefined,
    getTopic: () => undefined,
    getCourse: () => undefined,
  };
  return {
    subscribeCatalog: () => () => {},
    useLiveCatalog: () => catalog,
    getLiveCatalog: () => catalog,
    useCatalogItem: () => undefined,
  };
});

function renderBoard(
  props: Partial<Parameters<typeof IdeaBoardSurface>[0]> = {},
  doc = new Y.Doc(),
) {
  const utils = render(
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
    </YjsCollabProvider>,
  );
  return { doc, ...utils };
}

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.boardPresenting;
});

describe('board presentation mode', () => {
  it('presents the board as slides and puts the page back after', () => {
    const { doc } = renderBoard();
    const present = screen.getByRole('button', { name: 'Present board' });
    expect(present.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(present);
    expect(screen.queryByRole('group', { name: 'Presentation controls' })).toBeNull();

    act(() => {
      addIdeaSection(doc, { x: 0, y: 0 });
      addIdeaNote(doc, { x: 30, y: 90 }, 'Host');
    });
    fireEvent.click(present);
    expect(screen.getByRole('group', { name: 'Presentation controls' })).toBeTruthy();
    expect(document.documentElement.dataset.boardPresenting).toBe('');
    expect(screen.getByRole('button', { name: /All slides$/ }).textContent).toContain('1/3');

    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));
    expect(screen.getByRole('button', { name: /All slides$/ }).textContent).toContain('2/3');

    fireEvent.click(screen.getByRole('button', { name: 'End presentation' }));
    expect(screen.queryByRole('group', { name: 'Presentation controls' })).toBeNull();
    expect(document.documentElement.dataset.boardPresenting).toBeUndefined();
  });

  it('starts with Shift P, owns the keys while running, and ends on Escape', () => {
    const doc = new Y.Doc();
    addIdeaNote(doc, { x: 0, y: 0 }, 'Host');
    addIdeaNote(doc, { x: 300, y: 0 }, 'Host');
    renderBoard({}, doc);
    fireEvent.keyDown(window, { key: 'P', shiftKey: true });
    expect(screen.getByRole('group', { name: 'Presentation controls' })).toBeTruthy();

    // N adds a note on the board — not while presenting.
    fireEvent.keyDown(window, { key: 'n' });
    expect(readIdeaBoard(doc).notes).toHaveLength(2);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('group', { name: 'Presentation controls' })).toBeNull();
  });

  it('shows the room the slide while this viewer presents', () => {
    // The board turns read-only for the presenter during a show; presenting to
    // the room still has to publish (a regression once made every show private).
    const doc = new Y.Doc();
    addIdeaNote(doc, { x: 0, y: 0 }, 'Host');
    renderBoard({}, doc);
    fireEvent.click(screen.getByRole('button', { name: 'Present board' }));
    expect(readLive(doc)?.by).toBe('host-1');
    fireEvent.click(screen.getByRole('button', { name: 'End presentation' }));
    expect(readLive(doc)).toBeNull();
  });

  it('keeps the board read-only while the show runs', () => {
    const doc = new Y.Doc();
    addIdeaNote(doc, { x: 0, y: 0 }, 'Host');
    const { container } = renderBoard({}, doc);
    fireEvent.click(screen.getByRole('button', { name: 'Present board' }));
    const stage = container.querySelector<HTMLElement>('.idea-board__stage')!;
    fireEvent.doubleClick(stage);
    fireEvent.contextMenu(stage);
    expect(readIdeaBoard(doc).notes).toHaveLength(1);
    expect(
      (screen.getByRole('button', { name: 'Import problem' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'End presentation' }));
    expect(
      (screen.getByRole('button', { name: 'Import problem' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });
});

describe('session tools', () => {
  it('places pushed notes together as one undo step and reports how many landed', () => {
    const { doc } = renderBoard();
    let added = 0;
    act(() => {
      added = pushNotesToBoard([{ body: 'Keep' }, { body: 'Drop' }, { body: 'Try' }]);
    });
    expect(added).toBe(3);
    expect(readIdeaBoard(doc).notes.map((note) => note.body)).toEqual(['Keep', 'Drop', 'Try']);
    fireEvent.keyDown(window, { key: 'z', metaKey: true });
    expect(readIdeaBoard(doc).notes).toHaveLength(0);
  });

  it('reports nothing added when this viewer cannot edit', () => {
    const { doc } = renderBoard({ canEdit: false });
    expect(pushNotesToBoard([{ body: 'Refused' }])).toBe(0);
    expect(readIdeaBoard(doc).notes).toHaveLength(0);
  });

  it('opens a requested tool in the rail panel, never as a card', async () => {
    const { doc } = renderBoard();
    await act(async () => {
      requestToolPanel('timer');
      await new Promise((resolve) => requestAnimationFrame(resolve));
    });
    expect(readIdeaBoard(doc).notes.filter((note) => note.kind === 'tool')).toHaveLength(0);
    act(() => openToolPanel(null));
  });

  it('moves an older board’s tool cards onto the rail', async () => {
    const doc = new Y.Doc();
    addIdeaNote(doc, { x: 0, y: 0 }, 'host-1', null, { kind: 'tool', meta: { tool: 'retro' } });
    addIdeaNote(doc, { x: 400, y: 0 }, 'host-1', null, { kind: 'idea', title: 'Keep me' });
    renderBoard({}, doc);
    await act(async () => {});
    expect(readIdeaBoard(doc).notes.map((note) => note.title)).toEqual(['Keep me']);
    expect(isToolPinned('retro')).toBe(true);
    unpinTool('retro');
  });
});

describe('compact chrome', () => {
  it('keeps search, filters, Board, Present and status resting in the action bar', () => {
    const { container } = renderBoard({ compactChrome: true });
    expect(container.querySelector('.idea-board')?.hasAttribute('data-compact-chrome')).toBe(true);
    const kept = [...container.querySelectorAll('.idea-board__floating-actions > [data-keep]')];
    expect(kept.map((element) => element.className.split(' ')[0])).toEqual([
      'idea-board__search-wrap',
      'idea-board__filter-cluster',
      'idea-board__views-anchor',
      'idea-board__pill-btn',
      'idea-board__save',
    ]);
    const controls = container.querySelector('.idea-board__floating-actions');
    fireEvent.click(screen.getByRole('button', { name: 'More board actions' }));
    expect(controls?.hasAttribute('data-open')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'More board actions' }));
    expect(controls?.hasAttribute('data-open')).toBe(false);
  });
});
