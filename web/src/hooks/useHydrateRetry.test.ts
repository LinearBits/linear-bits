// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useHydrateRetry } from './useHydrateRetry';

describe('useHydrateRetry', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('increments hydrateRetryTick on retry timer trigger', () => {
    const { result } = renderHook(() => useHydrateRetry());

    expect(result.current.hydrateRetryTick).toBe(0);
    expect(result.current.hydrateRetryAttempt).toBe(0);

    act(() => {
      result.current.scheduleHydrateRetry();
    });

    expect(result.current.hydrateRetryAttempt).toBe(1);

    act(() => {
      vi.advanceTimersByTime(5000);
    });

    expect(result.current.hydrateRetryTick).toBe(1);
  });

  it('clears active retry timers when clearHydrateRetry is called', () => {
    const { result } = renderHook(() => useHydrateRetry());

    act(() => {
      result.current.scheduleHydrateRetry();
    });

    act(() => {
      result.current.clearHydrateRetry();
      vi.advanceTimersByTime(10000);
    });

    expect(result.current.hydrateRetryTick).toBe(0);
  });

  it('re-arms retry counter on online event after reaching max attempts', () => {
    const { result } = renderHook(() => useHydrateRetry());

    // Run 6 attempts to exhaust max attempts
    for (let i = 0; i < 6; i++) {
      act(() => {
        result.current.scheduleHydrateRetry();
      });
      act(() => {
        vi.advanceTimersByTime(60000);
      });
    }

    expect(result.current.hydrateRetryAttempt).toBe(6);

    // 7th attempt triggers armHydrateRearm
    act(() => {
      result.current.scheduleHydrateRetry();
    });

    // Fire online event
    act(() => {
      window.dispatchEvent(new Event('online'));
    });

    expect(result.current.hydrateRetryAttempt).toBe(0);
  });

  it('counts actual retries, warns once, and drops pending timers on reset', () => {
    const { result } = renderHook(() => useHydrateRetry());
    const notify = vi.fn();
    result.current.scheduleHydrateRetry({ notify });
    result.current.scheduleHydrateRetry({ notify });
    expect(notify).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    result.current.scheduleHydrateRetry({ notify });
    expect(notify).toHaveBeenCalledOnce();
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    result.current.scheduleHydrateRetry({ notify });
    expect(notify).toHaveBeenCalledOnce();
    result.current.resetHydrateRetryAttempts();
    act(() => {
      vi.advanceTimersByTime(20_000);
    });
    expect(result.current.hydrateRetryTick).toBe(2);
    result.current.scheduleHydrateRetry({ notify });
    expect(notify).toHaveBeenCalledOnce();
  });
});
