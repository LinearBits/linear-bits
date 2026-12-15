/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTransientValue } from './useTransientValue';

describe('useTransientValue', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('shows a value for its duration, then reverts', () => {
    const { result } = renderHook(() => useTransientValue<'idle' | 'copied'>('idle'));
    act(() => result.current[1]('copied', 1000));
    expect(result.current[0]).toBe('copied');
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current[0]).toBe('idle');
  });

  it('does not let an earlier flash cut a later one short', () => {
    const { result } = renderHook(() => useTransientValue<'idle' | 'copied' | 'failed'>('idle'));
    act(() => result.current[1]('copied', 1000));
    act(() => vi.advanceTimersByTime(600));
    act(() => result.current[1]('failed', 1000));
    act(() => vi.advanceTimersByTime(600));
    expect(result.current[0]).toBe('failed');
    act(() => vi.advanceTimersByTime(400));
    expect(result.current[0]).toBe('idle');
  });

  it('clears its timer on unmount', () => {
    const { result, unmount } = renderHook(() => useTransientValue(false));
    act(() => result.current[1](true, 1000));
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
