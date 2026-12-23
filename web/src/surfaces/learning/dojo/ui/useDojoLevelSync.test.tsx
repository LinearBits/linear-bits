/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getDojoDialogState,
  openDojo,
  resetDojoDialogForTests,
} from '@/store/dojo/dojoDialogStore';
import type { DojoProgress } from '@/store/dojo/dojoProgress';
import { useDojoLevelSync } from './useDojoLevelSync';

const GAME_ID = 'problem:history-test';
const FIRST_LEVEL = `${GAME_ID}:recognize`;
const SECOND_LEVEL = `${GAME_ID}:invariant`;
const LEVEL_IDS = [FIRST_LEVEL, SECOND_LEVEL];
const PROGRESS: DojoProgress = {
  levels: {
    [FIRST_LEVEL]: { completed: true, bestMoves: 1, stars: 3 },
  },
};

function Harness() {
  const { levelId, selectLevel } = useDojoLevelSync({
    gameId: GAME_ID,
    levelIds: LEVEL_IDS,
    hasLevel: (id) => LEVEL_IDS.includes(id),
    readProgress: () => PROGRESS,
    firstIncomplete: () => SECOND_LEVEL,
  });
  return (
    <>
      <output>{levelId}</output>
      <button tabIndex={0} type="button" onClick={() => selectLevel(SECOND_LEVEL)}>
        Open invariant
      </button>
    </>
  );
}

describe('useDojoLevelSync on the Dojo route', () => {
  beforeEach(() => {
    resetDojoDialogForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetDojoDialogForTests();
  });

  it('replaces an invalid deep-linked level with the unlocked fallback', async () => {
    history.replaceState(null, '', `/learn/dojo#g/${GAME_ID}/not-a-level`);
    openDojo({ gameId: GAME_ID, levelId: 'not-a-level' });
    const replaceState = vi.spyOn(history, 'replaceState');

    render(<Harness />);

    await waitFor(() => expect(screen.getByText(SECOND_LEVEL)).toBeTruthy());
    expect(getDojoDialogState().levelId).toBe(SECOND_LEVEL);
    expect(location.hash).toBe(
      `#g/${encodeURIComponent(GAME_ID)}/${encodeURIComponent(SECOND_LEVEL)}`,
    );
    expect(replaceState).toHaveBeenCalled();
  });

  it('pushes user level navigation so Back can restore the prior gate', async () => {
    history.replaceState(null, '', `/learn/dojo#g/${GAME_ID}/${encodeURIComponent(FIRST_LEVEL)}`);
    openDojo({ gameId: GAME_ID, levelId: FIRST_LEVEL });
    render(<Harness />);
    await waitFor(() => expect(screen.getByText(FIRST_LEVEL)).toBeTruthy());
    const pushState = vi.spyOn(history, 'pushState');

    fireEvent.click(screen.getByRole('button', { name: 'Open invariant' }));

    await waitFor(() => expect(screen.getByText(SECOND_LEVEL)).toBeTruthy());
    expect(location.hash).toBe(
      `#g/${encodeURIComponent(GAME_ID)}/${encodeURIComponent(SECOND_LEVEL)}`,
    );
    expect(pushState).toHaveBeenCalled();
  });
});
