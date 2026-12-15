// @vitest-environment happy-dom

import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  isHeaderNavHidden,
  isUnifiedRailVisible,
  setHeaderNavHidden,
  setUnifiedRailCollapsed,
  setUnifiedRailVisible,
  useHeaderNavHidden,
  useUnifiedRailVisible,
} from './unifiedRail';

afterEach(() => {
  setUnifiedRailVisible(false);
  setUnifiedRailCollapsed(false);
  setHeaderNavHidden(false);
});

describe('unifiedRail', () => {
  it('starts hidden', () => {
    expect(isUnifiedRailVisible()).toBe(false);
    expect(isHeaderNavHidden()).toBe(false);
  });

  it('re-renders subscribers when the host shows or hides the rail', () => {
    const { result } = renderHook(() => useUnifiedRailVisible());
    expect(result.current).toBe(false);
    act(() => setUnifiedRailVisible(true));
    expect(result.current).toBe(true);
    act(() => setUnifiedRailVisible(false));
    expect(result.current).toBe(false);
  });

  it('reports a collapsed rail as not carrying page links', () => {
    const { result } = renderHook(() => useUnifiedRailVisible());
    act(() => setUnifiedRailVisible(true));
    expect(result.current).toBe(true);
    act(() => setUnifiedRailCollapsed(true));
    expect(result.current).toBe(false);
    act(() => setUnifiedRailCollapsed(false));
    expect(result.current).toBe(true);
  });

  it('tracks the header pills separately from the rail', () => {
    const { result } = renderHook(() => [useUnifiedRailVisible(), useHeaderNavHidden()]);
    act(() => setHeaderNavHidden(true));
    expect(result.current).toEqual([false, true]);
  });

  it('does not notify when the value is unchanged', () => {
    let renders = 0;
    renderHook(() => {
      renders += 1;
      return useUnifiedRailVisible();
    });
    const before = renders;
    act(() => setUnifiedRailVisible(false));
    act(() => setHeaderNavHidden(false));
    expect(renders).toBe(before);
  });
});
