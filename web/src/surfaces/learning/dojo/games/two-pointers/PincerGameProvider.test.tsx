// @vitest-environment happy-dom

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/store/dojo/dojoAudio', () => ({
  playDojoError: vi.fn(),
  playDojoFanfare: vi.fn(),
  playDojoSuccess: vi.fn(),
  playDojoSwap: vi.fn(),
}));

import { PincerGameProvider, usePincerGame } from './PincerGameProvider';

function press(result: { current: { handleKey: (key: string) => boolean } }, keys: string[]) {
  for (const key of keys) {
    act(() => {
      result.current.handleKey(key);
    });
  }
}

beforeEach(() => {
  history.replaceState(null, '', '/learn/dojo/two-pointers');
  localStorage.clear();
});

describe('PincerGameProvider', () => {
  it('keeps the cost of refused moves through later moves, undo and redo', () => {
    const { result } = renderHook(() => usePincerGame(), { wrapper: PincerGameProvider });
    expect(result.current.levelId).toBe('tp-01');

    // 1 + 20 = 21 > 15: both claims are refused and each costs an action.
    press(result, ['Enter', 'Enter']);
    expect(result.current.actions).toBe(2);

    press(result, ['h']);
    expect(result.current.actions).toBe(3);

    press(result, ['u']);
    expect(result.current.historyIndex).toBe(0);
    expect(result.current.actions).toBe(2);

    press(result, ['ArrowRight']);
    expect(result.current.historyIndex).toBe(1);
    expect(result.current.actions).toBe(3);

    press(result, ['l', 'h', 'l', 'Enter']);
    expect(result.current.complete).toBe(true);
    expect(result.current.actions).toBe(7);
  });

  it('never pairs the next level with the solved level’s pair or history', () => {
    const renders: { levelId: string; foundPair: boolean; history: number; index: number }[] = [];
    const { result } = renderHook(
      () => {
        const game = usePincerGame();
        renders.push({
          levelId: game.levelId,
          foundPair: game.foundPair,
          history: game.history.length,
          index: game.historyIndex,
        });
        return game;
      },
      { wrapper: PincerGameProvider },
    );

    act(() => result.current.selectLevel('tp-01'));
    press(result, ['h', 'l', 'h', 'l', 'Enter']);
    expect(result.current.complete).toBe(true);
    expect(result.current.foundPair).toBe(true);

    renders.length = 0;
    press(result, ['Enter']);
    expect(result.current.levelId).toBe('tp-02');
    const next = renders.filter((render) => render.levelId === 'tp-02');
    expect(next.length).toBeGreaterThan(0);
    for (const render of next) {
      expect(render).toEqual({ levelId: 'tp-02', foundPair: false, history: 1, index: 0 });
    }
  });
});
