/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useChromeState } from './useChromeState';

const requestFitCanvas = () => {};

describe('useChromeState', () => {
  it('returns a referentially stable value across unrelated re-renders', () => {
    const { result, rerender } = renderHook(() =>
      useChromeState({ requestFitCanvas, isMobile: false, initialDir: 'LR' }),
    );
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);

    act(() => result.current.setMenuOpen(true));
    expect(result.current).not.toBe(first);
    expect(result.current.menuOpen).toBe(true);
  });
});
