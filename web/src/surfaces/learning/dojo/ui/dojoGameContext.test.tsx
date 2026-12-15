// @vitest-environment happy-dom

import { memo, useCallback, useMemo, useState, type ReactNode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/store/dojo/dojoAudio', () => ({
  playDojoError: vi.fn(),
  playDojoSuccess: vi.fn(),
}));

import { createDojoGameContext, type DojoGameContextValue } from './dojoGameContext';
import { useDojoLevelSet } from './dojoLevelSet';
import { DojoStage } from './DojoStage';
import { useDojoGameShell } from './useDojoGameShell';

interface Level {
  id: string;
  par: number;
}

const LEVELS: Level[] = [{ id: 'ctx-01', par: 2 }];

type TestValue = DojoGameContextValue<Level, { cells: readonly number[] }>;

const TestGame = createDojoGameContext<TestValue>('useTestGame', 'TestGameProvider');
const boardRenders = { count: 0 };
let seq = 0;
const noop = () => {};

function TestProvider({ children }: { children: ReactNode }) {
  const levelSet = useDojoLevelSet(LEVELS);
  const shell = useDojoGameShell({ gameId: `ctx-test-${seq}`, ...levelSet });
  const [cells, setCells] = useState<readonly number[]>([0]);
  const { failAction, setActions } = shell;

  const handleKey = useCallback(
    (key: string) => {
      if (key === 'x') failAction('refused');
      else if (key === 'a') {
        setCells((prev) => [...prev, prev.length]);
        setActions((n) => n + 1);
      } else return false;
      return true;
    },
    [failAction, setActions],
  );

  const value = useMemo<TestValue>(
    () => ({ ...shell, ...levelSet, gameId: 'ctx', cells, resetLevel: noop, handleKey }),
    [shell, levelSet, cells, handleKey],
  );
  return <TestGame.Provider value={value}>{children}</TestGame.Provider>;
}

const Board = memo(function Board() {
  const { cells, handleKey } = TestGame.useBoard();
  boardRenders.count += 1;
  return (
    <div data-dojo-shake data-testid="board">
      {cells.map((cell) => (
        <button key={cell} type="button" onClick={() => handleKey('a')}>
          cell {cell}
        </button>
      ))}
    </div>
  );
});

function Page() {
  const game = TestGame.useGame();
  return (
    <DojoStage
      rootRef={game.shakeRef}
      board={<Board />}
      status={
        <>
          <span>actions {game.actions}</span>
          <button type="button" onClick={() => game.handleKey('x')}>
            refuse
          </button>
          <button type="button" onClick={() => game.handleKey('a')}>
            advance
          </button>
        </>
      }
      message={<p>{game.message}</p>}
    />
  );
}

beforeEach(() => {
  seq += 1;
  boardRenders.count = 0;
  history.replaceState(null, '', '/learn/dojo');
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('dojo game board view', () => {
  it('lets a refused key update the page without re-rendering a memoized board', () => {
    vi.useFakeTimers();
    render(
      <TestProvider>
        <Page />
      </TestProvider>,
    );
    const board = screen.getByTestId('board');
    const rendered = boardRenders.count;

    fireEvent.click(screen.getByRole('button', { name: 'refuse' }));
    expect(screen.getByText('actions 1')).toBeTruthy();
    expect(screen.getByText('refused')).toBeTruthy();
    expect(board.classList.contains('vim-maze-cursor--shake')).toBe(true);
    expect(boardRenders.count).toBe(rendered);

    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(board.classList.contains('vim-maze-cursor--shake')).toBe(false);
    expect(boardRenders.count).toBe(rendered);

    fireEvent.click(screen.getByRole('button', { name: 'advance' }));
    expect(boardRenders.count).toBe(rendered + 1);
    expect(screen.getByRole('button', { name: 'cell 1' })).toBeTruthy();
  });

  it('forwards board clicks to the latest key handler', () => {
    render(
      <TestProvider>
        <Page />
      </TestProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'cell 0' }));
    fireEvent.click(screen.getByRole('button', { name: 'cell 1' }));
    expect(screen.getByText('actions 2')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'cell 2' })).toBeTruthy();
  });

  it('names the game and the provider when a board renders outside it', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Board />)).toThrow('useTestGame must be used within TestGameProvider');
  });
});
