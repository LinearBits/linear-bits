// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { definePlugin } from '@/core/types';
import {
  computePrimaryInputFrameCounts,
  inputFrameCount,
  recordedInputFrameCount,
  useInputFrameCounts,
} from './inputFrameCounts';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('useInputFrameCounts', () => {
  it('records the active sample after paint, then the rest when idle', async () => {
    const record = vi.fn((n: number) =>
      Array.from({ length: n }, (_, i) => ({
        move: { type: 'STEP', note: String(i), caption: `step ${i}` },
        state: { i },
      })),
    );
    const plugin = definePlugin({
      meta: {
        id: 'deferred-counts',
        title: 'Test',
        difficulty: 'Easy',
        tags: [],
        summary: 'deferred counts',
      },
      inputs: [
        { id: 'a', label: 'one step', value: 1 },
        { id: 'b', label: 'three steps', value: 3 },
      ],
      record,
      View: () => null,
    });

    expect(inputFrameCount(computePrimaryInputFrameCounts(plugin, 'b'), 'b')).toBe(3);
    expect(record).toHaveBeenCalledTimes(1);

    const { result } = renderHook(() => useInputFrameCounts(plugin, 'b'));
    // Nothing is recorded during render: the first paint must not wait on it.
    expect(recordedInputFrameCount(result.current, 'b')).toBeUndefined();
    expect(record).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(inputFrameCount(result.current, 'b')).toBe(3);
    });
    await waitFor(() => {
      expect(inputFrameCount(result.current, 'a')).toBe(1);
      expect(inputFrameCount(result.current, 'b')).toBe(3);
    });
    expect(record).toHaveBeenCalledTimes(2);
  });

  it('deadlines the remaining samples when the page never goes idle', async () => {
    const idle = vi.fn((work: IdleRequestCallback, options?: IdleRequestOptions) => {
      expect(options?.timeout).toBeGreaterThan(0);
      return window.setTimeout(
        () => work({ didTimeout: true, timeRemaining: () => 0 }),
        0,
      ) as unknown as number;
    });
    vi.stubGlobal('requestIdleCallback', idle);
    vi.stubGlobal('cancelIdleCallback', (id: number) => window.clearTimeout(id));

    const record = vi.fn((n: number) =>
      Array.from({ length: n }, (_, i) => ({
        move: { type: 'STEP', note: String(i), caption: `step ${i}` },
        state: { i },
      })),
    );
    const plugin = definePlugin({
      meta: {
        id: 'idle-deadline',
        title: 'Test',
        difficulty: 'Easy',
        tags: [],
        summary: 'idle deadline',
      },
      inputs: [
        { id: 'a', label: 'one step', value: 1 },
        { id: 'b', label: 'three steps', value: 3 },
      ],
      record,
      View: () => null,
    });

    const { result } = renderHook(() => useInputFrameCounts(plugin, 'b'));
    await waitFor(() => {
      expect(inputFrameCount(result.current, 'a')).toBe(1);
    });
    expect(idle).toHaveBeenCalled();
  });
});
