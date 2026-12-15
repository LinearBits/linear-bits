// @vitest-environment happy-dom

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  getHighlightFrameChanges,
  setHighlightFrameChanges,
  useHighlightFrameChanges,
} from './highlightFrameChanges';

describe('highlightFrameChanges', () => {
  beforeEach(() => {
    localStorage.clear();
    setHighlightFrameChanges(true);
  });

  it('persists changes and notifies every mounted consumer', () => {
    const { result } = renderHook(() => useHighlightFrameChanges());

    act(() => setHighlightFrameChanges(false));

    expect(getHighlightFrameChanges()).toBe(false);
    expect(result.current).toBe(false);
    expect(localStorage.getItem(STORAGE_KEYS.HIGHLIGHT_FRAME_CHANGES)).toBe('0');
  });
});
