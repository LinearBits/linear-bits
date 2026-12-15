// @vitest-environment happy-dom

import { act, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/store/dojo/dojoAudio', () => ({
  playDojoError: vi.fn(),
  playDojoSuccess: vi.fn(),
  playDojoTone: vi.fn(),
  playDojoMelody: vi.fn(),
  playDojoFanfare: vi.fn(),
}));

import { getDojoProgressStore } from '@/store/dojo/dojoProgress';
import {
  NextPermutationGameProvider,
  PERMUTE_GAME_ID,
  useNextPermutationGame,
} from './NextPermutationGameProvider';
import { NextPermutationBoard } from './ui/NextPermutationBoard';
import {
  LEVELS,
  LEVEL_IDS,
  bruteForceNext,
  createState,
  type PermuteLevel,
} from './engine/permute';

function setup() {
  return renderHook(() => useNextPermutationGame(), { wrapper: NextPermutationGameProvider });
}

const done = { completed: true, bestMoves: 3, stars: 3 };

beforeEach(() => {
  history.replaceState(null, '', '/learn/dojo/next-permutation');
  localStorage.clear();
  getDojoProgressStore(PERMUTE_GAME_ID).write({
    levels: Object.fromEntries(LEVEL_IDS.map((id) => [id, done])),
  });
});

afterEach(() => {
  vi.clearAllMocks();
});

function press(result: { current: { handleKey: (key: string) => boolean } }, keys: string[]) {
  for (const key of keys) {
    act(() => {
      result.current.handleKey(key);
    });
  }
}

/** The key the textbook run presses next — the canonical run, one key at a time. */
function canonicalKey(game: ReturnType<typeof useNextPermutationGame>): string {
  const { state } = game;
  const { row, i, j, lo, hi } = state;
  if (state.phase === 'dip') return row[i]! < row[i + 1]! ? 'p' : 'h';
  if (state.phase === 'successor') return row[j]! > row[i]! ? 'x' : 'h';
  return lo < hi ? 's' : 'Enter';
}

describe('NextPermutationGameProvider', () => {
  it('opens with i on the second-to-last tile, scanning for the dip', () => {
    const { result } = setup();
    expect(result.current.levelId).toBe('np-01');
    expect([result.current.phase, result.current.state.i]).toEqual(['dip', 1]);
    expect(result.current.tail).toEqual({ lo: 2, hi: 2 });
  });

  it('drives every authored level to completion at par with the canonical keys', () => {
    const { result } = setup();
    for (const level of LEVELS) {
      act(() => {
        result.current.selectLevel(level.id);
      });
      // Dismiss the intro so the first Enter is a move, not a "start".
      act(() => {
        result.current.setShowIntro(false);
      });
      let guard = 0;
      while (!result.current.complete && guard < 60) {
        press(result, [canonicalKey(result.current)]);
        guard += 1;
      }
      expect(result.current.complete, level.id).toBe(true);
      expect(result.current.actions, level.id).toBe(level.par);
      expect(result.current.error, level.id).toBe(false);
      expect(result.current.state.row, level.id).toEqual(bruteForceNext(level.nums));
    }
  });

  it('refuses a wrong key with the values involved and leaves the board alone', () => {
    const { result } = setup();
    act(() => {
      result.current.selectLevel('np-04');
    });
    const fresh = result.current.state;
    // i starts on 2 over 1: the suffix still falls, so p is refused.
    press(result, ['p']);
    expect(result.current.error).toBe(true);
    expect(result.current.message).toContain('2 > 1');
    expect(result.current.state).toBe(fresh);
    expect(result.current.state).toEqual(createState(LEVELS[3]!));
    // A refusal still costs an action, per the dojo rules — it is never a step.
    expect(result.current.actions).toBe(1);
    // Walk onto the equal pair 9, 9 and try to pin it.
    press(result, ['h', 'h']);
    expect(result.current.error).toBe(false);
    expect(result.current.state.i).toBe(3);
    press(result, ['p']);
    expect(result.current.message).toContain('9 = 9 is not a rise');
    expect(result.current.state.i).toBe(3);
    // Pin the real dip, then try to exchange with a value equal to it.
    press(result, ['h', 'p', 'h']);
    expect(result.current.phase).toBe('successor');
    const atEqual = result.current.state;
    press(result, ['x']);
    expect(result.current.message).toContain('2 equals the dip 2');
    expect(result.current.state).toBe(atEqual);
    expect(result.current.swaps).toBe(0);
    // A flip key before the exchange is a key from the wrong scan.
    press(result, ['s']);
    expect(result.current.message).toContain('Flipping now would skip the exchange');
    expect(result.current.state).toBe(atEqual);
    expect(result.current.actions).toBe(9);
  });

  it('walking i off the left end of the last arrangement flips the whole row', () => {
    const { result } = setup();
    act(() => {
      result.current.selectLevel('np-05');
    });
    press(result, ['h', 'h', 'h', 'h', 'h']);
    expect(result.current.phase).toBe('flip');
    expect(result.current.noDip).toBe(true);
    expect(result.current.tail).toEqual({ lo: 0, hi: 5 });
    expect(result.current.message).toContain('last arrangement');
    press(result, ['s', 's', 's', 'Enter']);
    expect(result.current.complete).toBe(true);
    expect(result.current.state.row).toEqual([1, 3, 4, 6, 7, 9]);
    expect(result.current.actions).toBe(LEVELS[4]!.par);
  });

  it('restarts the level on Escape', () => {
    const { result } = setup();
    act(() => {
      result.current.selectLevel('np-02');
    });
    press(result, ['h', 'h', 'p']);
    expect(result.current.phase).toBe('successor');
    press(result, ['Escape']);
    expect(result.current.phase).toBe('dip');
    expect(result.current.actions).toBe(0);
    expect(result.current.swaps).toBe(0);
  });

  it('the board survives a level switch onto a shorter row', () => {
    const levels: PermuteLevel[] = [
      { ...LEVELS[3]!, id: 'np-01' },
      { ...LEVELS[0]!, id: 'np-02' },
    ];
    let send: (key: string) => boolean = () => false;
    function Harness() {
      send = useNextPermutationGame().handleKey;
      return <NextPermutationBoard />;
    }
    render(
      <NextPermutationGameProvider levels={levels}>
        <Harness />
      </NextPermutationGameProvider>,
    );
    // Seven values: walk i to the dip, pin it, and walk j to the right end of the bigger values.
    for (const key of ['h', 'h', 'h', 'p', 'h', 'h']) {
      act(() => {
        send(key);
      });
    }
    expect(screen.getByLabelText(/Row of 7 values/)).toBeTruthy();
    expect(() =>
      act(() => {
        send(']');
      }),
    ).not.toThrow();
    expect(screen.getByLabelText(/Row of 3 values/)).toBeTruthy();
  });
});
