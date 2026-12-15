// @vitest-environment happy-dom

import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/store/dojo/dojoAudio', () => ({
  playDojoError: vi.fn(),
  playDojoSuccess: vi.fn(),
  playDojoTone: vi.fn(),
  playDojoMelody: vi.fn(),
}));

import { playDojoMelody, playDojoSuccess } from '@/store/dojo/dojoAudio';
import { getDojoProgressStore } from '@/store/dojo/dojoProgress';
import { TopoGameProvider, TOPO_GAME_ID, useTopoGame } from './TopoGameProvider';

function setup() {
  return renderHook(() => useTopoGame(), { wrapper: TopoGameProvider });
}

beforeEach(() => {
  history.replaceState(null, '', '/learn/dojo/toposort');
  localStorage.clear();
  // The progress store is a module-level singleton, so clearing storage alone
  // would leave an earlier test's completed levels in memory and open the next
  // test on ts-02.
  getDojoProgressStore(TOPO_GAME_ID).write({ levels: {} });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('TopoGameProvider', () => {
  it('opens on the first level with only the in-degree-0 note ready', () => {
    const { result } = setup();
    expect(result.current.levelId).toBe('ts-01');
    expect(result.current.ready).toEqual([0]);
    expect(result.current.actions).toBe(0);
    expect(result.current.mistakes).toBe(0);
  });

  it('locking a ready note spends an action and frees its dependent', () => {
    const { result } = setup();
    act(() => {
      result.current.handleKey('1');
    });
    expect(result.current.locked).toEqual([0]);
    expect(result.current.actions).toBe(1);
    expect(result.current.ready).toEqual([1]);
  });

  it('refusing an unready note counts a mistake and shakes that note', () => {
    const { result } = setup();
    act(() => {
      result.current.handleKey('3');
    });
    expect(result.current.locked).toEqual([]);
    expect(result.current.mistakes).toBe(1);
    // The shell counts a refusal as a spent action, same as every other dojo game.
    expect(result.current.actions).toBe(1);
    expect(result.current.shake?.idx).toBe(2);
    expect(result.current.error).toBe(true);
  });

  it('the final lock plays the melody rather than the generic chime, and persists stars', () => {
    const { result } = setup();
    act(() => {
      result.current.handleKey('1');
    });
    act(() => {
      result.current.handleKey('2');
    });
    act(() => {
      result.current.handleKey('3');
    });
    expect(result.current.complete).toBe(true);
    expect(playDojoMelody).toHaveBeenCalledWith([0, 1, 2]);
    expect(playDojoSuccess).not.toHaveBeenCalled();

    const saved = getDojoProgressStore(TOPO_GAME_ID).read().levels['ts-01'];
    expect(saved?.completed).toBe(true);
    expect(saved?.bestMoves).toBe(3);
    expect(saved?.stars).toBeGreaterThan(0);
  });

  it('advancing to the next level clears the previous level‘s locked indices', () => {
    const { result } = setup();
    act(() => {
      result.current.handleKey('1');
    });
    act(() => {
      result.current.handleKey('2');
    });
    act(() => {
      result.current.handleKey('3');
    });
    act(() => {
      result.current.handleKey('Enter');
    });
    expect(result.current.levelId).toBe('ts-02');
    expect(result.current.locked).toEqual([]);
    expect(result.current.actions).toBe(0);
    expect(result.current.complete).toBe(false);
    expect(result.current.showIntro).toBe(false);
  });
});
