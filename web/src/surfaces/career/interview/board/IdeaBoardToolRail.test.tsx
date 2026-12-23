/** @vitest-environment happy-dom */
import { useEffect } from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import {
  CanvasCollabContext,
  type CanvasCollabApi,
} from '@/surfaces/collaboration/collab/canvasCollabContext';
import { NOTES_TOOL } from '../toolkit/notes/notesLogic';
import { RETRO_TOOL } from '../toolkit/retro/retroLogic';
import { TOOLKIT_CATALOG } from '../toolkit/toolkitCatalog';
import { ToolkitRoomScope } from '../toolkit/toolkitRoom';
import { TOOLKIT_TOOLS } from '../toolkit/toolkitRegistry';
import { ToolkitStoreProvider, useToolkitTool } from '../toolkit/toolkitStore';
import { BoardModeDock } from './BoardModeDock';
import { getBoardMode } from './boardModeRegistry';
import { loadIdeaInterviewBodies } from './ideaInterviewPanelLoader';
import { IdeaBoardToolRail, type IdeaBoardToolRailProps } from './IdeaBoardToolRail';
import {
  EMPTY_SHARED_RAIL,
  OPEN_TOOL_PANEL_EVENT,
  canReplaceRailSession,
  closeToolPanels,
  getRailSnapshot,
  isToolPinned,
  openToolPanel,
  publishRailSnapshot,
  railOrder,
  readSharedRail,
  requestToolPanel,
  sharedRailMap,
  unpinTool,
  writeSharedPins,
  writeSpotlight,
} from './boardToolRail';
import { REVEAL_CARD_COMMENTS_EVENT } from './ideaBoardComments';

function SeedDecision() {
  const { dispatch } = useToolkitTool(NOTES_TOOL);
  useEffect(() => {
    dispatch({ type: 'add', list: 'decisions', id: 'd1', text: 'Ship the rail' });
  }, [dispatch]);
  return null;
}

let runtime: AppRuntime;

beforeEach(() => {
  runtime = createTestRuntime();
});

function mountRail(props: Partial<IdeaBoardToolRailProps> = {}, seed = false) {
  const notify = vi.fn();
  const onDropResults = vi.fn(() => 1);
  const onOpenFull = vi.fn();
  const utils = render(
    <RuntimeProvider runtime={runtime}>
      <ToolkitRoomScope>
        <ToolkitStoreProvider tools={TOOLKIT_TOOLS}>
          {seed ? <SeedDecision /> : null}
          <div>
            <IdeaBoardToolRail
              doc={null}
              shared={false}
              facilitator
              canEdit
              selfId="host-1"
              selfName="Hana"
              hidden={false}
              notify={notify}
              onOpenFull={onOpenFull}
              onDropResults={onDropResults}
              {...props}
            />
          </div>
        </ToolkitStoreProvider>
      </ToolkitRoomScope>
    </RuntimeProvider>,
  );
  return { ...utils, notify, onDropResults, onOpenFull };
}

const rail = () => {
  const existing = screen.queryByRole('toolbar', { name: 'Pinned tools' });
  if (existing) return existing;
  const trigger = screen.queryByRole('button', { name: /Open board tools/ });
  if (trigger) fireEvent.click(trigger);
  return screen.getByRole('toolbar', { name: 'Pinned tools' });
};

afterEach(() => {
  cleanup();
  act(() => closeToolPanels());
  for (const tool of TOOLKIT_CATALOG) unpinTool(tool.id);
  localStorage.clear();
});

