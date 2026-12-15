// @vitest-environment happy-dom

import { act, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/store/dojo/dojoAudio', () => ({
  playDojoError: vi.fn(),
  playDojoSuccess: vi.fn(),
  playDojoTone: vi.fn(),
  playDojoMelody: vi.fn(),
}));

import { getDojoProgressStore } from '@/store/dojo/dojoProgress';
import { FLIP_GAME_ID, ReversalGameProvider, useReversalGame } from './ReversalGameProvider';
import { ReversalBoard } from './ui/ReversalBoard';
import { LEVEL_IDS } from './engine/flip';

function setup() {
  return renderHook(() => useReversalGame(), { wrapper: ReversalGameProvider });
}

const done = { completed: true, bestMoves: 5, stars: 3 };

beforeEach(() => {
  history.replaceState(null, '', '/learn/dojo/reversal');
  localStorage.clear();
  getDojoProgressStore(FLIP_GAME_ID).write({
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

describe('ReversalGameProvider', () => {
  it('opens with the markers on the ends of the first segment', () => {
    const { result } = setup();
    expect(result.current.levelId).toBe('fp-01');
    expect([result.current.state.i, result.current.state.j]).toEqual([0, 3]);
    expect(result.current.segment.lo).toBe(0);
    expect(result.current.phase).toBe('swap');
  });

  it('leaving a three-segment level for a one-segment one re-seats the markers in the same render', () => {
    const { result } = setup();
    act(() => {
      result.current.selectLevel('fp-03');
    });
    // Seal the whole-row mirror: the markers move on to the second segment.
    press(result, ['s', '.', 's', '.', 's', '.', 'Enter']);
    expect(result.current.state.seg).toBe(1);
    // fp-02 is a plain reversal — one segment — so the old index has no segment.
    act(() => {
      result.current.handleKey('[');
    });
    expect(result.current.levelId).toBe('fp-02');
    expect(result.current.state.seg).toBe(0);
    expect(result.current.segments).toHaveLength(1);
    expect(result.current.segment).toBeDefined();
    expect(result.current.state.row).toEqual(['3', '9', '2', '7', '6', '1', '8']);
    expect(result.current.swaps).toBe(0);
  });

  it('names a tile by what the level says it is, not by what the tile looks like', () => {
    const { result } = setup();
    act(() => {
      result.current.selectLevel('fp-04');
    });
    // Walk the whole-row mirror until i and j meet on the middle tile.
    press(result, ['s', '.', 's', '.', 's', '.', 's', '.']);
    expect([result.current.state.i, result.current.state.j]).toEqual([4, 4]);
    act(() => {
      result.current.handleKey('s');
    });
    expect(result.current.message).toContain('the middle tile is its own mirror');
    expect(result.current.message).not.toContain('byte');
  });

  it('the board survives a level switch that lands on a shorter ladder', () => {
    let send: (key: string) => boolean = () => false;
    function Harness() {
      send = useReversalGame().handleKey;
      return <ReversalBoard />;
    }
    render(
      <ReversalGameProvider>
        <Harness />
      </ReversalGameProvider>,
    );
    // fp-03 is the rotation: three segments. Seal the whole-row mirror, then
    // step back to fp-02, which has one — the old segment index has no segment.
    for (const key of [']', ']', 's', '.', 's', '.', 's', '.', 'Enter']) {
      act(() => {
        send(key);
      });
    }
    expect(screen.getByLabelText(/Row of 6 tiles/)).toBeTruthy();
    expect(() =>
      act(() => {
        send('[');
      }),
    ).not.toThrow();
    expect(screen.getByLabelText(/Row of 7 tiles/)).toBeTruthy();
  });
});
