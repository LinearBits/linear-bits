// @vitest-environment happy-dom

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { useOverviewView } from './useOverviewView';

const access = vi.hoisted(() => ({ canMark: false, canSave: true }));

vi.mock('@/surfaces/learning/learn/marks/useProblemMarksAccount', () => ({
  usePersonalizationAccess: () => ({ canMark: access.canMark, canSave: access.canSave }),
}));

describe('useOverviewView', () => {
  beforeEach(() => {
    localStorage.clear();
    access.canMark = false;
    access.canSave = true;
  });

  it('keeps a Free view choice in this browser', () => {
    const key = STORAGE_KEYS.OVERVIEW_VIEW('two-sum');
    localStorage.setItem(key, 'recall');
    const view = renderHook(() => useOverviewView('two-sum'));
    expect(view.result.current[0]).toBe('recall');

    act(() => view.result.current[1]('animate'));
    expect(view.result.current[0]).toBe('animate');
    expect(localStorage.getItem(key)).toBe('animate');
  });

  it('keeps the choice temporary while identity is unsettled and restores the saved default after', () => {
    const key = STORAGE_KEYS.OVERVIEW_VIEW('two-sum');
    localStorage.setItem(key, 'recall');
    access.canSave = false;
    const view = renderHook(() => useOverviewView('two-sum'));
    expect(view.result.current[0]).toBe('animate');

    act(() => view.result.current[1]('recall'));
    expect(view.result.current[0]).toBe('recall');
    act(() => view.result.current[1]('animate'));
    expect(view.result.current[0]).toBe('animate');
    expect(localStorage.getItem(key)).toBe('recall');

    access.canSave = true;
    view.rerender();
    expect(view.result.current[0]).toBe('recall');
    act(() => view.result.current[1]('animate'));
    expect(localStorage.getItem(key)).toBe('animate');
  });
});
