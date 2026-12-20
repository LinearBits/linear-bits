// @vitest-environment happy-dom

import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useDojoGameKeys } from './useDojoGameKeys';

function setup({ complete = false, moves = [] as string[] } = {}) {
  const shell = { complete, handleCompleteKey: vi.fn(() => true), stepLevel: vi.fn() };
  const reset = vi.fn();
  const onMove = vi.fn((key: string) => moves.includes(key));
  const hook = renderHook(({ move }) => useDojoGameKeys(shell, reset, move), {
    initialProps: { move: onMove },
  });
  return { shell, reset, onMove, hook };
}

describe('useDojoGameKeys', () => {
  it('restarts and steps levels on the keys the game leaves free', () => {
    const { shell, reset, hook } = setup();
    expect(hook.result.current('r')).toBe(true);
    expect(hook.result.current('Escape')).toBe(true);
    expect(reset).toHaveBeenCalledTimes(2);
    hook.result.current('[');
    hook.result.current(']');
    expect(shell.stepLevel.mock.calls).toEqual([[-1], [1]]);
    expect(hook.result.current('q')).toBe(false);
  });

  it('lets a game claim r as a move without restarting', () => {
    const { reset, hook } = setup({ moves: ['r'] });
    expect(hook.result.current('r')).toBe(true);
    expect(reset).not.toHaveBeenCalled();
  });

  it('sends every key to the completion handler after a win', () => {
    const { shell, reset, onMove, hook } = setup({ complete: true, moves: ['Enter'] });
    hook.result.current('Enter');
    expect(shell.handleCompleteKey).toHaveBeenCalledWith('Enter', reset);
    expect(onMove).not.toHaveBeenCalled();
  });

  it('keeps one identity while calling the latest move handler', () => {
    const { hook } = setup();
    const handler = hook.result.current;
    const next = vi.fn(() => true);
    hook.rerender({ move: next });
    expect(hook.result.current).toBe(handler);
    handler('x');
    expect(next).toHaveBeenCalledWith('x');
  });
});
