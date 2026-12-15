/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDebouncedValue } from './useDebouncedValue';

describe('useDebouncedValue', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps the previous value until delayMs elapses', () => {
    const { result, rerender } = renderHook(({ value }) => useDebouncedValue(value, 150), {
      initialProps: { value: '' },
    });

    expect(result.current).toBe('');
    rerender({ value: 'two' });
    expect(result.current).toBe('');

    act(() => {
      vi.advanceTimersByTime(149);
    });
    expect(result.current).toBe('');

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe('two');
  });

  it('restarts the timer when the value changes again', () => {
    const { result, rerender } = renderHook(({ value }) => useDebouncedValue(value, 150), {
      initialProps: { value: 't' },
    });

    rerender({ value: 'tw' });
    act(() => {
      vi.advanceTimersByTime(100);
    });
    rerender({ value: 'two' });
    act(() => {
      vi.advanceTimersByTime(149);
    });
    expect(result.current).toBe('t');
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe('two');
  });

  it('updates immediately when delayMs is 0', () => {
    const { result, rerender } = renderHook(({ value }) => useDebouncedValue(value, 0), {
      initialProps: { value: 'a' },
    });
    rerender({ value: 'b' });
    expect(result.current).toBe('b');
  });
});
