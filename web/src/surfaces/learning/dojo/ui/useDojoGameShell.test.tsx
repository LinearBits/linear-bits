// @vitest-environment happy-dom

import { act, render, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/store/dojo/dojoAudio', () => ({
  playDojoError: vi.fn(),
  playDojoSuccess: vi.fn(),
  playDojoFanfare: vi.fn(),
  playDojoClick: vi.fn(),
  playDojoBisect: vi.fn(),
  playDojoSwap: vi.fn(),
  playDojoTone: vi.fn(),
  playDojoMelody: vi.fn(),
}));
vi.mock('@/lib/analytics/engagement', () => ({ recordEngagement: vi.fn() }));

import { recordEngagement } from '@/lib/analytics/engagement';
import { playDojoError, playDojoFanfare, playDojoSuccess } from '@/store/dojo/dojoAudio';
import { getDojoProgressStore } from '@/store/dojo/dojoProgress';
import { useDojoGameShell } from './useDojoGameShell';

interface TestLevel {
  id: string;
  par: number;
}

const LEVELS: TestLevel[] = [
  { id: 'l1', par: 2 },
  { id: 'l2', par: 2 },
  { id: 'l3', par: 2 },
];
const LEVEL_IDS = LEVELS.map((l) => l.id);

const getLevel = (id: string) => LEVELS.find((l) => l.id === id);
const nextLevelId = (id: string) => LEVEL_IDS[LEVEL_IDS.indexOf(id) + 1] ?? null;

let seq = 0;

function setup() {
  const gameId = `shell-test-${++seq}`;
  const hook = renderHook(() =>
    useDojoGameShell({ gameId, levels: LEVELS, levelIds: LEVEL_IDS, getLevel, nextLevelId }),
  );
  return { hook, gameId };
}

