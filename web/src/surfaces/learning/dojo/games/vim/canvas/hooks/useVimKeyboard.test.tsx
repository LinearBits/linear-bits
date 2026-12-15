/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { VIM_LEVEL_IDS } from '@/surfaces/learning/dojo/games/vim/engine/levels';
import { writeVimProgress } from '@/store/vim/vimProgress';
import { openDojo, resetDojoDialogForTests } from '@/store/dojo/dojoDialogStore';
import { VimGameProvider, useVimGame, useVimPlay } from '../VimGameProvider';
import { useVimKeyboard } from './useVimKeyboard';

vi.mock('@/store/dojo/dojoAudio', () => ({
  playDojoError: vi.fn(),
  playDojoSuccess: vi.fn(),
  playDojoMelody: vi.fn(),
  playDojoTone: vi.fn(),
}));

function Harness() {
  useVimKeyboard();
  const { levelId, complete } = useVimGame();
  const { cursor, inputMachine } = useVimPlay();
  return (
    <output data-testid="vim-state">
      {JSON.stringify({
        levelId,
        cursor,
        complete,
        pending: inputMachine.pending ?? null,
      })}
    </output>
  );
}

const readState = () =>
  JSON.parse(screen.getByTestId('vim-state').textContent ?? '{}') as {
    levelId: string;
    cursor: { row: number; col: number } | [number, number];
    complete: boolean;
    pending: string | null;
  };

/**
 * The taught find targets ('x' on find-01) are NOT motion keys, so they must
 * survive the physical-keyboard allowlist while a find prefix is pending — the
 * unit tests that call processKey directly bypass this DOM filter entirely.
 */
describe('useVimKeyboard find motions', () => {
  beforeEach(() => {
    localStorage.clear();
    resetDojoDialogForTests();
    const before = VIM_LEVEL_IDS.slice(0, VIM_LEVEL_IDS.indexOf('find-01'));
    writeVimProgress({
      levels: Object.fromEntries(
        before.map((id) => [id, { completed: true, bestMoves: 1, stars: 3 }]),
      ),
    });
    openDojo({ gameId: 'vim', levelId: 'find-01' });
  });

  it('lets fx through the window keydown filter and completes the level', () => {
    render(
      <VimGameProvider>
        <Harness />
      </VimGameProvider>,
    );
    expect(readState().levelId).toBe('find-01');
    expect(readState().complete).toBe(false);

    fireEvent.keyDown(window, { key: 'f' });
    expect(readState().pending).toBe('f');

    // 'x' is not in the action-key allowlist — it must reach the machine anyway.
    fireEvent.keyDown(window, { key: 'x' });
    expect(readState().pending).toBeNull();
    // find-01's goal IS the x: fx lands on it and finishes the level.
    expect(readState().complete).toBe(true);
  });

  it('leaves keys typed in a dialog opened over the dojo to that dialog', () => {
    render(
      <VimGameProvider>
        <Harness />
      </VimGameProvider>,
    );
    const foreign = document.createElement('div');
    foreign.setAttribute('role', 'dialog');
    foreign.setAttribute('aria-modal', 'true');
    foreign.innerHTML = '<button type="button">Close</button>';
    document.body.append(foreign);
    try {
      fireEvent.keyDown(foreign.querySelector('button')!, { key: 'f' });
      expect(readState().pending).toBeNull();
    } finally {
      foreign.remove();
    }
    fireEvent.keyDown(window, { key: 'f' });
    expect(readState().pending).toBe('f');
  });
});
