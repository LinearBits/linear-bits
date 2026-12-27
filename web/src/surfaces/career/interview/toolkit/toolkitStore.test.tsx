/** @vitest-environment happy-dom */
import { isRecord } from '@/lib/utils/isRecord';
import { act, cleanup, render, screen, fireEvent, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import {
  GameRoomProvider,
  RoomCommsProvider,
  useGameRoom,
} from '@/surfaces/collaboration/realtime';
import {
  ToolkitStoreProvider,
  useToolkitTool,
  type ToolDef,
  type ToolkitLocalScope,
} from './toolkitStore';
import {
  DEFAULT_TIMER_TEMPLATE_ID,
  STUDY_TIMER_TEMPLATE_ID,
  TIMER_TOOL,
  initialTimerState,
} from './timer/timerLogic';
import { CALIBRATION_TOOL } from './calibration/calibrationLogic';
import { POLLS_TOOL, type Poll } from './polls/pollsLogic';
import { PULSE_TOOL } from './pulse/pulseLogic';

type CounterState = { count: number; by: string[] };
type CounterAction = { type: 'inc' };

const COUNTER: ToolDef<CounterState, CounterAction> = {
  slot: 'counter',
  initial: () => ({ count: 0, by: [] }),
  isState: (v): v is CounterState =>
    isRecord(v) && typeof v.count === 'number' && Array.isArray(v.by),
  isAction: (v): v is CounterAction => isRecord(v) && v.type === 'inc',
  reduce: (state, _action, ctx) => ({ count: state.count + 1, by: [...state.by, ctx.fromName] }),
};

type SecretState = { shown: string; secret: string };
type SecretAction = { type: 'set'; secret: string };

/** A tool whose `secret` never leaves the host. */
const SECRET: ToolDef<SecretState, SecretAction> = {
  slot: 'secret',
  initial: () => ({ shown: 'hello', secret: '' }),
  isState: (v): v is SecretState =>
    isRecord(v) && typeof v.shown === 'string' && typeof v.secret === 'string',
  isAction: (v): v is SecretAction =>
    isRecord(v) && v.type === 'set' && typeof v.secret === 'string',
  reduce: (state, action) => ({ ...state, secret: action.secret }),
  publish: (state) => ({ ...state, secret: '' }),
};

const sent: string[] = [];
let hostWelcomeState: unknown = null;
let guestWelcomeState: unknown = null;
/** The relay's clock in the welcome frame; absent, the room's clock offset stays unknown. */
let welcomeNow: number | undefined;
let socket: FakeSocket | null = null;

class FakeSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  readyState = FakeSocket.CONNECTING;
  url: string;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(url: string) {
    this.url = url;
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    socket = this;
    const asHost = !url.includes('guest');
    queueMicrotask(() => {
      this.readyState = FakeSocket.OPEN;
      this.onopen?.();
      this.onmessage?.({
        data: JSON.stringify({
          t: 'welcome',
          self: asHost
            ? { id: 'ada', name: 'Ada', role: 'host' }
            : { id: 'bea', name: 'Bea', role: 'guest' },
          players: [
            { id: 'ada', name: 'Ada', role: 'host' },
            { id: 'bea', name: 'Bea', role: 'guest' },
          ],
          spectators: [],
          capacity: 8,
          state: asHost
            ? hostWelcomeState
            : (guestWelcomeState ?? { tk: { counter: { count: 4, by: ['Ada'] } } }),
          now: welcomeNow,
        }),
      });
    });
  }
  send(frame: string) {
    sent.push(frame);
  }
  close() {
    this.readyState = FakeSocket.CLOSED;
    this.onclose?.();
  }
  receive(message: unknown) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
}

function Secret() {
  const { state, dispatch } = useToolkitTool(SECRET);
  return (
    <div>
      <span data-testid="secret">{state.secret}</span>
      <button
        tabIndex={0}
        type="button"
        onClick={() => dispatch({ type: 'set', secret: 's3cret' })}
      >
        set secret
      </button>
    </div>
  );
}

function Counter({ connectAs }: { connectAs?: 'host' | 'guest' | undefined }) {
  const { state, dispatch, room } = useToolkitTool(COUNTER);
  return (
    <div>
      <Secret />
      <span data-testid="count">{state.count}</span>
      <span data-testid="by">{state.by.join(',')}</span>
      <span data-testid="role">{room.solo ? 'solo' : room.isHost ? 'host' : 'guest'}</span>
      <button tabIndex={0} type="button" onClick={() => dispatch({ type: 'inc' })}>
        inc
      </button>
      <ConnectButton as={connectAs} />
    </div>
  );
}

