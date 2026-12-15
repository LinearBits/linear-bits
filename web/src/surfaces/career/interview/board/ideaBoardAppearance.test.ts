/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { resetBoardAppearanceCache, useBoardAppearance } from './ideaBoardAppearance';

const KEY = 'linear-pad:idea-board-appearance';

afterEach(() => {
  window.localStorage.clear();
  resetBoardAppearanceCache();
});

describe('useBoardAppearance', () => {
  it('opens new boards on the pointer-reactive Space background', () => {
    const { result } = renderHook(() => useBoardAppearance());
    expect(result.current[0].background).toBe('space');
  });

  it('takes settings another tab saved, so this tab never writes its old copy back', () => {
    const { result } = renderHook(() => useBoardAppearance());
    act(() => result.current[1]({ minimap: true }));
    // Tab B saves a new background over the stored settings.
    const stored = JSON.parse(window.localStorage.getItem(KEY)!);
    window.localStorage.setItem(KEY, JSON.stringify({ ...stored, background: 'grid' }));
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
    });
    expect(result.current[0].background).toBe('grid');
    // This tab's next change keeps tab B's background.
    act(() => result.current[1]({ snap: !result.current[0].snap }));
    expect(JSON.parse(window.localStorage.getItem(KEY)!).background).toBe('grid');
  });
});
