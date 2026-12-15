/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { announceAccountStateCleared } from '@/lib/session/accountStateCleared';
import { useLastItemId, writeLastItemId } from './lastItemId';
import { LAST_ITEM_KEY } from './workspaceConstants';

const readStorageText = vi.hoisted(() => vi.fn());
vi.mock('@/store/persistence/storage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/store/persistence/storage')>();
  readStorageText.mockImplementation(actual.readStorageText);
  return { ...actual, readStorageText };
});

function announce(key: string | null) {
  window.dispatchEvent(new StorageEvent('storage', { key }));
}

describe('useLastItemId', () => {
  beforeEach(() => {
    localStorage.clear();
    readStorageText.mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it('starts from storage and follows same-tab writes without a navigation', () => {
    localStorage.setItem(LAST_ITEM_KEY, ' two-sum ');
    const { result } = renderHook(() => useLastItemId());
    expect(result.current).toBe('two-sum');

    act(() => writeLastItemId('binary-search'));

    expect(result.current).toBe('binary-search');
    expect(localStorage.getItem(LAST_ITEM_KEY)).toBe('binary-search');
  });

  it('does not touch storage again while subscribed, however often it renders', () => {
    localStorage.setItem(LAST_ITEM_KEY, 'two-sum');
    const { rerender } = renderHook(() => useLastItemId());
    const readsAfterMount = readStorageText.mock.calls.length;

    for (let i = 0; i < 5; i++) rerender();
    act(() => announce('linear-pad:notes:two-sum'));

    expect(readStorageText).toHaveBeenCalledTimes(readsAfterMount);
  });

  it('adopts another tab’s write, and a cleared storage', () => {
    localStorage.setItem(LAST_ITEM_KEY, 'two-sum');
    const { result } = renderHook(() => useLastItemId());

    localStorage.setItem(LAST_ITEM_KEY, 'binary-search');
    act(() => announce(LAST_ITEM_KEY));
    expect(result.current).toBe('binary-search');

    localStorage.clear();
    act(() => announce(null));
    expect(result.current).toBe('');
  });

  it('drops the departed account’s item once sign-out cleanup has run', () => {
    localStorage.setItem(LAST_ITEM_KEY, 'two-sum');
    const { result } = renderHook(() => useLastItemId());
    expect(result.current).toBe('two-sum');

    // The cleanup moves the key aside with no storage event of its own.
    localStorage.removeItem(LAST_ITEM_KEY);
    act(() => announceAccountStateCleared());
    expect(result.current).toBe('');
  });

  it('reads and writes a legacy duplicate id as its curated twin', () => {
    localStorage.setItem(LAST_ITEM_KEY, 'prep-sliding-window-minimum-window-substring');
    const { result } = renderHook(() => useLastItemId());
    expect(result.current).toBe('minimum-window-substring-core');

    act(() => writeLastItemId('prep-sorting-3sum'));

    expect(result.current).toBe('three-sum-core');
    expect(localStorage.getItem(LAST_ITEM_KEY)).toBe('three-sum-core');
  });

  it('keeps no cache once the last subscriber leaves', () => {
    const { unmount } = renderHook(() => useLastItemId());
    unmount();

    localStorage.setItem(LAST_ITEM_KEY, 'written-elsewhere');

    const { result } = renderHook(() => useLastItemId());
    expect(result.current).toBe('written-elsewhere');
  });
});
