/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useDebouncedWrite } from './useDebouncedWrite';

describe('useDebouncedWrite', () => {
  it('coalesces writes until flush', () => {
    vi.useFakeTimers();
    const write = vi.fn();
    const { result } = renderHook(() => useDebouncedWrite(write, 300));
    act(() => {
      result.current.schedule('a');
      result.current.schedule('b');
    });
    expect(write).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith('b');
    vi.useRealTimers();
  });

  it('flushes a pending write immediately', () => {
    vi.useFakeTimers();
    const write = vi.fn();
    const { result } = renderHook(() => useDebouncedWrite(write, 300));
    act(() => {
      result.current.schedule('draft');
      result.current.flush();
    });
    expect(write).toHaveBeenCalledWith('draft');
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(write).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('writes a pending value when the page is hidden', () => {
    vi.useFakeTimers();
    const write = vi.fn();
    const { result } = renderHook(() => useDebouncedWrite(write, 300));
    act(() => result.current.schedule('typed'));
    window.dispatchEvent(new Event('pagehide'));
    expect(write).toHaveBeenCalledWith('typed');
    vi.useRealTimers();
  });
});
