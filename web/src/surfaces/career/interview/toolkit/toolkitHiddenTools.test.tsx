/** @vitest-environment happy-dom */
// The host keeps tools it hides from guests out of what it publishes.
import { isRecord } from '@/lib/utils/isRecord';
import { act, cleanup, render, screen, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  GameRoomProvider,
  RoomCommsProvider,
  useGameRoom,
} from '@/surfaces/collaboration/realtime';
import { ToolkitStoreProvider, useToolkitTool, type ToolDef } from './toolkitStore';

const board = vi.hoisted(() => ({ hiddenTools: [] as string[] }));
vi.mock('@/surfaces/collaboration/collab/canvasCollabContext', () => ({
  useCanvasCollabOptional: () => ({
    session: {
      kind: 'interview',
      interviewRuntime: {
        timer: { durationMs: 0, running: false, endsAt: null, remainingMs: 0 },
        locked: false,
        hostFollow: false,
        hostFrameFollow: false,
        boardShare: {
          guestAccess: 'edit',
          presence: true,
          hideInterviewCards: true,
          hiddenTools: board.hiddenTools,
        },
      },
    },
  }),
}));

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

const sent: string[] = [];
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
          state: asHost ? null : { tk: { counter: { count: 4, by: ['Ada'] } } },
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

function Counter({ connectAs }: { connectAs?: 'host' | 'guest' | undefined }) {
  const { state, dispatch, room } = useToolkitTool(COUNTER);
  return (
    <div>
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
        <ToolkitStoreProvider tools={[COUNTER]}>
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
  board.hiddenTools = [];
});

const states = () =>
  sent
    .map((frame) => JSON.parse(frame))
    .filter((frame) => frame.t === 'state')
    .map((frame) => frame.d);

describe('hidden toolkit tools', () => {
  it('never publishes a hidden tool and drops guest actions on it', async () => {
    board.hiddenTools = ['counter'];
    vi.stubGlobal('WebSocket', FakeSocket);
    render(<Harness connectAs="host" />);
    fireEvent.click(screen.getByText('inc'));
    fireEvent.click(screen.getByText('connect'));
    await flush();
    act(() => {
      socket!.receive({ t: 'relay', from: 'bea', d: { __tk: 'counter', a: { type: 'inc' } } });
    });
    fireEvent.click(screen.getByText('inc'));
    // The host still uses the tool locally…
    expect(screen.getByTestId('count').textContent).toBe('2');
    expect(screen.getByTestId('by').textContent).toBe('You,Ada');
    // …but no state frame ever carried it.
    expect(states().length).toBeGreaterThan(0);
    expect(states().every((state) => !('counter' in (state.tk ?? {})))).toBe(true);
  });

  it('publishes a tool again once the host shows it', async () => {
    board.hiddenTools = ['counter'];
    vi.stubGlobal('WebSocket', FakeSocket);
    const view = render(<Harness connectAs="host" />);
    fireEvent.click(screen.getByText('inc'));
    fireEvent.click(screen.getByText('connect'));
    await flush();
    board.hiddenTools = [];
    view.rerender(<Harness connectAs="host" />);
    await flush();
    expect(states().at(-1)?.tk?.counter).toEqual({ count: 1, by: ['You'] });
  });
});