function ConnectButton({ as }: { as?: 'host' | 'guest' | undefined }) {
  const { connect } = useGameRoom();
  if (!as) return null;
  return (
    <button
      tabIndex={0}
      type="button"
      onClick={() => connect('ABCD', as === 'host' ? 'Ada' : 'guest')}
    >
      connect
    </button>
  );
}

function Harness({ connectAs }: { connectAs?: 'host' | 'guest' | undefined }) {
  return (
    <GameRoomProvider>
      <RoomCommsProvider>
        <ToolkitStoreProvider tools={[COUNTER, SECRET]}>
          <Counter connectAs={connectAs} />
        </ToolkitStoreProvider>
      </RoomCommsProvider>
    </GameRoomProvider>
  );
}

async function flush() {
  await act(async () => {
    await new Promise<void>((resolve) => queueMicrotask(resolve));
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  });
}

afterEach(() => {
  // Unmount first: the store writes its last state to storage as it goes.
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  sent.length = 0;
  socket = null;
  hostWelcomeState = null;
  guestWelcomeState = null;
  welcomeNow = undefined;
});

describe('ToolkitStoreProvider', () => {
  it('reduces locally in solo mode and persists across mounts', () => {
    const { unmount } = render(<Harness />);
    expect(screen.getByTestId('role').textContent).toBe('solo');
    fireEvent.click(screen.getByText('inc'));
    fireEvent.click(screen.getByText('inc'));
    expect(screen.getByTestId('count').textContent).toBe('2');
    unmount();
    render(<Harness />);
    expect(screen.getByTestId('count').textContent).toBe('2');
  });

  it('a store that mounts while another holds a pending write reads that write', () => {
    const runtime = createTestRuntime();
    render(
      <RuntimeProvider runtime={runtime}>
        <Harness />
      </RuntimeProvider>,
    );
    fireEvent.click(screen.getAllByText('inc')[0]!);
    // A canvas switch mounts the next board before the old one unmounts.
    const next = render(
      <RuntimeProvider runtime={runtime}>
        <Harness />
      </RuntimeProvider>,
    );
    expect(within(next.container).getByTestId('count').textContent).toBe('1');
  });

  it('as host: seeds a fresh room, folds guest frames and republishes the tree', async () => {
    vi.stubGlobal('WebSocket', FakeSocket);
    render(<Harness connectAs="host" />);
    fireEvent.click(screen.getByText('inc'));
    fireEvent.click(screen.getByText('connect'));
    await flush();
    expect(screen.getByTestId('role').textContent).toBe('host');
    const seed = sent.map((f) => JSON.parse(f)).find((f) => f.t === 'state');
    expect(seed?.d?.tk?.counter).toEqual({ count: 1, by: ['You'] });

    act(() => {
      socket!.receive({ t: 'relay', from: 'bea', d: { __tk: 'counter', a: { type: 'inc' } } });
      socket!.receive({ t: 'relay', from: 'bea', d: { __tk: 'counter', a: { type: 'bogus' } } });
      socket!.receive({ t: 'relay', from: 'bea', d: { __tk: 'other', a: { type: 'inc' } } });
    });
    expect(screen.getByTestId('count').textContent).toBe('2');
    expect(screen.getByTestId('by').textContent).toBe('You,Bea');
    const last = sent
      .map((f) => JSON.parse(f))
      .filter((f) => f.t === 'state')
      .at(-1);
    expect(last.d.tk.counter.count).toBe(2);
  });

  it('as guest: mirrors the room tree and sends actions as frames', async () => {
    vi.stubGlobal('WebSocket', FakeSocket);
    render(<Harness connectAs="guest" />);
    fireEvent.click(screen.getByText('connect'));
    await flush();
    expect(screen.getByTestId('role').textContent).toBe('guest');
    expect(screen.getByTestId('count').textContent).toBe('4');
    fireEvent.click(screen.getByText('inc'));
    const relay = sent.map((f) => JSON.parse(f)).find((f) => f.t === 'relay' && f.d?.__tk);
    expect(relay?.d).toEqual({ __tk: 'counter', a: { type: 'inc' } });
    // Only the host folds a guest's action: the frame is not for the room.
    expect(relay?.to).toBe('host');
    expect(screen.getByTestId('count').textContent).toBe('4');
    act(() => {
      socket!.receive({ t: 'state', d: { tk: { counter: { count: 5, by: ['Ada', 'Bea'] } } } });
    });
    expect(screen.getByTestId('count').textContent).toBe('5');
  });
});

