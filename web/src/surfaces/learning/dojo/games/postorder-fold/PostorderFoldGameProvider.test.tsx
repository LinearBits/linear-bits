// @vitest-environment happy-dom

import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/store/dojo/dojoAudio', () => ({
  playDojoError: vi.fn(),
  playDojoSuccess: vi.fn(),
  playDojoTone: vi.fn(),
  playDojoMelody: vi.fn(),
}));

import { getDojoProgressStore } from '@/store/dojo/dojoProgress';
import { LEVELS } from './engine/fold';
import { FOLD_GAME_ID, PostorderFoldGameProvider, useFoldGame } from './PostorderFoldGameProvider';

function setup() {
  return renderHook(() => useFoldGame(), { wrapper: PostorderFoldGameProvider });
}

const done = { completed: true, bestMoves: 20, stars: 3 };

beforeEach(() => {
  history.replaceState(null, '', '/learn/dojo/postorder-fold');
  localStorage.clear();
  getDojoProgressStore(FOLD_GAME_ID).write({ levels: {} });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('PostorderFoldGameProvider', () => {
  it('opens on the first level at the root with every call open', () => {
    const { result } = setup();
    expect(result.current.levelId).toBe('pf-01');
    expect(result.current.state.cursor).toBe(0);
    expect(result.current.returnedCount).toBe(0);
    expect(result.current.pending?.child).toBe(1);
  });

  it('a descent is a call and a leaf return pops back to the parent', () => {
    const { result } = setup();
    act(() => {
      result.current.handleKey('d');
    });
    act(() => {
      result.current.handleKey('d');
    });
    expect(result.current.state.cursor).toBe(3);
    act(() => {
      result.current.handleKey('Enter');
    });
    expect(result.current.state.cursor).toBe(1);
    expect(result.current.returnedCount).toBe(1);
    expect(result.current.actions).toBe(3);
  });

  it('switching to a smaller level mid-run starts that level fresh instead of reading the old cursor', () => {
    getDojoProgressStore(FOLD_GAME_ID).write({
      levels: { 'pf-01': done, 'pf-02': done, 'pf-03': done, 'pf-04': done },
    });
    const { result } = setup();
    act(() => {
      result.current.selectLevel('pf-05');
    });
    expect(result.current.levelId).toBe('pf-05');
    // Walk the cursor past the node count of the smaller level: 9 → 0, 1, 3, 7.
    for (const key of ['d', 'd', 'd']) {
      act(() => {
        result.current.handleKey(key);
      });
    }
    expect(result.current.state.cursor).toBeGreaterThanOrEqual(LEVELS[0]!.nodes.length);
    act(() => {
      result.current.selectLevel('pf-01');
    });
    expect(result.current.levelId).toBe('pf-01');
    expect(result.current.state.cursor).toBe(0);
    expect(result.current.state.returned).toHaveLength(LEVELS[0]!.nodes.length);
    expect(result.current.returnedCount).toBe(0);
    expect(result.current.actions).toBe(0);
    expect(result.current.pending?.child).toBe(1);
  });

  it('the -1 flag at a leaf points to ↵, not to a nil child', () => {
    getDojoProgressStore(FOLD_GAME_ID).write({
      levels: { 'pf-01': done, 'pf-02': done, 'pf-03': done },
    });
    const { result } = setup();
    act(() => {
      result.current.selectLevel('pf-04');
    });
    for (const key of ['d', 'd']) {
      act(() => {
        result.current.handleKey(key);
      });
    }
    expect(result.current.state.cursor).toBe(3);
    act(() => {
      result.current.handleKey('-');
    });
    expect(result.current.error).toBe(true);
    expect(result.current.message).toContain('Return 1 with ↵');
    expect(result.current.message).not.toContain('h or l');
  });
});
