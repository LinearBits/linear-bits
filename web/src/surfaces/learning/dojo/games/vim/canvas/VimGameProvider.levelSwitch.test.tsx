/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openDojo, resetDojoDialogForTests } from '@/store/dojo/dojoDialogStore';
import { readVimProgress, writeVimProgress } from '@/store/vim/vimProgress';
import { useVimKeyboard } from './hooks/useVimKeyboard';
import { VimGameProvider, useVimGame } from './VimGameProvider';

vi.mock('@/store/dojo/dojoAudio', () => ({
  playDojoError: vi.fn(),
  playDojoSuccess: vi.fn(),
  playDojoMelody: vi.fn(),
  playDojoTone: vi.fn(),
}));

function Harness() {
  useVimKeyboard();
  const { levelId, complete, selectLevel } = useVimGame();
  return (
    <>
      <output data-testid="state">{JSON.stringify({ levelId, complete })}</output>
      <button tabIndex={0} type="button" onClick={() => selectLevel('basic-01')}>
        level one
      </button>
    </>
  );
}

describe('switching Vim levels', () => {
  beforeEach(() => {
    localStorage.clear();
    resetDojoDialogForTests();
    writeVimProgress({ levels: { 'basic-01': { completed: true, bestMoves: 3, stars: 3 } } });
    openDojo({ gameId: 'vim', levelId: 'basic-02' });
  });

  it('never credits the new level with the previous level cursor and moves', () => {
    render(
      <VimGameProvider>
        <Harness />
      </VimGameProvider>,
    );
    fireEvent.keyDown(window, { key: 'l' });
    fireEvent.keyDown(window, { key: 'j' });
    act(() => {
      fireEvent.click(screen.getByText('level one'));
    });
    const state = JSON.parse(screen.getByTestId('state').textContent ?? '{}');
    expect(state).toEqual({ levelId: 'basic-01', complete: false });
    expect(readVimProgress().levels['basic-01']?.bestMoves).toBe(3);
  });
});