describe('ToolkitStoreProvider privacy', () => {
  const states = () =>
    sent
      .map((f) => JSON.parse(f))
      .filter((f) => f.t === 'state')
      .map((f) => f.d);

  it('publishes each tool through its projection and keeps the full state on the host', async () => {
    vi.stubGlobal('WebSocket', FakeSocket);
    render(<Harness connectAs="host" />);
    fireEvent.click(screen.getByText('connect'));
    await flush();
    fireEvent.click(screen.getByText('set secret'));
    expect(screen.getByTestId('secret').textContent).toBe('s3cret');
    expect(states().at(-1).tk.secret).toEqual({ shown: 'hello', secret: '' });
    expect(JSON.stringify(states())).not.toContain('s3cret');
  });

  it('never folds a frame from a spectator or from someone off the roster', async () => {
    vi.stubGlobal('WebSocket', FakeSocket);
    render(<Harness connectAs="host" />);
    fireEvent.click(screen.getByText('connect'));
    await flush();
    act(() => {
      socket!.receive({ t: 'peer-join', peer: { id: 'wes', name: 'Wes', role: 'spectator' } });
    });
    act(() => {
      socket!.receive({ t: 'relay', from: 'wes', d: { __tk: 'counter', a: { type: 'inc' } } });
      socket!.receive({ t: 'relay', from: 'zed', d: { __tk: 'counter', a: { type: 'inc' } } });
    });
    expect(screen.getByTestId('count').textContent).toBe('0');
    act(() => {
      socket!.receive({ t: 'relay', from: 'bea', d: { __tk: 'counter', a: { type: 'inc' } } });
    });
    expect(screen.getByTestId('count').textContent).toBe('1');
  });

  it('a returning host keeps its hidden state when the room only holds the projection', async () => {
    localStorage.setItem(
      'linear-pad:session-toolkit',
      JSON.stringify({ secret: { shown: 'hello', secret: 'kept' } }),
    );
    hostWelcomeState = { tk: { secret: { shown: 'hello', secret: '' } } };
    vi.stubGlobal('WebSocket', FakeSocket);
    render(<Harness connectAs="host" />);
    fireEvent.click(screen.getByText('connect'));
    await flush();
    expect(screen.getByTestId('secret').textContent).toBe('kept');
  });

  it('a host reloading mid-round keeps the hidden half of tools that adopt their solo state', async () => {
    // A reload lands in solo first: the stored live tree goes through each
    // tool's `adopt` (calibration drops its entries) before the room returns.
    const entry = (name: string, pct: number) => ({
      name,
      pct,
      label: 'Hire',
      templateId: 'balanced',
      at: 1,
    });
    const live = { entries: { ada: entry('Ada', 82), bea: entry('Bea', 40) }, revealed: false };
    localStorage.setItem('linear-pad:session-toolkit', JSON.stringify({ calibration: live }));
    hostWelcomeState = {
      tk: {
        calibration: {
          entries: {
            ada: { ...entry('Ada', 0), label: '', templateId: '' },
            bea: { ...entry('Bea', 0), label: '', templateId: '' },
          },
          revealed: false,
        },
      },
    };
    function Scores() {
      const { state } = useToolkitTool(CALIBRATION_TOOL);
      const { connect } = useGameRoom();
      return (
        <div>
          <span data-testid="scores">
            {Object.values(state.entries)
              .map((item) => item.pct)
              .join(',')}
          </span>
          <button tabIndex={0} type="button" onClick={() => connect('ABCD', 'Ada')}>
            connect
          </button>
        </div>
      );
    }
    vi.stubGlobal('WebSocket', FakeSocket);
    render(
      <GameRoomProvider>
        <RoomCommsProvider>
          <ToolkitStoreProvider tools={[CALIBRATION_TOOL]}>
            <Scores />
          </ToolkitStoreProvider>
        </RoomCommsProvider>
      </GameRoomProvider>,
    );
    fireEvent.click(screen.getByText('connect'));
    await flush();
    expect(screen.getByTestId('scores').textContent).toBe('82,40');
  });
});