beforeEach(() => {
  history.replaceState(null, '', '/learn/dojo');
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('useDojoGameShell', () => {
  it('starts on the first incomplete level with fresh shell state', () => {
    const { hook } = setup();
    const shell = hook.result.current;
    expect(shell.levelId).toBe('l1');
    expect(shell.level.id).toBe('l1');
    expect(shell.nextId).toBe('l2');
    expect(shell.completedCount).toBe(0);
    expect(shell.actions).toBe(0);
    expect(shell.message).toBeUndefined();
    expect(shell.error).toBe(false);
    expect(shell.complete).toBe(false);
    expect(shell.showIntro).toBe(false);
  });

  it('failAction costs an action, sets the cue, and plays the error thud', () => {
    const { hook } = setup();
    act(() => hook.result.current.failAction('wrong move'));
    expect(hook.result.current.actions).toBe(1);
    expect(hook.result.current.error).toBe(true);
    expect(hook.result.current.message).toBe('wrong move');
    expect(playDojoError).toHaveBeenCalledTimes(1);
  });

  it('shakes the attached stage markers on the DOM', () => {
    vi.useFakeTimers();
    const { hook } = setup();
    const stage = document.createElement('div');
    stage.innerHTML =
      '<p data-dojo-shake="true"></p><span data-dojo-shake="3"></span><span data-dojo-shake="4"></span>';
    const [board, node3, node4] = Array.from(stage.children);
    act(() => hook.result.current.shakeRef(stage));

    act(() => hook.result.current.failAction('wrong move'));
    expect(hook.result.current.error).toBe(true);
    expect(board!.classList.contains('vim-maze-cursor--shake')).toBe(true);
    expect(node3!.classList.contains('vim-maze-cursor--shake')).toBe(false);

    act(() => hook.result.current.triggerShake(3));
    expect(board!.classList.contains('vim-maze-cursor--shake')).toBe(false);
    expect(node3!.classList.contains('vim-maze-cursor--shake')).toBe(true);
    expect(node4!.classList.contains('vim-maze-cursor--shake')).toBe(false);

    const before = hook.result.current;
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(node3!.classList.contains('vim-maze-cursor--shake')).toBe(false);
    // The shake ending is not a state change: no new shell object.
    expect(hook.result.current).toBe(before);

    act(() => hook.result.current.failAction('again'));
    act(() => hook.result.current.resetShell());
    expect(board!.classList.contains('vim-maze-cursor--shake')).toBe(false);

    act(() => hook.result.current.failAction('once more'));
    hook.unmount();
    expect(board!.classList.contains('vim-maze-cursor--shake')).toBe(false);
  });

  it('restarts a shake that is still running when another refusal lands', () => {
    vi.useFakeTimers();
    const { hook } = setup();
    const stage = document.createElement('div');
    stage.innerHTML = '<p data-dojo-shake="true"></p>';
    const board = stage.firstElementChild!;
    act(() => hook.result.current.shakeRef(stage));

    act(() => hook.result.current.failAction('first'));
    act(() => {
      vi.advanceTimersByTime(150);
    });
    const classChanges = new MutationObserver(() => {});
    classChanges.observe(board, { attributeFilter: ['class'], attributeOldValue: true });
    act(() => hook.result.current.failAction('second'));
    const classesBefore = classChanges.takeRecords().map((record) => record.oldValue ?? '');
    classChanges.disconnect();

    // Only taking the class off and putting it back restarts a CSS animation.
    expect(classesBefore.some((classes) => !classes.includes('vim-maze-cursor--shake'))).toBe(true);
    expect(board.classList.contains('vim-maze-cursor--shake')).toBe(true);

    act(() => {
      vi.advanceTimersByTime(299);
    });
    expect(board.classList.contains('vim-maze-cursor--shake')).toBe(true);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(board.classList.contains('vim-maze-cursor--shake')).toBe(false);
  });

  it('finishLevel completes the level and persists progress', () => {
    const { hook, gameId } = setup();
    act(() => hook.result.current.finishLevel(3, 'won'));
    expect(hook.result.current.complete).toBe(true);
    expect(hook.result.current.message).toBe('won');
    expect(playDojoSuccess).toHaveBeenCalledTimes(1);
    expect(playDojoFanfare).not.toHaveBeenCalled();
    expect(hook.result.current.completedCount).toBe(1);
    const saved = getDojoProgressStore(gameId).read().levels['l1'];
    expect(saved?.completed).toBe(true);
    expect(saved?.bestMoves).toBe(3);
    expect(saved?.stars).toBeGreaterThan(0);
  });

  it('plays the fanfare instead of the arpeggio on an at-par win, never both', () => {
    const { hook } = setup();
    act(() => hook.result.current.finishLevel(2, 'won'));
    expect(playDojoFanfare).toHaveBeenCalledTimes(1);
    expect(playDojoSuccess).not.toHaveBeenCalled();
  });

  it('plays a game-supplied chime alone', () => {
    const { hook } = setup();
    const chime = vi.fn();
    act(() => hook.result.current.finishLevel(1, 'won', chime));
    expect(chime).toHaveBeenCalledTimes(1);
    expect(playDojoFanfare).not.toHaveBeenCalled();
    expect(playDojoSuccess).not.toHaveBeenCalled();
  });

  it('records only completions — the dialog store owns dojo_started', () => {
    const { hook, gameId } = setup();
    expect(recordEngagement).not.toHaveBeenCalled();
    act(() => hook.result.current.finishLevel(2, 'done'));
    expect(recordEngagement).toHaveBeenCalledTimes(1);
    expect(recordEngagement).toHaveBeenCalledWith('dojo_completed', {
      section: 'dojo',
      feature: 'dojo',
      contentId: gameId,
    });
  });

  it('resetShell clears actions, message, error, and complete', () => {
    const { hook } = setup();
    act(() => hook.result.current.failAction('oops'));
    act(() => hook.result.current.finishLevel(3, 'done'));
    act(() => hook.result.current.resetShell());
    expect(hook.result.current.actions).toBe(0);
    expect(hook.result.current.message).toBeUndefined();
    expect(hook.result.current.error).toBe(false);
    expect(hook.result.current.complete).toBe(false);
  });

  it('stepLevel only moves onto unlocked levels', () => {
    const { hook } = setup();
    act(() => hook.result.current.stepLevel(1));
    expect(hook.result.current.levelId).toBe('l1');
    act(() => hook.result.current.finishLevel(2, 'won'));
    act(() => hook.result.current.stepLevel(1));
    expect(hook.result.current.levelId).toBe('l2');
    act(() => hook.result.current.stepLevel(-1));
    expect(hook.result.current.levelId).toBe('l1');
  });

  it('handleCompleteKey advances on Enter, resets on r, ignores the rest', () => {
    const { hook } = setup();
    act(() => hook.result.current.finishLevel(2, 'won'));
    const reset = vi.fn();

    let handled = false;
    act(() => {
      handled = hook.result.current.handleCompleteKey('r', reset);
    });
    expect(handled).toBe(true);
    expect(reset).toHaveBeenCalledTimes(1);

    act(() => {
      handled = hook.result.current.handleCompleteKey('x', reset);
    });
    expect(handled).toBe(false);

    act(() => {
      handled = hook.result.current.handleCompleteKey('Enter', reset);
    });
    expect(handled).toBe(true);
    expect(hook.result.current.levelId).toBe('l2');
    act(() => hook.result.current.finishLevel(2, 'won'));
    act(() => {
      handled = hook.result.current.handleCompleteKey('Enter', reset);
    });
    expect(handled).toBe(true);
    expect(hook.result.current.levelId).toBe('l3');
    expect(hook.result.current.handleCompleteKey('Enter', reset)).toBe(false);
  });

  it('hands back one shell object per state change with the totals derived once', () => {
    const { hook, gameId } = setup();
    const first = hook.result.current;
    hook.rerender();
    expect(hook.result.current).toBe(first);
    expect(first.totalStars).toBe(0);

    act(() => hook.result.current.finishLevel(2, 'won'));
    const after = hook.result.current;
    expect(after).not.toBe(first);
    expect(after.completedCount).toBe(1);
    expect(after.totalStars).toBe(getDojoProgressStore(gameId).read().levels['l1']?.stars);
    hook.rerender();
    expect(hook.result.current).toBe(after);
  });

  it('dismissIntro hides the intro card', () => {
    const { hook } = setup();
    act(() => hook.result.current.dismissIntro());
    expect(hook.result.current.showIntro).toBe(false);
  });

  it('never shows the next level a completion it did not earn', () => {
    // Providers reset the shell from an effect, which runs after the render
    // that first pairs the new level with the old `complete` — long enough for
    // the previous level's completion card to paint against the new board.
    const gameId = `shell-test-${++seq}`;
    const seen: Array<{ levelId: string; complete: boolean; actions: number }> = [];
    let shell!: ReturnType<typeof useDojoGameShell<TestLevel>>;
    function Board({ value }: { value: typeof shell }) {
      seen.push({ levelId: value.levelId, complete: value.complete, actions: value.actions });
      return null;
    }
    function Host() {
      shell = useDojoGameShell({
        gameId,
        levels: LEVELS,
        levelIds: LEVEL_IDS,
        getLevel,
        nextLevelId,
      });
      return <Board value={shell} />;
    }
    render(<Host />);
    act(() => shell.setActions(2));
    act(() => shell.finishLevel(2, 'done'));
    expect(shell.complete).toBe(true);

    act(() => shell.selectLevel('l2'));
    expect(shell.levelId).toBe('l2');
    expect(seen.filter((frame) => frame.levelId === 'l2')).not.toEqual([]);
    expect(
      seen.filter((frame) => frame.levelId === 'l2' && (frame.complete || frame.actions)),
    ).toEqual([]);
  });
});
