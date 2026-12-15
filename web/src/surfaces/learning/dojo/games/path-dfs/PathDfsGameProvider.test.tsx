// @vitest-environment happy-dom

import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/store/dojo/dojoAudio', () => ({
  playDojoError: vi.fn(),
  playDojoSuccess: vi.fn(),
  playDojoFanfare: vi.fn(),
  playDojoTone: vi.fn(),
  playDojoMelody: vi.fn(),
}));

import { getDojoProgressStore } from '@/store/dojo/dojoProgress';
import { DELVE_GAME_ID, PathDfsGameProvider, usePathDfsGame } from './PathDfsGameProvider';

const done = { completed: true, bestMoves: 10, stars: 3 };

beforeEach(() => {
  history.replaceState(null, '', '/learn/dojo/path-dfs');
  localStorage.clear();
  getDojoProgressStore(DELVE_GAME_ID).write({
    levels: { 'dv-01': done, 'dv-02': done, 'dv-03': done },
  });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('PathDfsGameProvider', () => {
  it('moves on from the grid level to a smaller graph without reading the old stack', () => {
    // dv-04 ends with the whole S→D path still on the stack, its top on a cell
    // number dv-05 (six caverns) does not have. The reset used to run in an
    // effect, after a render that paired dv-05 with that stack — and the
    // provider value threw reading the missing node's exits.
    const { result } = renderHook(() => usePathDfsGame(), { wrapper: PathDfsGameProvider });
    act(() => {
      result.current.selectLevel('dv-04');
    });
    expect(result.current.levelId).toBe('dv-04');

    for (let guard = 0; guard < 200 && !result.current.complete; guard += 1) {
      const key = result.current.atTarget
        ? 'e'
        : result.current.nextSlot !== null
          ? String(result.current.nextSlot)
          : 'u';
      act(() => {
        result.current.handleKey(key);
      });
    }
    expect(result.current.complete).toBe(true);

    act(() => {
      result.current.handleKey('Enter');
    });
    expect(result.current.levelId).toBe('dv-05');
    expect(result.current.complete).toBe(false);
    expect(result.current.state.stack).toHaveLength(1);
  });
});