describe('ToolkitStoreProvider host handoff', () => {
  it('a guest promoted to host takes the projection’s blanks as unknown, not as scores or new votes', async () => {
    const shell = (name: string) => ({ name, pct: 0, label: '', templateId: '', at: 1 });
    const anonymousPoll: Poll = {
      id: 'p1',
      kind: 'yesno',
      question: 'Ready?',
      options: [
        { id: 'p1-0', label: 'Yes' },
        { id: 'p1-1', label: 'No' },
      ],
      multi: false,
      anonymous: true,
      status: 'open',
      votes: { 'anon-x': ['p1-0'] },
      names: {},
      createdAt: 1,
      closedAt: null,
    };
    function View() {
      const calibration = useToolkitTool(CALIBRATION_TOOL);
      const polls = useToolkitTool(POLLS_TOOL);
      const pulse = useToolkitTool(PULSE_TOOL);
      const { connect } = useGameRoom();
      const poll = polls.state.polls[0];
      return (
        <div>
          <span data-testid="role">{polls.room.isHost ? 'host' : 'guest'}</span>
          <span data-testid="withheld">
            {Object.values(calibration.state.entries).filter((entry) => entry.withheld).length}
          </span>
          <span data-testid="poll">
            {poll ? `${poll.status}${poll.carried ? ':carried' : ''}` : ''}
          </span>
          <span data-testid="voters">{poll ? Object.keys(poll.votes).length : 0}</span>
          <span data-testid="pulse">
            {pulse.state.round}:{Object.keys(pulse.state.checkins).length}:
            {pulse.state.history.length}
          </span>
          <button tabIndex={0} type="button" onClick={() => connect('ABCD', 'guest')}>
            connect
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={() => polls.dispatch({ type: 'vote', pollId: 'p1', optionIds: ['p1-1'] })}
          >
            vote
          </button>
        </div>
      );
    }
    vi.stubGlobal('WebSocket', FakeSocket);
    render(
      <GameRoomProvider>
        <RoomCommsProvider>
          <ToolkitStoreProvider tools={[CALIBRATION_TOOL, POLLS_TOOL, PULSE_TOOL]}>
            <View />
          </ToolkitStoreProvider>
        </RoomCommsProvider>
      </GameRoomProvider>,
    );
    fireEvent.click(screen.getByText('connect'));
    await flush();
    act(() => {
      socket!.receive({
        t: 'state',
        d: {
          tk: {
            calibration: { entries: { ada: shell('Ada'), bea: shell('Bea') }, revealed: false },
            polls: { polls: [anonymousPoll], activeId: 'p1' },
            pulse: {
              round: 1,
              promptId: null,
              anonymous: true,
              checkins: { 'anon-y': { mood: 4, word: '', name: '', at: 1 } },
              history: [],
            },
          },
        },
      });
    });
    expect(screen.getByTestId('role').textContent).toBe('guest');
    expect(screen.getByTestId('withheld').textContent).toBe('0');

    // The host leaves; the hub hands the seat to Bea.
    act(() => {
      socket!.receive({ t: 'peer-leave', peer: { id: 'ada', name: 'Ada', role: 'host' } });
      socket!.receive({ t: 'role-change', peer: { id: 'bea', name: 'Bea', role: 'host' } });
    });
    await flush();
    expect(screen.getByTestId('role').textContent).toBe('host');
    // Submitted, score unknown — never a 0% for the spread.
    expect(screen.getByTestId('withheld').textContent).toBe('2');
    // Stand-in voters cannot be matched again: the count closes as it stands.
    expect(screen.getByTestId('poll').textContent).toBe('closed:carried');
    // The anonymous round is archived instead of letting check-ins count twice.
    expect(screen.getByTestId('pulse').textContent).toBe('2:0:1');
    const published = sent
      .map((frame) => JSON.parse(frame))
      .filter((frame) => frame.t === 'state')
      .at(-1);
    expect(published.d.tk.polls.polls[0]).toMatchObject({ status: 'closed', carried: true });

    fireEvent.click(screen.getByText('vote'));
    expect(screen.getByTestId('voters').textContent).toBe('1');
  });

  it('a host demoted in place and promoted again adopts the room it mirrored, not as its own', async () => {
    const shell = (name: string) => ({ name, pct: 0, label: '', templateId: '', at: 1 });
    function View() {
      const calibration = useToolkitTool(CALIBRATION_TOOL);
      const { connect } = useGameRoom();
      return (
        <div>
          <span data-testid="role">{calibration.room.isHost ? 'host' : 'guest'}</span>
          <span data-testid="withheld">
            {Object.values(calibration.state.entries).filter((entry) => entry.withheld).length}
          </span>
          <button tabIndex={0} type="button" onClick={() => connect('ABCD', 'guest')}>
            connect
          </button>
        </div>
      );
    }
    vi.stubGlobal('WebSocket', FakeSocket);
    render(
      <GameRoomProvider>
        <RoomCommsProvider>
          <ToolkitStoreProvider tools={[CALIBRATION_TOOL]}>
            <View />
          </ToolkitStoreProvider>
        </RoomCommsProvider>
      </GameRoomProvider>,
    );
    fireEvent.click(screen.getByText('connect'));
    await flush();
    act(() => {
      socket!.receive({
        t: 'state',
        d: { tk: { calibration: { entries: { ada: shell('Ada') }, revealed: false } } },
      });
    });
    // Ada leaves: Bea hosts, and owns the room from here.
    act(() => {
      socket!.receive({ t: 'peer-leave', peer: { id: 'ada', name: 'Ada', role: 'host' } });
      socket!.receive({ t: 'role-change', peer: { id: 'bea', name: 'Bea', role: 'host' } });
    });
    await flush();
    expect(screen.getByTestId('withheld').textContent).toBe('1');

    // Bea's relay blips; the hub hands the seat to Cara, whose round is mirrored.
    act(() => {
      socket!.receive({ t: 'role-change', peer: { id: 'bea', name: 'Bea', role: 'player' } });
      socket!.receive({ t: 'role-change', peer: { id: 'cara', name: 'Cara', role: 'host' } });
      socket!.receive({
        t: 'state',
        d: {
          tk: {
            calibration: { entries: { cara: shell('Cara'), dev: shell('Dev') }, revealed: false },
          },
        },
      });
    });
    expect(screen.getByTestId('role').textContent).toBe('guest');

    // Cara leaves and Bea hosts again: Cara's shells are unknown, not 0% scores.
    act(() => {
      socket!.receive({ t: 'role-change', peer: { id: 'bea', name: 'Bea', role: 'host' } });
    });
    await flush();
    expect(screen.getByTestId('role').textContent).toBe('host');
    expect(screen.getByTestId('withheld').textContent).toBe('2');
  });
});

