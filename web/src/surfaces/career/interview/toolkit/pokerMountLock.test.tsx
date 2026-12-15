/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  POKER_RAIL_ID,
  POKER_TOOLS_VIEW_ID,
  resetPokerMounts,
  usePokerMount,
} from './pokerMountLock';

afterEach(() => act(() => resetPokerMounts()));

describe('usePokerMount', () => {
  it('lets the first board card run the table and points the next one at it', () => {
    const first = renderHook(() => usePokerMount('card:a', true));
    const second = renderHook(() => usePokerMount('card:b', true));
    expect(first.result.current).toBe('self');
    expect(second.result.current).toBe('card');

    first.unmount();
    expect(second.result.current).toBe('self');
  });

  it('gives the table to the Tools view while it shows poker, and back after', () => {
    const card = renderHook(() => usePokerMount('card:a', true));
    const view = renderHook(({ priority }) => usePokerMount(POKER_TOOLS_VIEW_ID, true, priority), {
      initialProps: { priority: 2 },
    });
    expect(view.result.current).toBe('self');
    expect(card.result.current).toBe('tools-view');

    // In the background the Tools view yields to a card.
    view.rerender({ priority: 0 });
    expect(card.result.current).toBe('self');
    expect(view.result.current).toBe('card');
  });

  it('names the board rail’s panel as the owner, not another card', () => {
    const card = renderHook(() => usePokerMount('card:a', true, 1.5));
    const panel = renderHook(() => usePokerMount(POKER_RAIL_ID, true, 2.5));
    expect(panel.result.current).toBe('self');
    expect(card.result.current).toBe('rail');
  });

  it('is null while not claiming', () => {
    expect(renderHook(() => usePokerMount('card:a', false)).result.current).toBeNull();
  });
});
