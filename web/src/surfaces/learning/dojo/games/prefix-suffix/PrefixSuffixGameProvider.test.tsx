// @vitest-environment happy-dom

import { act, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/store/dojo/dojoAudio', () => ({
  playDojoError: vi.fn(),
  playDojoSuccess: vi.fn(),
  playDojoFanfare: vi.fn(),
  playDojoTone: vi.fn(),
  playDojoMelody: vi.fn(),
}));

import { getDojoProgressStore } from '@/store/dojo/dojoProgress';
import {
  PrefixSuffixGameProvider,
  SIDES_GAME_ID,
  usePrefixSuffixGame,
} from './PrefixSuffixGameProvider';
import { PrefixSuffixBoard } from './ui/PrefixSuffixBoard';
import { LEVEL_IDS } from './engine/sides';

function setup() {
  return renderHook(() => usePrefixSuffixGame(), { wrapper: PrefixSuffixGameProvider });
}

const done = { completed: true, bestMoves: 13, stars: 3 };

beforeEach(() => {
  history.replaceState(null, '', '/learn/dojo/prefix-suffix');
  localStorage.clear();
  getDojoProgressStore(SIDES_GAME_ID).write({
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

/** The textbook key run for an n-value row: w m per cell, ↵, w m per cell. */
function canonicalKeys(n: number): string[] {
  const pass = Array.from({ length: n }, () => ['w', 'm']).flat();
  return [...pass, 'Enter', ...pass];
}

describe('PrefixSuffixGameProvider', () => {
  it('opens on pass 1 with the cursor on the first cell and both registers at 1', () => {
    const { result } = setup();
    expect(result.current.levelId).toBe('xs-01');
    expect([result.current.state.pass, result.current.state.i]).toEqual([1, 0]);
    expect([result.current.state.pre, result.current.state.suf]).toEqual([1, 1]);
    expect(result.current.phase).toBe('write');
  });

  it('drives the canonical run to completion at par with the keys', () => {
    const { result } = setup();
    act(() => {
      result.current.dismissIntro();
    });
    press(result, canonicalKeys(3));
    expect(result.current.complete).toBe(true);
    expect(result.current.actions).toBe(13);
    expect(result.current.state.out).toEqual([15, 10, 6]);
    expect(result.current.finals).toBe(3);
  });

  it('refuses a fold before the write: an error, and the board does not move', () => {
    const { result } = setup();
    const before = result.current.state;
    press(result, ['m']);
    expect(result.current.error).toBe(true);
    expect(result.current.message).toContain('inside its own product');
    expect(result.current.state).toBe(before);
    // The shell counts a refusal as a spent action, same as every other dojo game.
    expect(result.current.actions).toBe(1);
    press(result, ['w']);
    expect(result.current.error).toBe(false);
    expect(result.current.state.out[0]).toBe(1);
  });

  it('refuses w and m past the right end and asks for the turn', () => {
    const { result } = setup();
    press(result, ['w', 'm', 'w', 'm', 'w', 'm']);
    expect(result.current.phase).toBe('turn');
    const before = result.current.state;
    press(result, ['w']);
    expect(result.current.error).toBe(true);
    expect(result.current.state).toBe(before);
    expect(result.current.message).toContain('Turn around with ↵');
    press(result, [' ']);
    expect(result.current.state.pass).toBe(2);
    expect(result.current.state.i).toBe(2);
  });

  it('the board survives a level switch to a longer row', () => {
    let send: (key: string) => boolean = () => false;
    function Harness() {
      send = usePrefixSuffixGame().handleKey;
      return <PrefixSuffixBoard />;
    }
    render(
      <PrefixSuffixGameProvider>
        <Harness />
      </PrefixSuffixGameProvider>,
    );
    for (const key of ['w', 'm', 'w', 'm', 'w', 'm', 'Enter']) {
      act(() => {
        send(key);
      });
    }
    expect(screen.getByLabelText(/Row of 3 values/)).toBeTruthy();
    expect(() =>
      act(() => {
        send(']');
      }),
    ).not.toThrow();
    expect(screen.getByLabelText(/Row of 4 values/)).toBeTruthy();
    expect(screen.getByLabelText('out[3] = blank, blank')).toBeTruthy();
  });
});