describe('ToolkitStoreProvider host reload out of step with the room', () => {
  // The device's stored tree no longer matches the room (a crash before the
  // pagehide flush, another device): the returning host adopts the room's
  // anonymous poll and closes it as carried. Unpublished, the room still showed
  // it open, and guests' votes went into the host's closed copy and were lost.
  it('republishes what it adopted once, before any action of its own', async () => {
    hostWelcomeState = {
      tk: {
        polls: {
          polls: [
            {
              id: 'p1',
              kind: 'yesno',
              question: 'Ready?',
              options: [
                { id: 'p1-0', label: 'Yes' },
                { id: 'p1-1', label: 'No' },
              ],
              multi: false,
              anonymous: true,
              status: 'open',
              votes: { 'anon-x': ['p1-0'] },
              names: {},
              createdAt: 1,
              closedAt: null,
            },
          ],
          activeId: 'p1',
        },
      },
    };
    function View() {
      const polls = useToolkitTool(POLLS_TOOL);
      const { connect } = useGameRoom();
      const poll = polls.state.polls[0];
      return (
        <div>
          <span data-testid="poll">
            {poll ? `${poll.status}${poll.carried ? ':carried' : ''}` : ''}
          </span>
          <button tabIndex={0} type="button" onClick={() => connect('ABCD', 'Ada')}>
            connect
          </button>
        </div>
      );
    }
    const states = () =>
      sent
        .map((frame) => JSON.parse(frame))
        .filter((frame) => frame.t === 'state')
        .map((frame) => frame.d);
    vi.stubGlobal('WebSocket', FakeSocket);
    render(
      <GameRoomProvider>
        <RoomCommsProvider>
          <ToolkitStoreProvider tools={[POLLS_TOOL]}>
            <View />
          </ToolkitStoreProvider>
        </RoomCommsProvider>
      </GameRoomProvider>,
    );
    fireEvent.click(screen.getByText('connect'));
    await flush();
    expect(screen.getByTestId('poll').textContent).toBe('closed:carried');
    expect(states()).toHaveLength(1);
    expect(states()[0].tk.polls.polls[0]).toMatchObject({ status: 'closed', carried: true });

    // Later renders neither adopt again nor publish again.
    act(() => {
      socket!.receive({ t: 'peer-join', peer: { id: 'cy', name: 'Cy', role: 'guest' } });
    });
    await flush();
    expect(states()).toHaveLength(1);
  });
});

