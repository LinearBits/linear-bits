/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { toggleEdgeCase, getEdgeCases, useEdgeCases } from './edgeCases';

function mockStorage() {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  } as Storage;
}

describe('edgeCases', () => {
  beforeEach(() => {
    // The notes store behind the checklist coalesces its sync blob on a module
    // singleton timer: fake timers for every case, drained below, keep one
    // case's queued write from landing in the next case's storage.
    vi.useFakeTimers();
    vi.stubGlobal('localStorage', mockStorage());
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('toggles per item', () => {
    expect(getEdgeCases('two-sum')['Empty input (length 0)']).toBeUndefined();
    toggleEdgeCase('two-sum', 'Empty input (length 0)');
    expect(getEdgeCases('two-sum')['Empty input (length 0)']).toBe(true);
  });

  it('writes the per-item key once per toggle, straight to storage', () => {
    const key = STORAGE_KEYS.EDGE_CASES('two-sum');
    const setItem = vi.spyOn(localStorage, 'setItem');
    toggleEdgeCase('two-sum', 'Single element');
    // Not queued: another tab reads this key to build its next toggle.
    const written = [[key, JSON.stringify({ 'Single element': true })]];
    expect(setItem.mock.calls.filter(([k]) => k === key)).toEqual(written);
    expect(getEdgeCases('two-sum')).toEqual({ 'Single element': true });

    vi.advanceTimersByTime(400);
    expect(setItem.mock.calls.filter(([k]) => k === key)).toEqual(written);
  });

  it('renders from memory and reads storage again only after a write', () => {
    const key = STORAGE_KEYS.EDGE_CASES('two-sum');
    const getItem = vi.spyOn(localStorage, 'getItem');
    const reads = () => getItem.mock.calls.filter(([k]) => k === key).length;
    const { result, rerender } = renderHook(() => useEdgeCases('two-sum'));
    const initial = result.current[0];
    expect(reads()).toBe(1);

    rerender();
    rerender();
    expect(reads()).toBe(1);
    expect(result.current[0]).toBe(initial);

    // The toggle builds on storage; the render after it re-reads once.
    act(() => result.current[1]('Single element'));
    expect(result.current[0]).toEqual({ 'Single element': true });
    const afterToggle = reads();
    rerender();
    expect(reads()).toBe(afterToggle);
  });

  it('adopts another tab write and keeps identity when nothing changed', () => {
    const key = STORAGE_KEYS.EDGE_CASES('two-sum');
    const { result } = renderHook(() => useEdgeCases('two-sum'));
    const initial = result.current[0];

    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key, newValue: null }));
    });
    expect(result.current[0]).toBe(initial);

    act(() => {
      localStorage.setItem(key, JSON.stringify({ 'Single element': true }));
      window.dispatchEvent(new StorageEvent('storage', { key, newValue: '' }));
    });
    expect(result.current[0]).toEqual({ 'Single element': true });
  });

  it('forgets an item once its last reader unmounts', () => {
    const key = STORAGE_KEYS.EDGE_CASES('two-sum');
    renderHook(() => useEdgeCases('two-sum')).unmount();
    // Written with no reader and no event: the next reader must not see the old list.
    localStorage.setItem(key, JSON.stringify({ 'Single element': true }));
    const { result } = renderHook(() => useEdgeCases('two-sum'));
    expect(result.current[0]).toEqual({ 'Single element': true });
  });

  it('keeps both checks when two tabs toggle the same list moments apart', async () => {
    vi.resetModules();
    const tabA = await import('./edgeCases');
    vi.resetModules();
    const tabB = await import('./edgeCases');

    tabA.toggleEdgeCase('two-sum', 'Empty input (length 0)');
    vi.advanceTimersByTime(100);
    tabB.toggleEdgeCase('two-sum', 'Single element');
    vi.advanceTimersByTime(1000);

    const both = { 'Empty input (length 0)': true, 'Single element': true };
    expect(tabA.getEdgeCases('two-sum')).toEqual(both);
    expect(tabB.getEdgeCases('two-sum')).toEqual(both);
    // Tab B's blob is the newer one, so it is what last-write-wins syncs.
    const blob = JSON.parse(localStorage.getItem(STORAGE_KEYS.LEARNER_NOTES) ?? '{}') as {
      edgeCases?: Record<string, { body: string }>;
    };
    expect(blob.edgeCases?.['two-sum']?.body).toBe(JSON.stringify(both));
  });
});
