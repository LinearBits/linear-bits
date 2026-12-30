// @vitest-environment happy-dom

import { createElement, type ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import {
  isHeaderNavHidden,
  isHeaderThemeHidden,
  isUnifiedRailVisible,
  setHeaderNavHidden,
  setHeaderThemeHidden,
  setUnifiedRailCollapsed,
  setUnifiedRailVisible,
  useHeaderNavHidden,
  useHeaderThemeHidden,
  useUnifiedRailVisible,
} from './unifiedRail';

let runtime = createTestRuntime();
const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(RuntimeProvider, { runtime, children });

beforeEach(() => {
  runtime = createTestRuntime();
});

afterEach(() => {
  setUnifiedRailVisible(false, runtime);
  setUnifiedRailCollapsed(false, runtime);
  setHeaderNavHidden(false, runtime);
  setHeaderThemeHidden(false, runtime);
  runtime.dispose();
});

describe('unifiedRail', () => {
  it('starts hidden', () => {
    expect(isUnifiedRailVisible(runtime)).toBe(false);
    expect(isHeaderNavHidden(runtime)).toBe(false);
    expect(isHeaderThemeHidden(runtime)).toBe(false);
  });

  it('re-renders subscribers when the host shows or hides the rail', () => {
    const { result } = renderHook(() => useUnifiedRailVisible(), { wrapper });
    expect(result.current).toBe(false);
    act(() => setUnifiedRailVisible(true, runtime));
    expect(result.current).toBe(true);
    act(() => setUnifiedRailVisible(false, runtime));
    expect(result.current).toBe(false);
  });

  it('reports a collapsed rail as not carrying page links', () => {
    const { result } = renderHook(() => useUnifiedRailVisible(), { wrapper });
    act(() => setUnifiedRailVisible(true, runtime));
    expect(result.current).toBe(true);
    act(() => setUnifiedRailCollapsed(true, runtime));
    expect(result.current).toBe(false);
    act(() => setUnifiedRailCollapsed(false, runtime));
    expect(result.current).toBe(true);
  });

  it('tracks the header pills and theme visibility separately from the rail', () => {
    const { result } = renderHook(
      () => [useUnifiedRailVisible(), useHeaderNavHidden(), useHeaderThemeHidden()],
      {
        wrapper,
      },
    );
    act(() => setHeaderNavHidden(true, runtime));
    expect(result.current).toEqual([false, true, false]);
    act(() => setHeaderThemeHidden(true, runtime));
    expect(result.current).toEqual([false, true, true]);
  });

  it('does not notify when the value is unchanged', () => {
    let renders = 0;
    renderHook(
      () => {
        renders += 1;
        return useUnifiedRailVisible();
      },
      { wrapper },
    );
    const before = renders;
    act(() => setUnifiedRailVisible(false, runtime));
    act(() => setHeaderNavHidden(false, runtime));
    act(() => setHeaderThemeHidden(false, runtime));
    expect(renders).toBe(before);
  });
});