describe('per-variant solo state', () => {
  const STUDY: ToolkitLocalScope = { id: 'study-canvas', slots: ['counter'] };

  function Variant({ scope }: { scope?: ToolkitLocalScope }) {
    return (
      <GameRoomProvider>
        <RoomCommsProvider>
          <ToolkitStoreProvider tools={[COUNTER, SECRET]} localScope={scope ?? null}>
            <Counter />
          </ToolkitStoreProvider>
        </RoomCommsProvider>
      </GameRoomProvider>
    );
  }

  const shared = () =>
    JSON.parse(localStorage.getItem('linear-pad:session-toolkit') ?? '{}') as Record<
      string,
      unknown
    >;

  it('keeps a scoped slot per board, starting each board from the old shared value', () => {
    localStorage.setItem(
      'linear-pad:session-toolkit',
      JSON.stringify({ counter: { count: 3, by: [] } }),
    );
    const study = render(<Variant scope={STUDY} />);
    expect(screen.getByTestId('count').textContent).toBe('3');
    fireEvent.click(screen.getByText('inc'));
    expect(screen.getByTestId('count').textContent).toBe('4');
    expect(shared().counter).toEqual({ count: 3, by: [] });
    study.unmount();

    const board = render(<Variant />);
    expect(screen.getByTestId('count').textContent).toBe('3');
    fireEvent.click(screen.getByText('inc'));
    board.unmount();

    render(<Variant scope={STUDY} />);
    expect(screen.getByTestId('count').textContent).toBe('4');
  });

  it('still shares every other tool, and keeps the other board’s value of the scoped one', () => {
    localStorage.setItem(
      'linear-pad:session-toolkit',
      JSON.stringify({ counter: { count: 7, by: [] } }),
    );
    const study = render(<Variant scope={STUDY} />);
    fireEvent.click(screen.getByText('inc'));
    fireEvent.click(screen.getByText('set secret'));
    expect(shared().counter).toEqual({ count: 7, by: [] });
    study.unmount();

    render(<Variant />);
    expect(screen.getByTestId('secret').textContent).toBe('s3cret');
    expect(screen.getByTestId('count').textContent).toBe('7');
  });

  it('a guest leaving mid-stage freezes the timer on its own clock, not the host’s', async () => {
    vi.stubGlobal('WebSocket', FakeSocket);
    const now = Date.now();
    // This device agrees with the relay; the host's clock runs 2 minutes ahead,
    // and its stage started 1 minute ago with 9 minutes left.
    welcomeNow = now;
    guestWelcomeState = {
      tk: {
        timer: {
          ...initialTimerState(),
          running: true,
          endsAt: now + 120_000 + 9 * 60_000,
          stageStartedAt: now + 120_000 - 60_000,
          hostClockOffset: -120_000,
        },
      },
    };
    function Timer() {
      const { state } = useToolkitTool(TIMER_TOOL);
      const { connect, disconnect } = useGameRoom();
      return (
        <div>
          <span data-testid="running">{String(state.running)}</span>
          <span data-testid="remaining">{state.remainingMs}</span>
          <button tabIndex={0} type="button" onClick={() => connect('ABCD', 'guest')}>
            connect
          </button>
          <button tabIndex={0} type="button" onClick={() => disconnect()}>
            leave
          </button>
        </div>
      );
    }
    render(
      <GameRoomProvider>
        <RoomCommsProvider>
          <ToolkitStoreProvider tools={[TIMER_TOOL]}>
            <Timer />
          </ToolkitStoreProvider>
        </RoomCommsProvider>
      </GameRoomProvider>,
    );
    fireEvent.click(screen.getByText('connect'));
    await flush();
    fireEvent.click(screen.getByText('leave'));
    await flush();
    expect(screen.getByTestId('running').textContent).toBe('false');
    const left = Number(screen.getByTestId('remaining').textContent);
    expect(Math.abs(left - 9 * 60_000)).toBeLessThan(5_000);
  });

  it('a study canvas switching its timer to the study template leaves the interview board’s timer alone', () => {
    function Timer() {
      const { state, dispatch } = useToolkitTool(TIMER_TOOL);
      return (
        <div>
          <span data-testid="template">{state.templateId}</span>
          <button
            tabIndex={0}
            type="button"
            onClick={() => dispatch({ type: 'applyTemplate', templateId: STUDY_TIMER_TEMPLATE_ID })}
          >
            study
          </button>
        </div>
      );
    }
    const mount = (scope: ToolkitLocalScope | null) =>
      render(
        <GameRoomProvider>
          <RoomCommsProvider>
            <ToolkitStoreProvider tools={[TIMER_TOOL]} localScope={scope}>
              <Timer />
            </ToolkitStoreProvider>
          </RoomCommsProvider>
        </GameRoomProvider>,
      );
    const scope: ToolkitLocalScope = { id: 'study-canvas', slots: [TIMER_TOOL.slot] };

    const study = mount(scope);
    fireEvent.click(screen.getByText('study'));
    expect(screen.getByTestId('template').textContent).toBe(STUDY_TIMER_TEMPLATE_ID);
    study.unmount();

    const board = mount(null);
    expect(screen.getByTestId('template').textContent).toBe(DEFAULT_TIMER_TEMPLATE_ID);
    board.unmount();

    mount(scope);
    expect(screen.getByTestId('template').textContent).toBe(STUDY_TIMER_TEMPLATE_ID);
  });
});

