/** @vitest-environment happy-dom */
import type { ReactNode } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeDojo, openDojo } from '@/store/dojo/dojoDialogStore';
import { DojoGamePage } from './DojoGamePage';

vi.mock('./DojoFrame', () => ({
  DojoFrame: ({ children, onRestart }: { children: ReactNode; onRestart: () => void }) => (
    <div>
      <button type="button" onClick={onRestart}>
        Restart level
      </button>
      {children}
    </div>
  ),
}));

const level = { id: 'one', title: 'One', objective: 'Practice', lesson: 'Learn', par: 1 };

function makeGame(gameId = 'test-dojo') {
  return {
    gameId,
    actions: 0,
    complete: false,
    levelId: level.id,
    level,
    levels: [level],
    levelIds: [level.id],
    progress: { levels: {} },
    selectLevel: vi.fn(),
    completedCount: 0,
    totalStars: 0,
    handleKey: vi.fn(() => true),
    resetLevel: vi.fn(),
    shakeRef: vi.fn(),
  };
}

describe('DojoGamePage next action', () => {
  it('does not recommend the first control without a state-aware action', () => {
    render(
      <DojoGamePage
        game={makeGame()}
        controls={[
          ['←', 'sweep left'],
          ['t', 'write current cell'],
        ]}
        status={null}
        board={<div>Board</div>}
        message={null}
      >
        {null}
      </DojoGamePage>,
    );

    expect(screen.queryByRole('button', { name: /Next/i })).toBeNull();
    expect(screen.getByRole('group', { name: /Controls/i })).toBeTruthy();
  });

  it('shows and executes a supplied current action', () => {
    const game = makeGame();
    render(
      <DojoGamePage
        game={game}
        controls={[
          ['←', 'sweep left'],
          ['t', 'write current cell'],
        ]}
        guidedAction={{ key: 't', label: 't', action: 'write current cell' }}
        status={null}
        board={<div>Board</div>}
        message={null}
      >
        {null}
      </DojoGamePage>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    expect(game.handleKey).toHaveBeenCalledWith('t');
  });

  it('restarts through resetLevel without sending a gameplay key', () => {
    const game = makeGame();
    render(
      <DojoGamePage
        game={game}
        controls={[['r', 'record the current node']]}
        status={null}
        board={<div>Board</div>}
        message={null}
      >
        {null}
      </DojoGamePage>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Restart level' }));
    expect(game.resetLevel).toHaveBeenCalledOnce();
    expect(game.handleKey).not.toHaveBeenCalled();
  });

  it('restarts on r when the game leaves r free, since Esc closes the dialog', () => {
    const game = { ...makeGame(), handleKey: vi.fn(() => false) };
    render(
      <DojoGamePage
        game={game}
        controls={[
          ['←', 'sweep left'],
          ['esc', 'restart the level'],
        ]}
        status={null}
        board={<div>Board</div>}
        message={null}
      >
        {null}
      </DojoGamePage>,
    );

    fireEvent.keyDown(window, { key: 'r' });
    expect(game.handleKey).toHaveBeenCalledWith('r');
    expect(game.resetLevel).toHaveBeenCalledOnce();
    fireEvent.keyDown(window, { key: 'x' });
    expect(game.resetLevel).toHaveBeenCalledOnce();
  });

  it('never restarts on r when r is one of the game moves', () => {
    const game = { ...makeGame(), handleKey: vi.fn(() => false) };
    render(
      <DojoGamePage
        game={game}
        controls={[['a–z', 'walk the next letter of the word']]}
        status={null}
        board={<div>Board</div>}
        message={null}
      >
        {null}
      </DojoGamePage>,
    );

    fireEvent.keyDown(window, { key: 'r' });
    expect(game.handleKey).toHaveBeenCalledWith('r');
    expect(game.resetLevel).not.toHaveBeenCalled();
  });
});

describe('DojoGamePage arena', () => {
  afterEach(() => {
    cleanup();
    closeDojo();
  });

  it('plays an Arrays problem arcade in the arena with its keys on screen', () => {
    const gameId = 'problem-arcade:prep-arrays-reverse-array';
    openDojo({ gameId });
    render(
      <DojoGamePage
        game={makeGame(gameId)}
        controls={[
          ['s', 'swap the two tiles'],
          ['k', 'keep going — the run restarts here'],
          ['r', 'restart the level'],
        ]}
        status={null}
        board={<div>Board</div>}
        message={null}
      >
        {null}
      </DojoGamePage>,
    );

    expect(screen.getByRole('contentinfo', { name: 'Moves and controls' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 's — swap the two tiles' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /r — restart/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^k — keep going/ })).toBeTruthy();
    expect(screen.queryByText('Touch pad')).toBeNull();
    expect(screen.queryByLabelText('Available shortcuts')).toBeNull();
  });
});
