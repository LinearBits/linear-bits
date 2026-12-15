// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useTimedKey } from './useTimedKey';

afterEach(() => vi.useRealTimers());

describe('useTimedKey', () => {
  it('keeps a repeat mark for its full window and stops on unmount', () => {
    vi.useFakeTimers();
    const { result, unmount } = renderHook(() => useTimedKey<string>(1500));
    act(() => result.current.mark('a'));
    act(() => vi.advanceTimersByTime(1000));
    act(() => result.current.mark('a'));
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.key).toBe('a');
    act(() => vi.advanceTimersByTime(600));
    expect(result.current.key).toBeNull();

    act(() => result.current.mark('b'));
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
