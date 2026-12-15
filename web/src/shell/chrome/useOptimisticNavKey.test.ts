/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useOptimisticNavKey } from './useOptimisticNavKey';

describe('useOptimisticNavKey', () => {
  it('paints the pending key before navigate settles', () => {
    const navigate = vi.fn();
    const { result, rerender } = renderHook(
      ({ settled }: { settled: string }) => useOptimisticNavKey(settled),
      { initialProps: { settled: 'a' } },
    );

    expect(result.current.activeKey).toBe('a');

    act(() => {
      result.current.select('b', navigate);
    });

    expect(result.current.activeKey).toBe('b');
    expect(navigate).toHaveBeenCalledOnce();

    rerender({ settled: 'b' });
    expect(result.current.activeKey).toBe('b');
    expect(result.current.pendingKey).toBeNull();
  });

  it('ignores a second select for the same pending key', () => {
    const navigate = vi.fn();
    const { result } = renderHook(
      ({ settled }: { settled: string }) => useOptimisticNavKey(settled),
      { initialProps: { settled: 'a' } },
    );

    act(() => {
      result.current.select('b', navigate);
      result.current.select('b', navigate);
    });

    expect(navigate).toHaveBeenCalledOnce();
  });

  it('runs navigate on the click turn so a hydrate burst cannot starve it', () => {
    const navigate = vi.fn();
    const { result } = renderHook(() => useOptimisticNavKey('a'));

    act(() => {
      result.current.selectForce('b', navigate);
    });

    expect(navigate).toHaveBeenCalledOnce();
    expect(result.current.activeKey).toBe('b');
  });

  // A navigator refuses by returning false (the recording-leave prompt was
  // cancelled): the settled key never moves, so the pending one must go.
  it('drops the pending key when navigate refuses, so the same click works again', () => {
    const refuse = vi.fn(() => false);
    const { result } = renderHook(() => useOptimisticNavKey('a'));

    act(() => {
      result.current.select('b', refuse);
    });
    expect(result.current.activeKey).toBe('a');
    expect(result.current.pendingKey).toBeNull();

    act(() => {
      result.current.select('b', refuse);
    });
    expect(refuse).toHaveBeenCalledTimes(2);

    act(() => {
      result.current.selectForce('c', refuse);
    });
    expect(result.current.activeKey).toBe('a');
  });
});