describe('per-tool reads', () => {
  const renders = { secret: 0 };
  function SecretReader() {
    useToolkitTool(SECRET);
    renders.secret += 1;
    return null;
  }
  function Bump({ connectAs }: { connectAs?: 'host' | 'guest' | undefined }) {
    const { state, dispatch } = useToolkitTool(COUNTER);
    return (
      <div>
        <span data-testid="count">{state.count}</span>
        <button tabIndex={0} type="button" onClick={() => dispatch({ type: 'inc' })}>
          bump
        </button>
        <ConnectButton as={connectAs} />
      </div>
    );
  }
  function Readers({ connectAs }: { connectAs?: 'host' | 'guest' | undefined }) {
    return (
      <GameRoomProvider>
        <RoomCommsProvider>
          <ToolkitStoreProvider tools={[COUNTER, SECRET]}>
            <SecretReader />
            <Bump connectAs={connectAs} />
          </ToolkitStoreProvider>
        </RoomCommsProvider>
      </GameRoomProvider>
    );
  }

  it('re-renders a tool only when its own slot changes', () => {
    renders.secret = 0;
    render(<Readers />);
    const before = renders.secret;
    fireEvent.click(screen.getByText('bump'));
    fireEvent.click(screen.getByText('bump'));
    expect(screen.getByTestId('count').textContent).toBe('2');
    expect(renders.secret).toBe(before);
  });

  it('a guest keeps an unchanged slot across the host’s frames', async () => {
    vi.stubGlobal('WebSocket', FakeSocket);
    renders.secret = 0;
    render(<Readers connectAs="guest" />);
    fireEvent.click(screen.getByText('connect'));
    await flush();
    expect(screen.getByTestId('count').textContent).toBe('4');
    const before = renders.secret;
    act(() => {
      socket!.receive({ t: 'state', d: { tk: { counter: { count: 5, by: ['Ada'] } } } });
    });
    act(() => {
      socket!.receive({ t: 'state', d: { tk: { counter: { count: 6, by: ['Ada'] } } } });
    });
    expect(screen.getByTestId('count').textContent).toBe('6');
    expect(renders.secret).toBe(before);
  });
});

describe('host clock', () => {
  type AlarmState = { at: number | null; rang: number };
  type AlarmAction = { type: 'set'; at: number };
  const ALARM: ToolDef<AlarmState, AlarmAction> = {
    slot: 'alarm',
    initial: () => ({ at: null, rang: 0 }),
    isState: (v): v is AlarmState => isRecord(v) && typeof v.rang === 'number',
    isAction: (v): v is AlarmAction => isRecord(v) && v.type === 'set',
    reduce: (state, action) => ({ ...state, at: action.at }),
    tick: (state, now) =>
      state.at !== null && now >= state.at ? { at: null, rang: state.rang + 1 } : null,
    due: (state) => state.at,
  };
  function Alarm() {
    const { state, dispatch } = useToolkitTool(ALARM);
    return (
      <div>
        <span data-testid="rang">{state.rang}</span>
        <button
          tabIndex={0}
          type="button"
          onClick={() => dispatch({ type: 'set', at: Date.now() + 5000 })}
        >
          arm
        </button>
      </div>
    );
  }

  afterEach(() => {
    vi.useRealTimers();
  });

  it('schedules nothing while idle and wakes once at the deadline', () => {
    vi.useFakeTimers();
    render(
      <GameRoomProvider>
        <RoomCommsProvider>
          <ToolkitStoreProvider tools={[ALARM]}>
            <Alarm />
          </ToolkitStoreProvider>
        </RoomCommsProvider>
      </GameRoomProvider>,
    );
    const idle = vi.getTimerCount();
    fireEvent.click(screen.getByText('arm'));
    // One wake for the deadline (plus the storage debounce).
    expect(vi.getTimerCount()).toBe(idle + 2);
    act(() => {
      vi.advanceTimersByTime(4999);
    });
    expect(screen.getByTestId('rang').textContent).toBe('0');
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByTestId('rang').textContent).toBe('1');
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(vi.getTimerCount()).toBe(idle);
  });
});

