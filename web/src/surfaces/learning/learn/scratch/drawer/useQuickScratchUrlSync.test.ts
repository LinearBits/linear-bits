/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createScratch,
  getActiveScratchId,
  resetMultiScratchesForTests,
  setActiveScratchId,
} from '@/store/persistence/multiScratchStore';
import {
  closeQuickScratch,
  getQuickScratchState,
  openQuickScratch,
  resetQuickScratchForTests,
} from '@/store/learn/quickScratchStore';
import { useQuickScratchUrlSync } from './useQuickScratchUrlSync';
import { leaveQuickScratch } from './leaveQuickScratch';
import { scratchViewId } from '@/store/persistence/scratchViews';

function scratchParam(): string | null {
  return new URLSearchParams(window.location.search).get('scratch');
}

describe('useQuickScratchUrlSync', () => {
  let runtime: AppRuntime;
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(RuntimeProvider, { runtime, children });

  beforeEach(() => {
    runtime = createTestRuntime();
    localStorage.clear();
    resetMultiScratchesForTests();
    resetQuickScratchForTests(runtime);
    window.history.replaceState(null, '', '/learn/studio?item=two-sum');
  });

  afterEach(() => {
    resetQuickScratchForTests(runtime);
  });

  it('reopens the drawer on the pad a refreshed URL names, with its problem title', () => {
    const pad = createScratch({
      title: 'Two Sum notes',
      problemId: 'two-sum',
      problemTitle: 'Two Sum',
    });
    window.history.replaceState(null, '', `/learn/studio?item=two-sum&scratch=${pad.id}`);

    renderHook(() => useQuickScratchUrlSync(), { wrapper });

    expect(getQuickScratchState(runtime)).toMatchObject({ open: true, problemTitle: 'Two Sum' });
    expect(getActiveScratchId()).toBe(pad.id);
  });

  it('writes the pad on screen, follows pad switches, and clears on close', () => {
    const first = createScratch({ title: 'First' });
    const second = createScratch({ title: 'Second' });
    renderHook(() => useQuickScratchUrlSync(), { wrapper });

    act(() => openQuickScratch({ scratchId: first.id }, runtime));
    expect(scratchParam()).toBe(first.id);
    expect(new URLSearchParams(window.location.search).get('item')).toBe('two-sum');

    act(() => setActiveScratchId(second.id));
    expect(scratchParam()).toBe(second.id);

    act(() => closeQuickScratch(runtime));
    expect(window.location.search).toBe('?item=two-sum');
  });

  it('reopens on a library view the URL names', () => {
    window.history.replaceState(
      null,
      '',
      `/learn/studio?item=two-sum&scratch=${scratchViewId('bookmarks')}`,
    );
    renderHook(() => useQuickScratchUrlSync(), { wrapper });
    expect(getQuickScratchState(runtime).open).toBe(true);
    expect(getActiveScratchId()).toBe(scratchViewId('bookmarks'));
  });

  it('hands the drawer’s own history entry to the page it leaves for', () => {
    renderHook(() => useQuickScratchUrlSync(), { wrapper });
    act(() => openQuickScratch({}, runtime));
    expect(scratchParam()).not.toBeNull();

    let replace = false;
    act(() => {
      replace = leaveQuickScratch(runtime);
    });
    // Opened here, so its entry sits on a copy of this page: the next page
    // takes it rather than leaving a dead Back step.
    expect(replace).toBe(true);
    expect(getQuickScratchState(runtime).open).toBe(false);
    expect(window.location.search).toBe('?item=two-sum');

    // Nothing open, nothing to hand over.
    expect(leaveQuickScratch(runtime)).toBe(false);
  });

  it('closes the drawer when Back leaves its entry', () => {
    renderHook(() => useQuickScratchUrlSync(), { wrapper });
    act(() => openQuickScratch({}, runtime));
    expect(scratchParam()).not.toBeNull();

    act(() => {
      window.history.replaceState(window.history.state, '', '/learn/studio?item=two-sum');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(getQuickScratchState(runtime).open).toBe(false);
  });
});
