/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sourceAvailability = vi.hoisted(() => ({
  get: vi.fn(),
  resolve: vi.fn(),
}));

vi.mock('@/lib/run/problemSourceAvailability', () => ({
  getProblemSourceAvailability: sourceAvailability.get,
  resolveProblemSourceAvailability: sourceAvailability.resolve,
}));

import { useProblemSourceStatus } from './useProblemSourceStatus';

async function flushResolution() {
  await act(async () => {
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(1);
  });
}

describe('useProblemSourceStatus', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    sourceAvailability.get.mockReset();
    sourceAvailability.resolve.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('publishes unavailable only after the shared cache confirms the miss', async () => {
    let status = 'unknown';
    sourceAvailability.get.mockImplementation(() => status);
    sourceAvailability.resolve.mockImplementation(async () => {
      status = 'unavailable';
      return false;
    });

    const { result } = renderHook(() => useProblemSourceStatus('missing-source'));
    await flushResolution();

    expect(result.current).toBe('unavailable');
    expect(sourceAvailability.resolve).toHaveBeenCalledOnce();
  });

  it('keeps an infrastructure miss unknown and retries until it is confirmed', async () => {
    let status = 'unknown';
    sourceAvailability.get.mockImplementation(() => status);
    sourceAvailability.resolve.mockImplementation(async () => {
      if (sourceAvailability.resolve.mock.calls.length === 2) status = 'available';
      return status === 'available';
    });

    const { result } = renderHook(() => useProblemSourceStatus('two-sum-sorted'));
    await flushResolution();

    expect(result.current).toBe('unknown');
    expect(sourceAvailability.resolve).toHaveBeenCalledOnce();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(result.current).toBe('available');
    expect(sourceAvailability.resolve).toHaveBeenCalledTimes(2);
  });

  it('stops retrying and reports failed when the probe never confirms, then retries on demand', async () => {
    sourceAvailability.get.mockReturnValue('unknown');
    sourceAvailability.resolve.mockResolvedValue(false);

    const { result, rerender } = renderHook(
      ({ retryKey }) => useProblemSourceStatus('stale-chunk', retryKey),
      { initialProps: { retryKey: 0 } },
    );
    await flushResolution();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000 + 2_000 + 4_000 + 8_000);
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(result.current).toBe('failed');
    expect(sourceAvailability.resolve).toHaveBeenCalledTimes(5);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(sourceAvailability.resolve).toHaveBeenCalledTimes(5);

    rerender({ retryKey: 1 });
    expect(result.current).toBe('unknown');
    await flushResolution();
    expect(sourceAvailability.resolve).toHaveBeenCalledTimes(6);
  });
});
