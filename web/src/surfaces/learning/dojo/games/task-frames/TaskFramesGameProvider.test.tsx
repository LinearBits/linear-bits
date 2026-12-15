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
  FRAMES_GAME_ID,
  TaskFramesGameProvider,
  useTaskFramesGame,
} from './TaskFramesGameProvider';
import { FramesBoard } from './ui/FramesBoard';
import { LEVEL_IDS } from './engine/frames';

function setup() {
  return renderHook(() => useTaskFramesGame(), { wrapper: TaskFramesGameProvider });
}

const done = { completed: true, bestMoves: 4, stars: 3 };

beforeEach(() => {
  history.replaceState(null, '', '/learn/dojo/task-frames');
  localStorage.clear();
  getDojoProgressStore(FRAMES_GAME_ID).write({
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

describe('TaskFramesGameProvider', () => {
  it('opens on the first bar with empty registers', () => {
    const { result } = setup();
    expect(result.current.levelId).toBe('cf-01');
    expect(result.current.phase).toBe('scan');
    expect([result.current.state.cursor, result.current.state.maxF]).toEqual([0, 0]);
    expect(result.current.bars.map((bar) => bar.letter)).toEqual(['A', 'B', 'C']);
  });

  it('keys drive the canonical run to the answer at par', () => {
    const { result } = setup();
    press(result, ['m', 's', 's']);
    expect(result.current.phase).toBe('verdict');
    expect([result.current.frame, result.current.len]).toEqual([7, 6]);
    expect(result.current.layout.idle).toBe(1);
    press(result, ['f']);
    expect(result.current.complete).toBe(true);
    expect(result.current.state.answer).toBe(7);
    expect(result.current.actions).toBe(result.current.level.par);
  });

  it('a refused key sets an error, names the numbers, and leaves the board alone', () => {
    const { result } = setup();
    press(result, ['m']);
    const before = result.current.state;
    act(() => {
      result.current.handleKey('m');
    });
    expect(result.current.error).toBe(true);
    expect(result.current.message).toContain('B ran 2 times, below maxF = 3');
    expect(result.current.state).toBe(before);
    // A refusal still costs an action, per the dojo rules — that is the star.
    expect(result.current.actions).toBe(2);

    press(result, ['s', 's']);
    expect(result.current.error).toBe(false);
    const scanned = result.current.state;
    press(result, ['l']);
    expect(result.current.error).toBe(true);
    expect(result.current.message).toContain('len = 6 is shorter than frame = 7');
    expect(result.current.state).toBe(scanned);
    expect(result.current.complete).toBe(false);
  });

  it('refuses a verdict before the scan is done', () => {
    const { result } = setup();
    press(result, ['m']);
    const before = result.current.state;
    press(result, ['f']);
    expect(result.current.error).toBe(true);
    expect(result.current.message).toContain('Still scanning');
    expect(result.current.state).toBe(before);
  });

  it('length wins where the tasks overflow the frame', () => {
    const { result } = setup();
    act(() => {
      result.current.selectLevel('cf-04');
    });
    press(result, ['m', 'm', 'm', 's', 's', 's']);
    expect(result.current.layout.overflow).toHaveLength(5);
    press(result, ['l']);
    expect(result.current.complete).toBe(true);
    expect(result.current.state.answer).toBe(10);
  });

  it('the board survives a level switch mid-scan', () => {
    let send: (key: string) => boolean = () => false;
    function Harness() {
      send = useTaskFramesGame().handleKey;
      return <FramesBoard />;
    }
    render(
      <TaskFramesGameProvider>
        <Harness />
      </TaskFramesGameProvider>,
    );
    // cf-05 has seven bars: scan most of them, then step back to cf-04.
    for (const key of [']', ']', ']', ']', 'm', 'm', 's', 't', 's', 's']) {
      act(() => {
        send(key);
      });
    }
    expect(screen.getByLabelText(/Frame of 5 rows/)).toBeTruthy();
    expect(() =>
      act(() => {
        send('[');
      }),
    ).not.toThrow();
    expect(screen.queryByLabelText(/Frame of/)).toBeNull();
    expect(screen.getByLabelText(/Count pass: D 1, B 2, A 3, E 1, C 2, F 1/)).toBeTruthy();
  });
});
