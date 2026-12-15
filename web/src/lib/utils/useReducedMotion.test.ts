/** @vitest-environment happy-dom */
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useReducedMotion } from './useReducedMotion';

type Listener = () => void;

/**
 * One query object handed back on every call, the way a browser does it — the
 * hook reads it once to subscribe and again for each snapshot.
 */
function stubMatchMedia(initial: boolean) {
  const listeners = new Set<Listener>();
  const query = {
    matches: initial,
    addEventListener: (_type: string, listener: Listener) => void listeners.add(listener),
    removeEventListener: (_type: string, listener: Listener) => void listeners.delete(listener),
  };
  vi.stubGlobal('matchMedia', () => query);
  return {
    set(next: boolean) {
      query.matches = next;
      for (const listener of [...listeners]) listener();
    },
    listeners,
  };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('useReducedMotion', () => {
  it('reports no preference when matchMedia is missing', () => {
    vi.stubGlobal('matchMedia', undefined);
    const view = renderHook(() => useReducedMotion());

    expect(view.result.current).toBe(false);
    expect(() => view.unmount()).not.toThrow();
  });

  it('reports the media query answer', () => {
    stubMatchMedia(true);
    expect(renderHook(() => useReducedMotion()).result.current).toBe(true);
  });

  it('follows the setting being flipped mid-session', () => {
    const media = stubMatchMedia(false);
    const view = renderHook(() => useReducedMotion());

    expect(view.result.current).toBe(false);
    act(() => media.set(true));
    expect(view.result.current).toBe(true);
  });
});
