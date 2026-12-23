/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSpinReveal } from './useSpinReveal';

const playCue = vi.hoisted(() => vi.fn());
vi.mock('../../lib/utils/audio', () => ({ usePlayCue: () => playCue }));

describe('useSpinReveal', () => {
  afterEach(() => {
    vi.useRealTimers();
    playCue.mockReset();
  });

  it('rolls until the shared reveal time, then cues GO once', () => {
    vi.useFakeTimers();
    const revealAt = Date.now() + 1000;
    const { result } = renderHook(() => useSpinReveal(revealAt));
    expect(result.current).toBe(true);

    act(() => {
      vi.advanceTimersByTime(1100);
    });
    expect(result.current).toBe(false);
    expect(playCue).toHaveBeenCalledTimes(1);
    expect(playCue).toHaveBeenCalledWith('go');
  });

  it('never rolls without a reveal time or after it has passed', () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ at }) => useSpinReveal(at), {
      initialProps: { at: null as number | null },
    });
    expect(result.current).toBe(false);

    rerender({ at: Date.now() - 5 });
    expect(result.current).toBe(false);
    expect(playCue).not.toHaveBeenCalled();
  });

  it('rolls from the render that brings a new reveal time', () => {
    vi.useFakeTimers();
    const seen: boolean[] = [];
    const { rerender } = renderHook(
      ({ at }) => {
        const rolling = useSpinReveal(at);
        seen.push(rolling);
        return rolling;
      },
      { initialProps: { at: null as number | null } },
    );
    seen.length = 0;

    rerender({ at: Date.now() + 1000 });

    expect(seen.every(Boolean)).toBe(true);
    expect(seen.length).toBeGreaterThan(0);
  });

  it('cancels the pending reveal when unmounted', () => {
    vi.useFakeTimers();
    const revealAt = Date.now() + 1000;
    const { unmount } = renderHook(() => useSpinReveal(revealAt));
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
