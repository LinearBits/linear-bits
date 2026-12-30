/** @vitest-environment happy-dom */
import { describe, it, expect, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  hasExplicitAppSidebarBehavior,
  resetAppSidebarPrefsForTests,
  setAppSidebarBehavior,
  useAppSidebarPrefs,
} from './appSidebarPrefs';

describe('appSidebarPrefs', () => {
  beforeEach(() => {
    localStorage.clear();
    resetAppSidebarPrefsForTests();
  });

  it('defaults to the collapsed rail that expands on hover with tracks collapsed', () => {
    const { result } = renderHook(() => useAppSidebarPrefs());
    expect(result.current[0]).toEqual({
      behavior: 'expandable',
      tracksExpanded: false,
      openCourses: [],
      closedGroups: [],
      pinnedPages: [],
      recentPages: [],
    });
  });

  it('persists patches and preserves untouched fields', () => {
    const { result } = renderHook(() => useAppSidebarPrefs());
    act(() => result.current[1]({ behavior: 'closed', openCourses: ['arrays'] }));
    expect(result.current[0].behavior).toBe('closed');
    expect(result.current[0].openCourses).toEqual(['arrays']);
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.APP_SIDEBAR) ?? '{}') as Record<
      string,
      unknown
    >;
    expect(stored.behavior).toBe('closed');
    expect(stored.openCourses).toEqual(['arrays']);
  });

  it.each(['open', 'closed', 'expandable'] as const)('accepts the %s behavior', (behavior) => {
    const { result } = renderHook(() => useAppSidebarPrefs());
    act(() => result.current[1]({ behavior }));
    expect(result.current[0].behavior).toBe(behavior);
  });

  it('clamps junk storage on load', () => {
    localStorage.setItem(
      STORAGE_KEYS.APP_SIDEBAR,
      JSON.stringify({
        behavior: 'sideways',
        library: 0,
        openCourses: [1, 'go', null],
        closedGroups: 'practice',
        pinnedPages: ['dojo', 'dojo', null],
        recentPages: ['memory', 3],
      }),
    );
    resetAppSidebarPrefsForTests();
    const { result } = renderHook(() => useAppSidebarPrefs());
    expect(result.current[0]).toEqual({
      behavior: 'expandable',
      tracksExpanded: false,
      openCourses: ['go'],
      closedGroups: [],
      pinnedPages: ['dojo'],
      recentPages: ['memory'],
    });
  });

  it('ignores the retired boolean collapse preference', () => {
    localStorage.setItem(STORAGE_KEYS.APP_SIDEBAR, JSON.stringify({ collapsed: true }));
    resetAppSidebarPrefsForTests();
    const { result } = renderHook(() => useAppSidebarPrefs());
    expect(result.current[0].behavior).toBe('expandable');
  });

  it('treats an unknown group as expanded so new sections are never hidden', () => {
    localStorage.setItem(
      STORAGE_KEYS.APP_SIDEBAR,
      JSON.stringify({ closedGroups: ['practice', 42] }),
    );
    resetAppSidebarPrefsForTests();
    const { result } = renderHook(() => useAppSidebarPrefs());
    expect(result.current[0].closedGroups).toEqual(['practice']);
  });

  it('tracks whether a sidebar behavior was explicitly saved vs defaulted', () => {
    expect(hasExplicitAppSidebarBehavior()).toBe(false);
    setAppSidebarBehavior('open');
    expect(hasExplicitAppSidebarBehavior()).toBe(true);
    localStorage.clear();
    resetAppSidebarPrefsForTests();
    expect(hasExplicitAppSidebarBehavior()).toBe(false);
  });
});