describe('rekeyPeer', () => {
  it('moves keys, id values and author names from the placeholder to the seat', async () => {
    const { rekeyPeer } = await import('./toolkitStore');
    const tree = {
      retro: {
        cards: [{ id: 'c1', authorId: 'toolkit-local-self', authorName: 'You' }],
        votes: { 'toolkit-local-self': { c1: 2 } },
      },
      polls: {
        polls: [
          { votes: { 'toolkit-local-self': ['o1'] }, names: { 'toolkit-local-self': 'You' } },
        ],
      },
      pulse: { checkins: { 'toolkit-local-self': { mood: 4, name: 'You' } } },
      picker: {
        current: { id: 'toolkit-local-self', name: 'You' },
        extras: [{ id: 'x', name: 'Zed' }],
      },
    };
    expect(rekeyPeer(tree, 'toolkit-local-self', 'ada', 'Ada')).toEqual({
      retro: {
        cards: [{ id: 'c1', authorId: 'ada', authorName: 'Ada' }],
        votes: { ada: { c1: 2 } },
      },
      polls: { polls: [{ votes: { ada: ['o1'] }, names: { ada: 'Ada' } }] },
      pulse: { checkins: { ada: { mood: 4, name: 'Ada' } } },
      picker: { current: { id: 'ada', name: 'Ada' }, extras: [{ id: 'x', name: 'Zed' }] },
    });
  });

  it('resolves guest frames and seat identity by durable pid across socket reconnects', async () => {
    type VoteState = { voters: string[] };
    const VOTE_TOOL: ToolDef<VoteState, { type: 'vote' }> = {
      slot: 'vote',
      initial: () => ({ voters: [] }),
      isState: (v): v is VoteState => isRecord(v) && Array.isArray(v.voters),
      isAction: (v): v is { type: 'vote' } => isRecord(v) && v.type === 'vote',
      reduce: (state, _a, ctx) =>
        state.voters.includes(ctx.fromId) ? state : { voters: [...state.voters, ctx.fromId] },
    };
    class PidHostSocket {
      static CONNECTING = 0;
      static OPEN = 1;
      static CLOSING = 2;
      static CLOSED = 3;
      readyState = PidHostSocket.CONNECTING;
      url: string;
      onopen: (() => void) | null = null;
      onmessage: ((event: { data: string }) => void) | null = null;
      onclose: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(url: string) {
        this.url = url;
        socket = this as unknown as FakeSocket;
        queueMicrotask(() => {
          this.readyState = PidHostSocket.OPEN;
          this.onopen?.();
          this.onmessage?.({
            data: JSON.stringify({
              t: 'welcome',
              self: { id: 'c1', pid: 'p_ada', name: 'Ada', role: 'host' },
              players: [
                { id: 'c1', pid: 'p_ada', name: 'Ada', role: 'host' },
                { id: 'c2', pid: 'p_bea', name: 'Bea', role: 'guest' },
              ],
              spectators: [],
              capacity: 8,
              state: null,
            }),
          });
        });
      }
      send(frame: string) {
        sent.push(frame);
      }
      close() {
        this.readyState = PidHostSocket.CLOSED;
        this.onclose?.();
      }
      receive(message: unknown) {
        this.onmessage?.({ data: JSON.stringify(message) });
      }
    }
    function VoterProbe() {
      const { state, room } = useToolkitTool(VOTE_TOOL);
      const { connect } = useGameRoom();
      return (
        <div>
          <span data-testid="self-id">{room.selfId}</span>
          <span data-testid="voters">{state.voters.join(',')}</span>
          <button tabIndex={0} type="button" onClick={() => connect('ROOM1', 'Ada')}>
            open-room
          </button>
        </div>
      );
    }
    vi.stubGlobal('WebSocket', PidHostSocket);
    render(
      <GameRoomProvider>
        <RoomCommsProvider>
          <ToolkitStoreProvider tools={[VOTE_TOOL]}>
            <VoterProbe />
          </ToolkitStoreProvider>
        </RoomCommsProvider>
      </GameRoomProvider>,
    );
    fireEvent.click(screen.getByText('open-room'));
    await flush();
    expect(screen.getByTestId('self-id').textContent).toBe('p_ada');
    act(() => {
      socket!.receive({ t: 'relay', from: 'c2', d: { __tk: 'vote', a: { type: 'vote' } } });
    });
    expect(screen.getByTestId('voters').textContent).toBe('p_bea');

    // Bea reconnects on socket c9 with the same durable pid p_bea:
    act(() => {
      socket!.receive({
        t: 'peer-join',
        peer: { id: 'c9', pid: 'p_bea', name: 'Bea', role: 'guest' },
      });
    });
    act(() => {
      socket!.receive({ t: 'relay', from: 'c9', d: { __tk: 'vote', a: { type: 'vote' } } });
    });
    expect(screen.getByTestId('voters').textContent).toBe('p_bea');
  });
});
