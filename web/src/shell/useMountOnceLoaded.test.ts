// @vitest-environment happy-dom

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useMountOnceLoaded } from './useMountOnceLoaded';

describe('useMountOnceLoaded', () => {
  it('mounts on the first open, only after the chunk arrived, and stays mounted', async () => {
    let arrive!: () => void;
    const load = vi.fn(() => new Promise<void>((resolve) => (arrive = resolve)));
    const { result, rerender } = renderHook(({ open }) => useMountOnceLoaded(open, load), {
      initialProps: { open: false },
    });
    expect(load).not.toHaveBeenCalled();
    rerender({ open: true });
    expect(result.current).toBe(false);
    await act(async () => arrive());
    expect(result.current).toBe(true);
    rerender({ open: false });
    expect(result.current).toBe(true);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('still mounts after a failed load, so the error boundary reports it', async () => {
    const load = () => Promise.reject(new Error('offline'));
    const { result } = renderHook(() => useMountOnceLoaded(true, load));
    await act(async () => {});
    expect(result.current).toBe(true);
  });
});
