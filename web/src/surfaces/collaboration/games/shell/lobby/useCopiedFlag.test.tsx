/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useCopiedFlag } from './useCopiedFlag';

describe('useCopiedFlag', () => {
  afterEach(() => vi.useRealTimers());

  it('raises the flag and clears it after the delay, restarting on a repeat copy', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useCopiedFlag(1000));
    expect(result.current[0]).toBe(false);

    act(() => result.current[1]());
    expect(result.current[0]).toBe(true);

    act(() => vi.advanceTimersByTime(600));
    act(() => result.current[1]());
    act(() => vi.advanceTimersByTime(600));
    expect(result.current[0]).toBe(true);

    act(() => vi.advanceTimersByTime(500));
    expect(result.current[0]).toBe(false);
  });

  it('drops the pending reset when unmounted', () => {
    vi.useFakeTimers();
    const { result, unmount } = renderHook(() => useCopiedFlag(1000));
    act(() => result.current[1]());
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
