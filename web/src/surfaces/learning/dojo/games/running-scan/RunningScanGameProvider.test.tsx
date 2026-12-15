// @vitest-environment happy-dom

import { act, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/store/dojo/dojoAudio', () => ({
  playDojoClick: vi.fn(),
  playDojoError: vi.fn(),
  playDojoFanfare: vi.fn(),
  playDojoSuccess: vi.fn(),
  playDojoTone: vi.fn(),
  playDojoMelody: vi.fn(),
}));

import { getDojoProgressStore } from '@/store/dojo/dojoProgress';
import {
  CARRY_GAME_ID,
  RunningScanGameProvider,
  useRunningScanGame,
} from './RunningScanGameProvider';
import { RunningScanBoard } from './ui/RunningScanBoard';
import { KEY_LEGEND } from './ui/IntroCard';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  canonicalMove,
  createState,
  type CarryLevel,
  type CarryMoveKind,
} from './engine/carry';

function setup() {
  return renderHook(() => useRunningScanGame(), { wrapper: RunningScanGameProvider });
}

const done = { completed: true, bestMoves: 5, stars: 3 };

beforeEach(() => {
  history.replaceState(null, '', '/learn/dojo/running-scan');
  localStorage.clear();
  getDojoProgressStore(CARRY_GAME_ID).write({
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

/** The key each canonical move is pressed with, read off the level's own legend. */
const KEY_OF: Record<CarryMoveKind, string> = {
  low: 'b',
  sell: 's',
  hold: 'h',
  swap: 'x',
  extend: 'e',
  restart: 'v',
  stretch: 'e',
  walk: 'w',
  yes: 'y',
  no: 'n',
};

/** The keys of the textbook run over a level. */
function canonicalKeys(level: CarryLevel): string[] {
  let state = createState(level);
  const keys: string[] = [];
  while (!state.done) {
    const kind = canonicalMove(level, state)!;
    keys.push(KEY_OF[kind]);
    const result = applyMove(level, state, { kind });
    if (!result.ok) throw new Error(result.reason);
    state = result.state;
  }
  return keys;
}

describe('RunningScanGameProvider', () => {
  it('drives every authored level to completion at par with its own keys', () => {
    const { result } = setup();
    for (const level of LEVELS) {
      act(() => {
        result.current.selectLevel(level.id);
      });
      const keys = canonicalKeys(level);
      const legend = KEY_LEGEND[level.mode].flatMap(([caps]) =>
        caps.split('/').map((cap) => cap.trim()),
      );
      for (const key of keys) expect(legend, `${level.id} legend`).toContain(key);
      press(result, keys);
      expect(result.current.complete, level.id).toBe(true);
      expect(result.current.actions, level.id).toBe(level.par);
      expect(result.current.answer, level.id).not.toBeNull();
    }
  });

  it('refuses a wrong key with the numbers involved and never moves the board for it', () => {
    const { result } = setup();
    expect(result.current.levelId).toBe('cl-01');
    const fresh = result.current.state;
    // Day 0 of [7, 4, 2, 5, 8, 6]: minP is +∞, so only b is legal.
    press(result, ['s']);
    expect(result.current.error).toBe(true);
    expect(result.current.message).toContain('minP starts at +∞');
    expect(result.current.state).toBe(fresh);
    // A refusal still costs an action, per the dojo rules — it is never a step.
    expect(result.current.actions).toBe(1);
    press(result, ['b', 'b', 'b']);
    expect(result.current.state.i).toBe(3);
    // Day 3: 5 − 2 = 3 beats best = 0 — a hold is refused.
    press(result, ['h']);
    expect(result.current.error).toBe(true);
    expect(result.current.message).toContain('5 − 2 = 3 beats best = 0');
    expect(result.current.state.i).toBe(3);
    press(result, ['s']);
    expect(result.current.error).toBe(false);
    expect(result.current.state.best).toBe(3);
    expect(result.current.actions).toBe(6);
  });

  it('ignores another mode’s keys and plays the product swap rule', () => {
    const { result } = setup();
    act(() => {
      result.current.selectLevel('cl-03');
    });
    // A stock key on a product level is not this loop: unhandled, not refused.
    let handled = true;
    act(() => {
      handled = result.current.handleKey('b');
    });
    expect(handled).toBe(false);
    // [2, −3, 1, −2, 2]: the cursor starts on −3, so e is refused until x.
    const seeded = result.current.state;
    press(result, ['e']);
    expect(result.current.error).toBe(true);
    expect(result.current.message).toContain('-3 is negative');
    expect(result.current.state).toBe(seeded);
    press(result, ['x', 'v']);
    expect([result.current.state.hi, result.current.state.lo]).toEqual([-3, -6]);
  });

  it('the board survives a level switch onto a shorter row of another mode', () => {
    let send: (key: string) => boolean = () => false;
    function Harness() {
      send = useRunningScanGame().handleKey;
      return <RunningScanBoard />;
    }
    render(
      <RunningScanGameProvider>
        <Harness />
      </RunningScanGameProvider>,
    );
    // cl-02 is seven days of prices; walk into it, then step to the 5-value product row.
    for (const key of [']', 'b', 's', 'h']) {
      act(() => {
        send(key);
      });
    }
    expect(screen.getByLabelText(/Row of 7 cells/)).toBeTruthy();
    expect(() =>
      act(() => {
        send(']');
      }),
    ).not.toThrow();
    expect(screen.getByLabelText(/Row of 5 cells/)).toBeTruthy();
  });
});
