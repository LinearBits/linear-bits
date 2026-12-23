/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const load = vi.hoisted(() => vi.fn());
vi.mock('./depthRoomScene', () => ({ loadDepthRooms: load }));

import { useDepthRooms } from './useDepthRooms';

const ROOMS = { primary: { id: 'deep', name: 'Deep' }, second: null };

describe('useDepthRooms', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    load.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it('asks for nothing without access, and closes rooms when access ends', async () => {
    load.mockResolvedValue(ROOMS);
    const { result, rerender } = renderHook(
      ({ enabled }) => useDepthRooms('two-sum', undefined, 'Two Sum', enabled),
      { initialProps: { enabled: false } },
    );
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(load).not.toHaveBeenCalled();

    rerender({ enabled: true });
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(result.current.primary?.name).toBe('Two Sum');

    rerender({ enabled: false });
    expect(result.current).toEqual({ loaded: false, primary: null, second: null });
  });

  it('retries an outage twice, then stops', async () => {
    load.mockRejectedValue(new Error('503'));
    const { result } = renderHook(() => useDepthRooms('two-sum', undefined, 'Two Sum', true));
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(load).toHaveBeenCalledTimes(1);
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    expect(load).toHaveBeenCalledTimes(2);

    load.mockResolvedValue(ROOMS);
    await act(() => vi.advanceTimersByTimeAsync(8_000));
    await act(async () => {
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(result.current.primary?.name).toBe('Two Sum');
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('does not retry an answer that holds no rooms', async () => {
    load.mockResolvedValue(null);
    const { result } = renderHook(() => useDepthRooms('two-sum', undefined, 'Two Sum', true));
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(load).toHaveBeenCalledTimes(1);
    expect(result.current).toEqual({ loaded: true, primary: null, second: null });
  });

  it('shows the room it found while the other lookup keeps failing', async () => {
    load.mockImplementation((id: string) =>
      id === 'two-sum' ? Promise.resolve(ROOMS) : Promise.reject(new Error('503')),
    );
    const { result } = renderHook(() => useDepthRooms('two-sum', 'hash-map', 'Two Sum', true));
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(result.current.primary?.name).toBe('Two Sum');
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(result.current.primary?.name).toBe('Two Sum');
    expect(load).toHaveBeenCalledTimes(6);
  });
});
