/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DOJO_GAMES, getDojoGameDefinition } from '@/content/dojo/dojoRegistry';
import { getDojoProgressStore } from '@/store/dojo/dojoProgress';

const storeSpy = vi.hoisted(() => ({ ids: [] as string[] }));

vi.mock('@/store/dojo/dojoProgress', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/store/dojo/dojoProgress')>();
  return {
    ...actual,
    getDojoProgressStore: (gameId: string) => {
      storeSpy.ids.push(gameId);
      return actual.getDojoProgressStore(gameId);
    },
  };
});

describe('useDojoHubStats', () => {
  it('creates the per-game progress stores on first use, not at import', async () => {
    const hubStoreIds = () => storeSpy.ids.filter((id) => id !== 'vim');
    const { useDojoHubStats } = await import('./useDojoHubStats');
    expect(hubStoreIds()).toEqual([]);

    const { result } = renderHook(() => useDojoHubStats());
    const nonVim = DOJO_GAMES.filter((game) => game.id !== 'vim').map((game) => game.id);
    expect(new Set(hubStoreIds())).toEqual(new Set(nonVim));
    expect(Object.keys(result.current.byGame)).toEqual(DOJO_GAMES.map((game) => game.id));

    const created = hubStoreIds().length;
    renderHook(() => useDojoHubStats());
    expect(hubStoreIds()).toHaveLength(created);
  });

  it('reuses the snapshot across renders until a game store writes', async () => {
    const { useDojoHubStats } = await import('./useDojoHubStats');
    const game = DOJO_GAMES.find((entry) => entry.id !== 'vim' && entry.levelCount > 0)!;
    const levelId = getDojoGameDefinition(game.id)!.levelIds[0]!;
    const { result, rerender } = renderHook(() => useDojoHubStats());
    const store = getDojoProgressStore(game.id);
    const read = vi.spyOn(store, 'read');

    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
    expect(read).not.toHaveBeenCalled();

    act(() => {
      store.markLevelComplete(levelId, 1, 3);
    });
    expect(result.current).not.toBe(first);
    expect(result.current.byGame[game.id]?.completed).toBe(1);
    read.mockRestore();
  });

  it('counts the stored stars of a Vim level restored without a move count', async () => {
    const { useDojoHubStats } = await import('./useDojoHubStats');
    const { VIM_LEVELS } = await import('@/surfaces/learning/dojo/games/vim/engine/levels');
    const [first, second] = VIM_LEVELS;
    const vim = getDojoProgressStore('vim');
    act(() => {
      // An account pull marks levels complete with one star and no best.
      vim.write({
        levels: {
          [first!.id]: { completed: true, bestMoves: null, stars: 1 },
          [second!.id]: { completed: true, bestMoves: second!.parMoves!, stars: 1 },
        },
      });
    });
    const { result } = renderHook(() => useDojoHubStats());
    expect(result.current.byGame.vim?.completed).toBe(2);
    // 1 stored star + 3 from an at-par best (the better of stored and earned).
    expect(result.current.byGame.vim?.stars).toBe(4);
    act(() => vim.write({ levels: {} }));
  });
});
