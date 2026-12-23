/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { TOOL_NODE } from './IdeaToolCardBody';
import type { IdeaNote } from './ideaBoardDocument';
import type { IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import {
  POKER_RAIL_ID,
  POKER_TOOLS_VIEW_ID,
  resetPokerMounts,
  usePokerMount,
} from '../toolkit/pokerMountLock';

const state = vi.hoisted(() => ({
  store: null as null | {
    room: { live: boolean; isHost: boolean; roomCode: string | null; peers: unknown[] };
  },
  connect: vi.fn(),
  status: 'idle',
}));
vi.mock('../toolkit/toolkitStore', () => ({
  useToolkitStoreOptional: () => state.store,
}));
vi.mock('@/surfaces/collaboration/realtime', () => ({
  useGameRoom: () => ({ connect: state.connect, status: state.status }),
}));
vi.mock('../planning-poker/playerName', () => ({ readPlayerName: () => 'Ada' }));
vi.mock('../toolkit/ToolkitToolView', () => ({
  ToolkitToolView: ({
    tool,
    active,
    inCard,
  }: {
    tool: string;
    active: boolean;
    inCard: boolean;
  }) => (
    <p>
      {tool} view {active ? 'focused' : 'idle'} {inCard ? 'in card' : ''}
      <button tabIndex={0} type="button">
        inner
      </button>
    </p>
  ),
}));

function makeProps(meta: Record<string, unknown>, far = false) {
  const note = { id: 'n1', kind: 'tool', title: '', meta } as unknown as IdeaNote;
  const board = { canEdit: true, setNoteMeta: vi.fn() } as unknown as IdeaBoardApi;
  const env = { openTool: vi.fn(), selfName: () => 'Host' } as unknown as IdeaNodeEnv;
  return {
    note,
    board,
    env,
    editing: false,
    setEditing: vi.fn(),
    selected: false,
    far,
  } satisfies IdeaNodeBodyProps;
}

const Body = TOOL_NODE.Body;
const solo = () => ({ room: { live: false, isHost: false, roomCode: null, peers: [] } });

describe('tool node', () => {
  let runtime: AppRuntime;

  beforeEach(() => {
    runtime = createTestRuntime();
    state.store = solo();
    state.status = 'idle';
    state.connect.mockReset();
  });
  afterEach(() => act(() => resetPokerMounts(runtime)));

  it('runs its tool in a no-drag body that turns keys on only while focused', () => {
    const { container } = render(<Body {...makeProps({ tool: 'timer' })} />);
    expect(screen.getByText(/timer view idle in card/)).toBeTruthy();
    expect(container.querySelector('.idea-tool')?.classList.contains('nodrag')).toBe(true);
    act(() => screen.getByRole('button', { name: 'inner' }).focus());
    expect(screen.getByText(/timer view focused/)).toBeTruthy();
  });

  it('says where tools run when the board has no toolkit', () => {
    state.store = null;
    render(<Body {...makeProps({ tool: 'retro' })} />);
    expect(screen.getByText('Session tools run on the interview board.')).toBeTruthy();
  });

  it('offers to go live when solo, through the full view', () => {
    const props = makeProps({ tool: 'polls' });
    render(<Body {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Go live' }));
    expect(props.env.openTool).toHaveBeenCalledWith('polls', { fullView: true });
  });

  it('advertises the host’s live session on the card and takes it down on leave', () => {
    state.store = { room: { live: true, isHost: true, roomCode: 'ABCD', peers: [{}, {}] } };
    const props = makeProps({ tool: 'notes' });
    const view = render(<Body {...props} />);
    expect(screen.getByText(/Live · ABCD · you host/)).toBeTruthy();
    expect(props.board.setNoteMeta).toHaveBeenCalledWith(
      'n1',
      { session: 'ABCD', sessionBy: null },
      { untracked: true },
    );

    state.store = solo();
    view.rerender(
      <Body {...{ ...props, note: { ...props.note, meta: { tool: 'notes', session: 'ABCD' } } }} />,
    );
    expect(props.board.setNoteMeta).toHaveBeenLastCalledWith(
      'n1',
      { session: null, sessionBy: null },
      { untracked: true },
    );
  });

  it('lets someone on the board join the advertised session', () => {
    render(<Body {...makeProps({ tool: 'notes', session: 'WXYZ' })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(state.connect).toHaveBeenCalledWith('WXYZ', 'Ada', { capacity: 8 });
  });

  it('shows one Planning Poker table: a second card or the open Tools view points to it', () => {
    const first = render(
      <RuntimeProvider runtime={runtime}>
        <Body {...makeProps({ tool: 'poker' })} />
      </RuntimeProvider>,
    );
    const second = render(
      <RuntimeProvider runtime={runtime}>
        <Body
          {...{
            ...makeProps({ tool: 'poker' }),
            note: { id: 'n2', kind: 'tool', meta: { tool: 'poker' } } as unknown as IdeaNote,
          }}
        />
      </RuntimeProvider>,
    );
    const inSecond = within(second.container);
    expect(inSecond.getByText('Planning poker is open in another card')).toBeTruthy();
    fireEvent.click(inSecond.getByRole('button', { name: 'Bring it here' }));
    expect(inSecond.queryByText('Planning poker is open in another card')).toBeNull();
    expect(
      within(first.container).getByText('Planning poker is open in another card'),
    ).toBeTruthy();
    second.unmount();

    function ToolsView() {
      usePokerMount(POKER_TOOLS_VIEW_ID, true, 2);
      return null;
    }
    render(
      <RuntimeProvider runtime={runtime}>
        <ToolsView />
      </RuntimeProvider>,
    );
    expect(screen.getByText('Planning poker is open in the Tools view')).toBeTruthy();
  });

  it('points a poker card at the tool rail while the rail’s panel holds the table', () => {
    function RailPanel() {
      usePokerMount(POKER_RAIL_ID, true, 2.5);
      return null;
    }
    const card = render(
      <RuntimeProvider runtime={runtime}>
        <Body {...makeProps({ tool: 'poker' })} />
      </RuntimeProvider>,
    );
    expect(screen.getByText(/poker view/)).toBeTruthy();
    const panel = render(
      <RuntimeProvider runtime={runtime}>
        <RailPanel />
      </RuntimeProvider>,
    );
    const inCard = within(card.container);
    expect(inCard.getByText('Planning poker is open in the tool rail')).toBeTruthy();
    // The card cannot take it back from the open panel: no button that does nothing.
    expect(inCard.queryByRole('button', { name: 'Bring it here' })).toBeNull();
    expect(inCard.queryByText(/poker view/)).toBeNull();
    panel.unmount();
    expect(inCard.getByText(/poker view/)).toBeTruthy();
  });

  it('shows the tool name when zoomed far out and opens the full view', () => {
    const props = makeProps({ tool: 'retro' }, true);
    render(<Body {...props} />);
    expect(screen.getByText('Retro board')).toBeTruthy();
    TOOL_NODE.actions?.(props)
      .find((action) => action.id === 'tool-open-full')
      ?.run();
    expect(props.env.openTool).toHaveBeenCalledWith('retro', { fullView: true });
  });

  it('runs the tool only once the card is first seen up close, then keeps it', () => {
    const props = makeProps({ tool: 'poker' });
    const view = render(<Body {...props} onStage={false} />);
    expect(screen.queryByText(/poker view/)).toBeNull();
    // An unseen poker card never claims the one table.
    expect(screen.queryByText(/Opening/)).toBeNull();
    view.rerender(<Body {...props} onStage />);
    expect(screen.getByText(/poker view/)).toBeTruthy();
    view.rerender(<Body {...props} onStage={false} />);
    expect(screen.getByText(/poker view/)).toBeTruthy();
  });

  it('keeps its own code over a reload, so the board can bring its host back in', () => {
    state.store = { room: { live: false, isHost: false, roomCode: null, peers: [] } };
    const props = makeProps({ tool: 'notes', session: 'OLD', sessionBy: 'me' });
    const env = { ...props.env, selfId: () => 'me' } as IdeaNodeEnv;
    render(<Body {...props} env={env} />);
    expect(props.board.setNoteMeta).not.toHaveBeenCalled();
  });

  it('puts the tool’s results on the board beside its card', () => {
    state.store = {
      room: { live: false, isHost: true, roomCode: null, peers: [] },
      states: {
        notes: {
          agenda: [],
          decisions: [
            {
              id: 'd1',
              text: 'Ship it',
              authorName: 'Ada',
              authorId: 'a',
              createdAt: 1,
              done: false,
              ownerName: '',
            },
          ],
          actions: [],
          parking: [],
          asked: [],
        },
      },
    } as never;
    const props = makeProps({ tool: 'notes' });
    const addLinkedMany = vi.fn(() => ['r1']);
    const notify = vi.fn();
    const env = { ...props.env, addLinkedMany, notify } as unknown as IdeaNodeEnv;
    const board = { ...props.board, checkpoint: vi.fn() } as unknown as IdeaBoardApi;
    render(<Body {...props} env={env} board={board} />);
    fireEvent.click(screen.getByRole('button', { name: 'Put Session notes results on the board' }));
    expect(addLinkedMany).toHaveBeenCalledWith(
      'n1',
      [
        {
          preset: expect.objectContaining({ kind: 'idea', title: 'Decisions', body: '• Ship it' }),
          label: 'result',
        },
      ],
      'right',
    );
    expect(notify).toHaveBeenCalledWith('Added “Decisions” to the board');
  });

  it('says why a tool has no results to put on the board', () => {
    state.store = {
      room: { live: false, isHost: true, roomCode: null, peers: [] },
      states: {},
    } as never;
    const props = makeProps({ tool: 'polls' });
    const notify = vi.fn();
    const env = { ...props.env, addLinkedMany: vi.fn(), notify } as unknown as IdeaNodeEnv;
    render(<Body {...props} env={env} />);
    fireEvent.click(screen.getByRole('button', { name: 'Put Live polls results on the board' }));
    expect(notify).toHaveBeenCalledWith('Nothing to share yet.');
  });

  it('never overwrites another host’s session code', () => {
    state.store = { room: { live: true, isHost: true, roomCode: 'MINE', peers: [] } };
    const props = makeProps({ tool: 'notes', session: 'THEIRS' });
    render(<Body {...props} />);
    expect(props.board.setNoteMeta).not.toHaveBeenCalled();
  });

  it('says when an advertised session has ended and lets an editor clear it', () => {
    const props = makeProps({ tool: 'notes', session: 'GONE' });
    const view = render(<Body {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    state.status = 'error';
    view.rerender(<Body {...props} />);
    expect(screen.getByText('Couldn’t join session GONE')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(props.board.setNoteMeta).toHaveBeenCalledWith(
      'n1',
      { session: null, sessionBy: null },
      { untracked: true },
    );
  });

  it('keeps poker keys working after the table comes back from the Tools view', () => {
    function ToolsView({ on }: { on: boolean }) {
      usePokerMount(POKER_TOOLS_VIEW_ID, on, 2);
      return null;
    }
    const tools = render(
      <RuntimeProvider runtime={runtime}>
        <ToolsView on />
      </RuntimeProvider>,
    );
    render(
      <RuntimeProvider runtime={runtime}>
        <Body {...makeProps({ tool: 'poker' })} />
      </RuntimeProvider>,
    );
    expect(screen.getByText('Planning poker is open in the Tools view')).toBeTruthy();
    tools.rerender(
      <RuntimeProvider runtime={runtime}>
        <ToolsView on={false} />
      </RuntimeProvider>,
    );
    act(() => screen.getByRole('button', { name: 'inner' }).focus());
    expect(screen.getByText(/poker view focused/)).toBeTruthy();
  });
});