describe('IdeaBoardToolRail', () => {
  it('pins a tool from the picker and opens it beside the board, not as a card', () => {
    mountRail();
    fireEvent.click(within(rail()).getByRole('button', { name: 'Pin a tool' }));
    const picker = screen.getByRole('dialog', { name: 'Pin tools' });
    fireEvent.click(within(picker).getByRole('button', { name: /Live polls/ }));

    expect(isToolPinned('polls')).toBe(true);
    const button = within(rail()).getByRole('button', { name: 'Live polls' });
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.hasAttribute('data-visiting')).toBe(false);
    expect(screen.getByRole('region', { name: 'Live polls panel' })).toBeTruthy();

    fireEvent.click(button);
    expect(screen.queryByRole('region', { name: 'Live polls panel' })).toBeNull();
  });

  it('opens an existing pin from the picker and unpins only through its own control', () => {
    mountRail();
    fireEvent.click(within(rail()).getByRole('button', { name: 'Pin a tool' }));
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Pin tools' })).getByRole('button', {
        name: 'Live polls',
      }),
    );
    fireEvent.click(within(rail()).getByRole('button', { name: 'Live polls' }));

    fireEvent.click(within(rail()).getByRole('button', { name: 'Pin a tool' }));
    const picker = screen.getByRole('dialog', { name: 'Pin tools' });
    fireEvent.click(within(picker).getByRole('button', { name: 'Live polls' }));
    expect(screen.getByRole('region', { name: 'Live polls panel' })).toBeTruthy();
    expect(isToolPinned('polls')).toBe(true);

    fireEvent.click(within(rail()).getByRole('button', { name: 'Pin a tool' }));
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Pin tools' })).getByRole('button', {
        name: 'Unpin Live polls',
      }),
    );
    expect(isToolPinned('polls')).toBe(false);
  });

  it('drops a resize drag’s window listeners when the rail unmounts mid-drag', () => {
    const { unmount } = mountRail();
    fireEvent.click(within(rail()).getByRole('button', { name: 'Pin a tool' }));
    const picker = screen.getByRole('dialog', { name: 'Pin tools' });
    fireEvent.click(within(picker).getByRole('button', { name: /Live polls/ }));
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    fireEvent.pointerDown(screen.getByRole('separator', { name: 'Resize panel' }), {
      button: 0,
      clientX: 500,
    });
    const onMove = add.mock.calls.find(([type]) => (type as string) === 'pointermove')?.[1];
    expect(onMove).toBeTypeOf('function');
    unmount();
    expect(remove).toHaveBeenCalledWith('pointermove', onMove);
    add.mockRestore();
    remove.mockRestore();
  });

  it('opens a requested tool as a visitor until it is pinned', () => {
    const requests: unknown[] = [];
    const listener = (event: Event) => requests.push((event as CustomEvent).detail);
    window.addEventListener(OPEN_TOOL_PANEL_EVENT, listener);
    mountRail();
    act(() => requestToolPanel('timer'));
    window.removeEventListener(OPEN_TOOL_PANEL_EVENT, listener);
    expect(requests).toEqual([{ tool: 'timer', pin: false }]);

    const button = within(rail()).getByRole('button', { name: 'Stage timer' });
    expect(button.hasAttribute('data-visiting')).toBe(true);
    const panel = screen.getByRole('region', { name: 'Stage timer panel' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Pin Stage timer to the rail' }));
    expect(isToolPinned('timer')).toBe(true);
    expect(button.hasAttribute('data-visiting')).toBe(false);
  });

  it('closes on Escape and gives focus back to the tool’s button', async () => {
    mountRail();
    act(() => requestToolPanel('notes', { pin: true }));
    const panel = screen.getByRole('region', { name: 'Session notes panel' });
    const close = within(panel).getByRole('button', { name: 'Close Session notes' });
    close.focus();
    fireEvent.keyDown(close, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: 'Session notes panel' })).toBeNull();
    await act(() => new Promise((resolve) => requestAnimationFrame(resolve)));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /Open board tools/ }));
  });

  it('puts the tool’s real results on the board', () => {
    const { onDropResults, notify } = mountRail({}, true);
    act(() => requestToolPanel('notes', { pin: true }));
    fireEvent.click(screen.getByRole('button', { name: /Results to board/ }));
    expect(onDropResults).toHaveBeenCalledTimes(1);
    const [tool, results] = onDropResults.mock.calls[0] as unknown as [
      { id: string },
      { cards: { body: string }[] },
    ];
    expect(tool.id).toBe('notes');
    expect(results.cards.some((card) => card.body.includes('Ship the rail'))).toBe(true);
    expect(notify).toHaveBeenCalled();
  });

  it('shows nothing to a candidate', () => {
    mountRail({ hidden: true, unavailable: true });
    expect(screen.queryByRole('button', { name: 'Pin a tool' })).toBeNull();
    expect(getRailSnapshot(runtime)).toMatchObject({ present: true, available: false });
  });

  it('gives the right edge to the comments panel when it opens', () => {
    mountRail();
    act(() => requestToolPanel('notes', { pin: true }));
    expect(screen.getByRole('region', { name: 'Session notes panel' })).toBeTruthy();
    act(() => {
      window.dispatchEvent(new CustomEvent(REVEAL_CARD_COMMENTS_EVENT, { detail: {} }));
    });
    expect(screen.queryByRole('region', { name: 'Session notes panel' })).toBeNull();
  });

  it('puts its picker and menu on the page, outside the rail’s clipping box', () => {
    mountRail();
    fireEvent.click(within(rail()).getByRole('button', { name: 'Pin a tool' }));
    const picker = screen.getByRole('dialog', { name: 'Pin tools' });
    expect(picker.parentElement).toBe(document.body);
    fireEvent.keyDown(picker, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Pin tools' })).toBeNull();

    act(() => requestToolPanel('notes', { pin: true }));
    fireEvent.contextMenu(within(rail()).getByRole('button', { name: 'Session notes' }));
    const menu = screen.getByRole('menu', { name: 'Session notes options' });
    expect(menu.parentElement).toBe(document.body);
  });

  it('moves through its menu with the arrow keys', () => {
    mountRail();
    act(() => requestToolPanel('notes', { pin: true }));
    fireEvent.contextMenu(within(rail()).getByRole('button', { name: 'Session notes' }));
    const menu = screen.getByRole('menu', { name: 'Session notes options' });
    const items = within(menu).getAllByRole('menuitem');
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(items[0]!, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[1]);
    fireEvent.keyDown(items[1]!, { key: 'End' });
    expect(document.activeElement).toBe(items.at(-1));
    fireEvent.keyDown(items.at(-1)!, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[0]);
  });

  it('calls the board’s latest callbacks after the board re-renders', () => {
    const first = vi.fn();
    const latest = vi.fn();
    const tree = (notify: (message: string) => void) => (
      <ToolkitRoomScope>
        <ToolkitStoreProvider tools={TOOLKIT_TOOLS}>
          <div>
            <IdeaBoardToolRail
              doc={null}
              shared={false}
              facilitator
              canEdit
              selfId="host-1"
              selfName="Hana"
              hidden={false}
              notify={notify}
              onOpenFull={() => undefined}
              onDropResults={() => 1}
            />
          </div>
        </ToolkitStoreProvider>
      </ToolkitRoomScope>
    );
    const { rerender } = render(tree(first));
    act(() => requestToolPanel('notes', { pin: true }));
    rerender(tree(latest));
    fireEvent.contextMenu(within(rail()).getByRole('button', { name: 'Session notes' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Unpin' }));
    expect(first).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledWith('Unpinned Session notes');
  });

  it('omits the duplicate toolkit session button and routes Go live without a name to Collaboration Hub', async () => {
    const { useCollabBridgeStore } = await import('@/store/collab');
    useCollabBridgeStore.setState({ hubOpen: false });
    mountRail({ selfName: '' });
    expect(within(rail()).queryByRole('button', { name: /^Session, people and chat/ })).toBeNull();
    act(() => requestToolPanel('polls'));
    fireEvent.click(screen.getByRole('button', { name: /Go live/ }));
    expect(useCollabBridgeStore.getState().hubOpen).toBe(true);
  });
});

describe('the shared rail', () => {
  it('lets the host pin a tool for everyone, which a guest cannot unpin', () => {
    const doc = new Y.Doc();
    mountRail({ doc, shared: true });
    act(() => requestToolPanel('polls', { pin: true }));
    fireEvent.click(screen.getByRole('button', { name: /Pin for everyone/ }));
    expect(readSharedRail(doc).pins).toEqual(['polls']);
    cleanup();
    act(() => openToolPanel(null));
    unpinTool('polls');

    mountRail({ doc, shared: true, facilitator: false, selfId: 'guest-1' });
    const button = within(rail()).getByRole('button', { name: 'Live polls (pinned for everyone)' });
    fireEvent.click(button);
    const panel = screen.getByRole('region', { name: 'Live polls panel' });
    expect(
      (
        within(panel).getByRole('button', {
          name: 'Live polls is pinned for everyone',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(within(panel).queryByRole('button', { name: /Pin for everyone/ })).toBeNull();
  });

  it('opens a host-pinned tool from a guest picker without creating a personal pin', () => {
    const doc = new Y.Doc();
    writeSharedPins(doc, ['polls']);
    mountRail({ doc, shared: true, facilitator: false, selfId: 'guest-1' });
    fireEvent.click(within(rail()).getByRole('button', { name: 'Pin a tool' }));
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Pin tools' })).getByRole('button', {
        name: 'Live polls',
      }),
    );
    expect(screen.getByRole('region', { name: 'Live polls panel' })).toBeTruthy();
    expect(
      JSON.parse(localStorage.getItem('linear-pad:board-tool-rail') || '{}').pins || [],
    ).not.toContain('polls');
  });

  it('never unpins a pin for everyone from the host’s own pin control', () => {
    const doc = new Y.Doc();
    writeSharedPins(doc, ['polls']);
    mountRail({ doc, shared: true });
    const button = within(rail()).getByRole('button', { name: 'Live polls (pinned for everyone)' });
    fireEvent.contextMenu(button);
    const menu = screen.getByRole('menu', { name: 'Live polls options' });
    const own = within(menu).getByRole('menuitem', { name: 'Pinned for everyone' });
    expect((own as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Unpin for everyone' }));
    expect(readSharedRail(doc).pins).toEqual([]);
  });

  it('offers a board’s session in the tool strip only while whoever put it up is on the board', () => {
    const doc = new Y.Doc();
    sharedRailMap(doc).set('session', { code: 'GONE', by: 'host-left' });
    mountRail({ doc, shared: true, facilitator: false, selfId: 'guest-1' });
    act(() => requestToolPanel('polls'));
    const panel = screen.getByRole('region', { name: 'Live polls panel' });
    expect(within(panel).queryByRole('button', { name: /Join/ })).toBeNull();
    expect(within(panel).getByRole('button', { name: /Go live/ })).toBeTruthy();
  });

  it('opens the tool the host shows everyone, once', () => {
    const doc = new Y.Doc();
    const { notify } = mountRail({ doc, shared: true, facilitator: false, selfId: 'guest-1' });
    act(() =>
      writeSpotlight(doc, { tool: 'retro', by: 'host-1', name: 'Hana', at: Date.now() + 1 }),
    );
    expect(screen.getByRole('region', { name: 'Retro board panel' })).toBeTruthy();
    expect(notify).toHaveBeenCalledWith('Hana opened Retro board for everyone');

    act(() => openToolPanel(null));
    act(() => sharedRailMap(doc).set('pins', ['retro']));
    expect(screen.queryByRole('region', { name: 'Retro board panel' })).toBeNull();
  });

  it('ignores its own "show everyone"', () => {
    const doc = new Y.Doc();
    mountRail({ doc, shared: true });
    act(() =>
      writeSpotlight(doc, { tool: 'retro', by: 'host-1', name: 'Hana', at: Date.now() + 1 }),
    );
    expect(screen.queryByRole('region', { name: 'Retro board panel' })).toBeNull();
  });
});

describe('the shared rail, hardened', () => {
  it('takes down a session or "show everyone" posted in the host’s name that the host never sent', () => {
    const doc = new Y.Doc();
    // The host's tab (host-1) is not live and showed nothing: both entries are someone else's.
    sharedRailMap(doc).set('session', { code: 'ULPTFXD44ZJT', by: 'host-1' });
    sharedRailMap(doc).set('spotlight', { tool: 'retro', by: 'host-1', name: 'Hana', at: 5 });
    mountRail({ doc, shared: true });
    expect(readSharedRail(doc).session).toBeNull();
    expect(readSharedRail(doc).spotlight).toBeNull();
  });

  it('keeps the session it was live in across a reload, while it rejoins', () => {
    const doc = new Y.Doc();
    sessionStorage.setItem('lp-toolkit-room', 'ULPTFXD44ZJT');
    try {
      sharedRailMap(doc).set('session', { code: 'ULPTFXD44ZJT', by: 'host-1' });
      mountRail({ doc, shared: true });
      expect(readSharedRail(doc).session).toEqual({ code: 'ULPTFXD44ZJT', by: 'host-1' });
    } finally {
      sessionStorage.clear();
    }
  });

  it('ignores a "show everyone" from a teammate who is not the board host', () => {
    const doc = new Y.Doc();
    const collab = {
      isCollaborating: true,
      isHost: false,
      role: 'player',
      room: 'room-1',
      self: { id: 'guest-1', name: 'Gus' },
      players: [
        { id: 'host-1', name: 'Hana', role: 'host' },
        { id: 'guest-1', name: 'Gus', role: 'player' },
        { id: 'guest-2', name: 'Gia', role: 'player' },
      ],
      spectators: [],
      session: { kind: 'interview' },
    } as unknown as CanvasCollabApi;
    const notify = vi.fn();
    render(
      <CanvasCollabContext.Provider value={collab}>
        <ToolkitRoomScope>
          <ToolkitStoreProvider tools={TOOLKIT_TOOLS}>
            <IdeaBoardToolRail
              doc={doc}
              shared
              facilitator={false}
              canEdit
              selfId="guest-1"
              selfName="Gus"
              hidden={false}
              notify={notify}
              onOpenFull={vi.fn()}
              onDropResults={vi.fn(() => 1)}
            />
          </ToolkitStoreProvider>
        </ToolkitRoomScope>
      </CanvasCollabContext.Provider>,
    );
    act(() =>
      writeSpotlight(doc, { tool: 'retro', by: 'guest-2', name: 'The host', at: Date.now() }),
    );
    expect(screen.queryByRole('region', { name: 'Retro board panel' })).toBeNull();
    expect(notify).not.toHaveBeenCalled();
    act(() => writeSpotlight(doc, { tool: 'retro', by: 'host-1', name: 'Hana', at: Date.now() }));
    expect(screen.getByRole('region', { name: 'Retro board panel' })).toBeTruthy();
  });
});

function collabFor(kind: 'solo' | 'interview', boardPurpose?: 'study'): CanvasCollabApi {
  const live = kind !== 'solo';
  return {
    isCollaborating: live,
    isHost: true,
    role: 'host',
    room: live ? 'room-1' : null,
    self: { id: 'host-1', name: 'Hana' },
    players: [],
    spectators: [],
    session: { kind, ...(boardPurpose ? { boardPurpose } : {}) },
  } as unknown as CanvasCollabApi;
}

/** The stage's rail and mode dock, in Interview mode, on a board in `collab`'s state. */
function BoardWithDock({ collab }: { collab: CanvasCollabApi }) {
  return (
    <CanvasCollabContext.Provider value={collab}>
      <ToolkitRoomScope>
        <ToolkitStoreProvider tools={TOOLKIT_TOOLS}>
          <div>
            <IdeaBoardToolRail
              doc={null}
              shared={false}
              facilitator
              canEdit
              selfId="host-1"
              selfName="Hana"
              hidden={false}
              notify={vi.fn()}
              onOpenFull={vi.fn()}
              onDropResults={vi.fn(() => 1)}
            />
          </div>
          <BoardModeDock mode={getBoardMode('interview')} />
        </ToolkitStoreProvider>
      </ToolkitRoomScope>
    </CanvasCollabContext.Provider>
  );
}

const dockPanel = () => screen.getByRole('button', { name: /Choose .* panel; current/ });
const chooseDockPanel = (name: string) => {
  fireEvent.click(dockPanel());
  fireEvent.click(screen.getByRole('menuitemcheckbox', { name }));
};

describe('interviewer tools the mode dock serves', () => {
  // The dock's forms are code-split: load them so a render shows them at once.
  beforeEach(() => loadIdeaInterviewBodies(runtime));

  it('open the studio session’s panel in the dock on a live interview, never the rail’s copy', () => {
    const { rerender } = render(
      <RuntimeProvider runtime={runtime}>
        <BoardWithDock collab={collabFor('solo')} />
      </RuntimeProvider>,
    );
    // A solo prep board has no studio session: the rail keeps its own scorecard.
    act(() => requestToolPanel('rubric', { pin: true }, runtime));
    expect(screen.getByRole('region', { name: 'Scorecard panel' })).toBeTruthy();

    // Going live hands the open scorecard to the dock's, the one the debrief reads.
    rerender(
      <RuntimeProvider runtime={runtime}>
        <BoardWithDock collab={collabFor('interview')} />
      </RuntimeProvider>,
    );
    expect(screen.queryByRole('region', { name: 'Scorecard panel' })).toBeNull();
    expect(dockPanel().textContent).toContain('Scorecard');
    expect(screen.getByText('Private scorecard — saves automatically.')).toBeTruthy();
    // Panel calibration rides with the scorecard the dock serves.
    expect(screen.getByRole('region', { name: 'Panel calibration' })).toBeTruthy();

    // The rail's pinned button opens the dock's scorecard too.
    fireEvent.click(screen.getByRole('button', { name: 'Close panel' }));
    expect(
      screen
        .getByRole('complementary', { name: /interview facilitator dock/i })
        .hasAttribute('data-minimized'),
    ).toBe(true);
    fireEvent.click(within(rail()).getByRole('button', { name: 'Scorecard' }));
    expect(dockPanel().textContent).toContain('Scorecard');
    expect(
      screen
        .getByRole('complementary', { name: /interview facilitator dock/i })
        .hasAttribute('data-minimized'),
    ).toBe(false);
    expect(screen.queryByRole('region', { name: 'Scorecard panel' })).toBeNull();

    // So does any other way in (the palette, a card), for the question bank as well.
    act(() => openToolPanel('questions'));
    expect(dockPanel().textContent).toContain('Question bank');
    expect(screen.queryByRole('region', { name: 'Question bank panel' })).toBeNull();
    expect(localStorage.getItem('linear-pad:scorecard-draft')).toBeNull();
  });

  it('leave a study board’s rail tools as they are, even in Interview mode', () => {
    render(<BoardWithDock collab={collabFor('interview', 'study')} />);
    act(() => requestToolPanel('rubric', { pin: true }));
    expect(screen.getByRole('region', { name: 'Scorecard panel' })).toBeTruthy();
    expect(dockPanel().textContent).not.toContain('Scorecard');
  });
});

function SeedRetroAction() {
  const { dispatch } = useToolkitTool(RETRO_TOOL);
  useEffect(() => {
    dispatch({ type: 'addAction', id: 'a1', text: 'Fix flaky deploys', ownerName: 'Hana' });
  }, [dispatch]);
  return null;
}

describe('the retro dock', () => {
  it('puts the retro’s action items on the board and says how many landed', () => {
    const pushed: number[] = [];
    const board = (event: Event) => {
      const detail = (event as CustomEvent<{ notes: unknown[]; added?: number }>).detail;
      pushed.push(detail.notes.length);
      detail.added = detail.notes.length;
    };
    act(() =>
      publishRailSnapshot({
        tools: new Set(),
        shared: EMPTY_SHARED_RAIL,
        sharedLayer: false,
        present: true,
        canEdit: true,
        available: true,
      }),
    );
    render(
      <CanvasCollabContext.Provider value={collabFor('solo')}>
        <ToolkitRoomScope>
          <ToolkitStoreProvider tools={TOOLKIT_TOOLS}>
            <SeedRetroAction />
            <BoardModeDock mode={getBoardMode('retro')} />
          </ToolkitStoreProvider>
        </ToolkitRoomScope>
      </CanvasCollabContext.Provider>,
    );
    chooseDockPanel('Action items');
    window.addEventListener('linear-pad:push-notes-to-board', board);
    try {
      fireEvent.click(screen.getByRole('button', { name: /Results to board/ }));
    } finally {
      window.removeEventListener('linear-pad:push-notes-to-board', board);
      act(() =>
        publishRailSnapshot({ tools: new Set(), shared: EMPTY_SHARED_RAIL, sharedLayer: false }),
      );
    }
    expect(pushed).toEqual([1]);
    expect(screen.getByRole('status').textContent).toBe('Added 1 card');
  });
});

describe('boardToolRail', () => {
  it('never shares a private tool and drops junk', () => {
    const doc = new Y.Doc();
    writeSharedPins(doc, ['polls', 'rubric', 'polls', 'nope' as never]);
    expect(readSharedRail(doc).pins).toEqual(['polls']);
    sharedRailMap(doc).set('session', { code: 42 });
    expect(readSharedRail(doc).session).toBeNull();
  });

  it('lets the facilitator replace a session whose host left the board', () => {
    const stale = { code: 'OLD1', by: 'closed-tab' };
    const viewer = { selfId: 'host-2', published: null, peers: [{ id: 'guest-1' }] };
    expect(canReplaceRailSession(stale, { ...viewer, facilitator: true })).toBe(true);
    // Anyone else leaves it alone, and nobody takes over a session whose host is here.
    expect(canReplaceRailSession(stale, { ...viewer, facilitator: false })).toBe(false);
    const live = { code: 'LIVE', by: 'guest-1' };
    expect(canReplaceRailSession(live, { ...viewer, facilitator: true })).toBe(false);
    expect(canReplaceRailSession(null, { ...viewer, facilitator: false })).toBe(true);
    expect(canReplaceRailSession(live, { ...viewer, published: 'LIVE', facilitator: false })).toBe(
      true,
    );
  });

  it('orders shared pins first, then personal ones, then a visitor', () => {
    expect(railOrder(['retro'], ['timer', 'retro'], 'polls')).toEqual(['retro', 'timer', 'polls']);
    expect(railOrder([], ['timer'], 'timer')).toEqual(['timer']);
  });
});
