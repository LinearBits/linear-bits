/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useSwipe } from './useSwipe';

const target = {
  closest: () => null,
};
const currentTarget = {
  setPointerCapture: () => {},
  releasePointerCapture: () => {},
};

function pointer(clientX: number): React.PointerEvent {
  return {
    pointerId: 1,
    clientX,
    clientY: 0,
    target,
    currentTarget,
  } as unknown as React.PointerEvent;
}

function dragLeft(bind: ReturnType<typeof useSwipe>['bind']) {
  act(() => bind.onPointerDown(pointer(0)));
  act(() => bind.onPointerMove(pointer(-120)));
}

describe('useSwipe', () => {
  it('navigates on a pointerup past the threshold', () => {
    const onNext = vi.fn();
    const { result } = renderHook(() => useSwipe({ onNext, onPrev: vi.fn() }));

    dragLeft(result.current.bind);
    act(() => result.current.bind.onPointerUp(pointer(-120)));

    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('discards the gesture on pointercancel instead of navigating', () => {
    const onNext = vi.fn();
    const onPrev = vi.fn();
    const { result } = renderHook(() => useSwipe({ onNext, onPrev }));

    dragLeft(result.current.bind);
    act(() => result.current.bind.onPointerCancel(pointer(-120)));

    expect(onNext).not.toHaveBeenCalled();
    expect(onPrev).not.toHaveBeenCalled();
    expect(result.current.dragging).toBe(false);
    expect(result.current.dx).toBe(0);
  });

  it('starts over when the same pointer goes down after its up was lost', () => {
    const onNext = vi.fn();
    const { result } = renderHook(() => useSwipe({ onNext, onPrev: vi.fn() }));

    // A vertical mouse drag released off the deck never reports pointerup here.
    act(() => result.current.bind.onPointerDown(pointer(0)));
    act(() =>
      result.current.bind.onPointerMove({ ...pointer(0), clientY: 80 } as React.PointerEvent),
    );

    dragLeft(result.current.bind);
    act(() => result.current.bind.onPointerUp(pointer(-120)));

    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('reports swipe direction and clamps extreme drag offsets', () => {
    const { result } = renderHook(() => useSwipe({ onNext: vi.fn(), onPrev: vi.fn() }));

    act(() => result.current.bind.onPointerDown(pointer(0)));
    act(() => result.current.bind.onPointerMove(pointer(-500)));

    expect(result.current.dragging).toBe(true);
    expect(result.current.direction).toBe('next');
    // Clamped strictly below -240px to prevent card from flying off screen
    expect(result.current.dx).toBeGreaterThanOrEqual(-240);
  });
});
