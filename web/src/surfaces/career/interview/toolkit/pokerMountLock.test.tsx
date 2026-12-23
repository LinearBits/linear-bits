/** @vitest-environment happy-dom */
import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import {
  POKER_RAIL_ID,
  POKER_TOOLS_VIEW_ID,
  resetPokerMounts,
  usePokerMount,
} from './pokerMountLock';

let runtime: AppRuntime;
const wrapper = ({ children }: { children: ReactNode }) => (
  <RuntimeProvider runtime={runtime}>{children}</RuntimeProvider>
);

beforeEach(() => {
  runtime = createTestRuntime();
});

afterEach(() => act(() => resetPokerMounts(runtime)));

describe('usePokerMount', () => {
  it('lets the first board card run the table and points the next one at it', () => {
    const first = renderHook(() => usePokerMount('card:a', true), { wrapper });
    const second = renderHook(() => usePokerMount('card:b', true), { wrapper });
    expect(first.result.current).toBe('self');
    expect(second.result.current).toBe('card');

    first.unmount();
    expect(second.result.current).toBe('self');
  });

  it('gives the table to the Tools view while it shows poker, and back after', () => {
    const card = renderHook(() => usePokerMount('card:a', true), { wrapper });
    const view = renderHook(({ priority }) => usePokerMount(POKER_TOOLS_VIEW_ID, true, priority), {
      initialProps: { priority: 2 },
      wrapper,
    });
    expect(view.result.current).toBe('self');
    expect(card.result.current).toBe('tools-view');

    // In the background the Tools view yields to a card.
    view.rerender({ priority: 0 });
    expect(card.result.current).toBe('self');
    expect(view.result.current).toBe('card');
  });

  it('names the board rail’s panel as the owner, not another card', () => {
    const card = renderHook(() => usePokerMount('card:a', true, 1.5), { wrapper });
    const panel = renderHook(() => usePokerMount(POKER_RAIL_ID, true, 2.5), { wrapper });
    expect(panel.result.current).toBe('self');
    expect(card.result.current).toBe('rail');
  });

  it('is null while not claiming', () => {
    expect(renderHook(() => usePokerMount('card:a', false), { wrapper }).result.current).toBeNull();
  });
});
