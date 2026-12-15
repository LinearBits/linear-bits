/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useStepPlayer } from './useStepPlayer';

describe('useStepPlayer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts at step 0', () => {
    const { result } = renderHook(() => useStepPlayer(4, { intervalMs: 100 }));
    expect(result.current).toBe(0);
  });

  it('advances one step per interval, modulo stepCount', () => {
    const { result } = renderHook(() => useStepPlayer(3, { intervalMs: 100 }));

    act(() => vi.advanceTimersByTime(100));
    expect(result.current).toBe(1);

    act(() => vi.advanceTimersByTime(100));
    expect(result.current).toBe(2);

    // Wraps back to 0 after the last step.
    act(() => vi.advanceTimersByTime(100));
    expect(result.current).toBe(0);

    act(() => vi.advanceTimersByTime(400));
    expect(result.current).toBe(1);
  });

  it('respects the configured interval', () => {
    const { result } = renderHook(() => useStepPlayer(10, { intervalMs: 500 }));
    act(() => vi.advanceTimersByTime(499));
    expect(result.current).toBe(0);
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe(1);
  });

  it('freezes at stepCount 1', () => {
    const { result } = renderHook(() => useStepPlayer(1, { intervalMs: 100 }));
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current).toBe(0);
  });

  it('freezes at stepCount 0', () => {
    const { result } = renderHook(() => useStepPlayer(0, { intervalMs: 100 }));
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current).toBe(0);
  });

  it('pauses while playing is false and resumes when it flips back', () => {
    const { result, rerender } = renderHook(
      ({ playing }: { playing: boolean }) => useStepPlayer(5, { intervalMs: 100, playing }),
      { initialProps: { playing: false } },
    );

    act(() => vi.advanceTimersByTime(1000));
    expect(result.current).toBe(0);

    rerender({ playing: true });
    act(() => vi.advanceTimersByTime(200));
    expect(result.current).toBe(2);

    rerender({ playing: false });
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current).toBe(2);
  });

  it('stops its timer while hidden and resumes with one timer when visible', () => {
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    try {
      const { result, unmount } = renderHook(() => useStepPlayer(5, { intervalMs: 100 }));
      expect(vi.getTimerCount()).toBe(1);

      hidden.mockReturnValue(true);
      act(() => document.dispatchEvent(new Event('visibilitychange')));
      expect(vi.getTimerCount()).toBe(0);
      act(() => vi.advanceTimersByTime(500));
      expect(result.current).toBe(0);

      hidden.mockReturnValue(false);
      act(() => document.dispatchEvent(new Event('visibilitychange')));
      act(() => document.dispatchEvent(new Event('visibilitychange')));
      expect(vi.getTimerCount()).toBe(1);
      act(() => vi.advanceTimersByTime(100));
      expect(result.current).toBe(1);

      unmount();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      hidden.mockRestore();
    }
  });

  it('does not start a timer for an invalid interval', () => {
    const { result } = renderHook(() => useStepPlayer(5, { intervalMs: 0 }));
    expect(vi.getTimerCount()).toBe(0);
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current).toBe(0);
  });

  it('clamps the current step when stepCount shrinks', () => {
    const { result, rerender } = renderHook(
      ({ stepCount }: { stepCount: number }) => useStepPlayer(stepCount, { intervalMs: 100 }),
      { initialProps: { stepCount: 4 } },
    );

    act(() => vi.advanceTimersByTime(300));
    expect(result.current).toBe(3);

    rerender({ stepCount: 2 });
    expect(result.current).toBe(1); // 3 % 2
  });

  it('freezes under prefers-reduced-motion', () => {
    const spy = vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    } as unknown as MediaQueryList);
    try {
      const { result } = renderHook(() => useStepPlayer(5, { intervalMs: 100 }));
      act(() => vi.advanceTimersByTime(1000));
      expect(result.current).toBe(0);
    } finally {
      spy.mockRestore();
    }
  });
});
