/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { resetBookAppearancePrefsForTests, useBookAppearancePrefs } from './bookAppearancePrefs';

describe('bookAppearancePrefs', () => {
  afterEach(() => {
    localStorage.clear();
    resetBookAppearancePrefsForTests();
  });

  it('defaults to gray one step below the largest type size', () => {
    const { result } = renderHook(() => useBookAppearancePrefs());
    expect(result.current[0]).toEqual({ theme: 'gray', typeSize: 3 });
  });

  it('persists theme and clamps type size', () => {
    const { result } = renderHook(() => useBookAppearancePrefs());
    act(() => {
      result.current[1]({ theme: 'night', typeSize: 9 });
    });
    expect(result.current[0]).toEqual({ theme: 'night', typeSize: 4 });

    const { result: again } = renderHook(() => useBookAppearancePrefs());
    expect(again.current[0]).toEqual({ theme: 'night', typeSize: 4 });
  });
});
