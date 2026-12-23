/** @vitest-environment happy-dom */
import type { ReactNode } from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GamesLocaleProvider } from '../locale';
import { ConnectFourGame } from './games/ConnectFourGame';
import { MemoryGame } from './games/MemoryGame';
import { useSeat } from './room';

type BoardNode = {
  id: string;
  type?: string;
  data?: { face?: string; up?: boolean; matched?: boolean };
};
type Frame = (data: unknown, fromId: string) => void;
type BoardProps = {
  flowProps: { nodes: BoardNode[]; onNodeClick: (event: unknown, node: BoardNode) => void };
  children?: ReactNode;
};

const room = vi.hoisted(() => {
  const me = { id: 'me', name: 'Hana' };
  const friend = { id: 'friend', name: 'Omar' };
  const listeners = new Set<Frame>();
  return {
    me,
    friend,
    send: vi.fn(),
    players: [me],
    waiting: true,
    listeners,
    subscribe: (listener: Frame) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
});

vi.mock('../realtime', () => ({
  useGameRoom: () => ({
    connected: true,
    waiting: room.waiting,
    self: room.me,
    players: room.players,
    send: room.send,
    subscribe: room.subscribe,
  }),
}));
vi.mock('../net/useGameRoom', () => ({
  useGameRoom: () => ({ sharedState: null, role: null, publishState: vi.fn() }),
}));
vi.mock('../auth', () => ({
  useAuth: () => ({ userId: null, profile: null, isAnonymous: true }),
}));
vi.mock('../data/db', () => ({ submitMatchResult: vi.fn() }));
vi.mock('../../platform', () => ({ isPlatformConfigured: async () => false }));
vi.mock('./gameCanvas', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./gameCanvas')>()),
  GameBoard: ({ flowProps, children }: BoardProps) => (
    <div>
      {flowProps.nodes
        .filter((node) => node.id.startsWith('col-'))
        .map((node) => (
          <button
            tabIndex={0}
            key={node.id}
            type="button"
            onClick={() => flowProps.onNodeClick(null, node)}
          >
            {`Column ${Number(node.id.slice(4)) + 1}`}
          </button>
        ))}
      {flowProps.nodes
        .filter((node) => node.type === 'card')
        .map((node) => (
          <button
            tabIndex={0}
            key={node.id}
            type="button"
            data-face={node.data?.face}
            data-shown={node.data?.matched ? 'matched' : node.data?.up ? 'up' : 'down'}
            onClick={() => flowProps.onNodeClick(null, node)}
          >
            {node.id}
          </button>
        ))}
      <output>{flowProps.nodes.filter((node) => node.type === 'disc').length} discs</output>
      {children}
    </div>
  ),
}));

const wrapper = ({ children }: { children: ReactNode }) => (
  <GamesLocaleProvider>{children}</GamesLocaleProvider>
);

const friendJoins = () => {
  room.players = [room.me, room.friend];
  room.waiting = false;
};
const joinFriend = () => {
  room.players = [room.friend, room.me];
  room.waiting = false;
};
/** A frame from the friend on a game's channel, as the relay delivers it. */
const fromFriend = (scope: string, message: object) =>
  act(() => room.listeners.forEach((listener) => listener({ __gn: scope, m: message }, 'friend')));
const sent = (scope: string) =>
  room.send.mock.calls
    .map(([frame]) => frame as { __gn: string; m: Record<string, unknown> })
    .filter((frame) => frame.__gn === scope)
    .map((frame) => frame.m);
const cards = () => screen.getAllByRole('button', { name: /^card-/ });
const shown = (state: string) =>
  cards()
    .filter((card) => card.dataset['shown'] === state)
    .map((card) => card.textContent);

afterEach(() => {
  cleanup();
  localStorage.clear();
  room.send.mockClear();
  room.listeners.clear();
  room.players = [room.me];
  room.waiting = true;
});

