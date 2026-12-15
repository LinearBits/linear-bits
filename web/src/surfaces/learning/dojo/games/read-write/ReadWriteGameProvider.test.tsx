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
import { COMPACT_GAME_ID, ReadWriteGameProvider, useReadWriteGame } from './ReadWriteGameProvider';
import { ReadWriteBoard } from './ui/ReadWriteBoard';
import { keyLegendFor } from './ui/IntroCard';
import { LEVEL_IDS } from './engine/compact';

function setup() {
  return renderHook(() => useReadWriteGame(), { wrapper: ReadWriteGameProvider });
}

const done = { completed: true, bestMoves: 5, stars: 3 };

beforeEach(() => {
  history.replaceState(null, '', '/learn/dojo/read-write');
  localStorage.clear();
  getDojoProgressStore(COMPACT_GAME_ID).write({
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

describe('ReadWriteGameProvider', () => {
  it('opens move zeroes with both pointers on slot 0', () => {
    const { result } = setup();
    expect(result.current.levelId).toBe('wh-01');
    expect([result.current.state.r, result.current.state.w]).toEqual([0, 0]);
    expect(result.current.phase).toBe('scan');
    expect(result.current.keepers).toBe(4);
  });

  it('keys drive the canonical move-zeroes run to completion at par', () => {
    const { result } = setup();
    // [4, 0, 6, 9, 2]: keep, skip, keep, keep, keep, then one zero-fill.
    press(result, ['k', 's', 'k', 'k', 'k']);
    expect(result.current.phase).toBe('fill');
    expect(result.current.state.row).toEqual([4, 6, 9, 2, 2]);
    press(result, ['z']);
    expect(result.current.complete).toBe(true);
    expect(result.current.state.row).toEqual([4, 6, 9, 2, 0]);
    expect(result.current.actions).toBe(result.current.level.par);
    expect(result.current.writes).toBe(5);
  });

  it('a refused key sets an error, names the values, and leaves the row alone', () => {
    const { result } = setup();
    press(result, ['k']);
    const before = result.current.state;
    press(result, ['k']);
    expect(result.current.error).toBe(true);
    expect(result.current.message).toContain('nums[1] is 0');
    expect(result.current.state).toBe(before);
    expect(result.current.writes).toBe(1);
    // A refusal still costs an action, per the dojo rules.
    expect(result.current.actions).toBe(2);
    press(result, ['s']);
    expect(result.current.error).toBe(false);
    expect(result.current.state.r).toBe(2);
  });

  it('refuses ↵ on move zeroes — the problem returns nothing', () => {
    const { result } = setup();
    press(result, ['k', 'Enter']);
    expect(result.current.error).toBe(true);
    expect(result.current.message).toContain('returns nothing');
    expect(result.current.state.r).toBe(1);
  });

  it('plays remove duplicates from slot 1 and returns k with ↵', () => {
    const { result } = setup();
    act(() => {
      result.current.selectLevel('wh-03');
    });
    // [1, 1, 2, 3, 3, 3, 5]: slot 0 is kept for free.
    expect([result.current.state.r, result.current.state.w]).toEqual([1, 1]);
    press(result, ['z']);
    expect(result.current.error).toBe(true);
    expect(result.current.message).toContain('never fills');
    press(result, ['k']);
    expect(result.current.message).toContain('nums[1] = 1 equals nums[0] = 1');
    press(result, ['s', 'k', 'k', 's', 's']);
    expect(result.current.phase).toBe('scan');
    press(result, ['Enter']);
    expect(result.current.error).toBe(true);
    press(result, ['k']);
    expect(result.current.phase).toBe('answer');
    press(result, ['Enter']);
    expect(result.current.complete).toBe(true);
    expect(result.current.state.k).toBe(4);
    expect(result.current.state.row.slice(0, 4)).toEqual([1, 2, 3, 5]);
  });

  it('shows only the current mode’s keys on the controller', () => {
    expect(keyLegendFor('zeros').map(([key]) => key)).toEqual(['k', 's', 'z', 'esc']);
    expect(keyLegendFor('dedupe').map(([key]) => key)).toEqual(['k', 's', '↵', 'esc']);
  });

  it('the board survives a level switch onto a row of a different length and mode', () => {
    let send: (key: string) => boolean = () => false;
    function Harness() {
      send = useReadWriteGame().handleKey;
      return <ReadWriteBoard />;
    }
    render(
      <ReadWriteGameProvider>
        <Harness />
      </ReadWriteGameProvider>,
    );
    expect(screen.getByLabelText(/Row of 5 slots/)).toBeTruthy();
    for (const key of ['k', 's', 'k', 'k', 'k']) {
      act(() => {
        send(key);
      });
    }
    expect(screen.getByLabelText(/nums\[4\] = 2, to fill with 0/)).toBeTruthy();
    expect(() => {
      act(() => {
        send(']');
      });
      act(() => {
        send(']');
      });
    }).not.toThrow();
    expect(screen.getByLabelText(/Row of 7 slots/)).toBeTruthy();
    expect(screen.getByLabelText(/nums\[0\] = 1, kept/)).toBeTruthy();
    expect(screen.getByLabelText(/nums\[1\] = 1, under r, w/)).toBeTruthy();
  });
});
