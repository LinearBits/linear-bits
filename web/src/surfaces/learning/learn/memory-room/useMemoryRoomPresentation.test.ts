/** @vitest-environment happy-dom */
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useMemoryRoomPresentation } from './useMemoryRoomPresentation';

describe('useMemoryRoomPresentation', () => {
  it('hands back the same presentation object while nothing changed', () => {
    const panelRef = { current: null };
    const view = renderHook(() => useMemoryRoomPresentation(panelRef, true));
    const first = view.result.current;
    view.rerender();
    expect(view.result.current).toBe(first);
  });
});