describe('board game seats', () => {
  it('counts a room as connected only once a friend holds the other seat', () => {
    const alone = renderHook(() => useSeat(), { wrapper });
    expect(alone.result.current).toMatchObject({ connected: false, waiting: true, mySeat: 0 });

    friendJoins();
    const paired = renderHook(() => useSeat(), { wrapper });
    expect(paired.result.current).toMatchObject({ connected: true, waiting: false, mySeat: 0 });
    expect(paired.result.current.seatName(1)).toBe('Omar');
  });

  it('lets one player move for both sides while alone in an open room', () => {
    render(<ConnectFourGame />, { wrapper });

    fireEvent.click(screen.getByRole('button', { name: 'Column 1' }));
    expect(screen.getByText(/P2 to move/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Column 2' }));

    expect(screen.getByRole('status').textContent).toBe('2 discs');
    expect(screen.getByText(/P1 to move/)).toBeTruthy();
    expect(room.send).not.toHaveBeenCalled();
  });

  it('still waits for the friend’s move once they have joined', () => {
    friendJoins();
    render(<ConnectFourGame />, { wrapper });

    fireEvent.click(screen.getByRole('button', { name: 'Column 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Column 2' }));

    expect(screen.getByRole('status').textContent).toBe('1 discs');
    expect(sent('four')).toContainEqual({ k: 'drop', col: 0 });
    expect(sent('four').filter((message) => message['k'] === 'drop')).toHaveLength(1);
  });
});

describe('a friend joining a game the host began alone', () => {
  it('is sent the Connect Four board the host has played', () => {
    const view = render(<ConnectFourGame />, { wrapper });
    fireEvent.click(screen.getByRole('button', { name: 'Column 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Column 2' }));

    friendJoins();
    view.rerender(<ConnectFourGame />);

    expect(sent('four')).toEqual([
      { k: 'board', round: 1, scores: [0, 0], first: 0, cols: [0, 1] },
    ]);
    expect(screen.getByRole('status').textContent).toBe('2 discs');
  });

  it('is not handed a Connect Four round that is already won', () => {
    const view = render(<ConnectFourGame />, { wrapper });
    for (const column of [1, 2, 1, 2, 1, 2, 1]) {
      fireEvent.click(screen.getByRole('button', { name: `Column ${column}` }));
    }
    expect(screen.getByRole('button', { name: 'Next round' })).toBeTruthy();

    friendJoins();
    view.rerender(<ConnectFourGame />);

    expect(sent('four')).toEqual([{ k: 'board', round: 2, scores: [1, 0], first: 1, cols: [] }]);
    expect(screen.getByRole('status').textContent).toBe('0 discs');
  });

  it('sees the Connect Four board the host sends and plays on from it', () => {
    joinFriend();
    render(<ConnectFourGame />, { wrapper });

    fromFriend('four', { k: 'board', round: 2, scores: [1, 0], first: 1, cols: [3, 3, 9, 4] });

    expect(screen.getByRole('status').textContent).toBe('3 discs');
    expect(screen.getByText(/Omar · 1/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Column 1' }));
    expect(screen.getByRole('status').textContent).toBe('3 discs');

    fromFriend('four', { k: 'drop', col: 0 });
    fireEvent.click(screen.getByRole('button', { name: 'Column 1' }));
    expect(screen.getByRole('status').textContent).toBe('5 discs');
  });

  it('is sent the Memory pairs the host has found, with no card left turned', () => {
    const view = render(<MemoryGame />, { wrapper });
    const dealt = cards().map((card) => [card.textContent ?? '', card.dataset['face']] as const);
    const [[first, face] = ['', ''], ...rest] = dealt;
    const twin = rest.find(([, other]) => other === face)?.[0] ?? '';
    const stray = rest.find(([, other]) => other !== face)?.[0] ?? '';
    for (const id of [first, twin, stray]) {
      fireEvent.click(screen.getByRole('button', { name: id }));
    }
    expect(shown('matched').toSorted()).toEqual([first, twin].toSorted());
    expect(shown('up')).toEqual([stray]);

    friendJoins();
    view.rerender(<MemoryGame />);

    expect(shown('up')).toEqual([]);
    expect(sent('mem')).toEqual([
      expect.objectContaining({
        k: 'deck',
        pairs: 6,
        matched: { [first]: 0, [twin]: 0 },
        turn: 0,
        moves: 1,
      }),
    ]);
  });

  it('sees the Memory pairs the host has found', () => {
    joinFriend();
    render(<MemoryGame />, { wrapper });
    const faces = ['a', 'a', 'b', 'b', 'c', 'c', 'd', 'd', 'e', 'e', 'f', 'f'];

    fromFriend('mem', {
      k: 'deck',
      faces,
      pairs: 6,
      matched: { 'card-0': 0, 'card-1': 0, 'card-99': 1, 'card-2': 7 },
      turn: 1,
      moves: 3,
    });

    expect(shown('matched')).toEqual(['card-0', 'card-1']);
    expect(screen.getByText(/Omar · 1/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'card-2' }));
    expect(shown('up')).toEqual(['card-2']);
    expect(sent('mem')).toEqual([{ k: 'flip', id: 'card-2' }]);
  });
});
