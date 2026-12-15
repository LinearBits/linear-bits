/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useStudioMosaicPanelState } from './useStudioMosaicPanelState';

function renderPanelState() {
  return renderHook(() =>
    useStudioMosaicPanelState({
      activeStage: 'overview',
      sideSlotId: 'side',
      setSelectedPatternLessonId: vi.fn(),
      cellDragRef: { current: null },
      setCellDrag: vi.fn(),
      dragStartRectRef: { current: null },
      setGuides: vi.fn(),
    }),
  );
}

describe('useStudioMosaicPanelState', () => {
  it('restores and reopens panels with a new hidden set, never mutating the old one', () => {
    const { result } = renderPanelState();
    act(() => result.current.hidePanel('pattern-lesson'));
    act(() => result.current.hidePanel('notes-panel'));
    const hidden = result.current.hiddenIds;
    expect([...hidden].sort()).toEqual(['notes-panel', 'pattern-lesson']);

    act(() => result.current.restorePanels(['notes-panel']));
    expect(result.current.hiddenIds).not.toBe(hidden);
    expect(hidden.has('notes-panel')).toBe(true);
    expect(result.current.hiddenIds.has('notes-panel')).toBe(false);

    const beforeLesson = result.current.hiddenIds;
    act(() => result.current.openPatternLesson('sliding-window'));
    expect(result.current.hiddenIds).not.toBe(beforeLesson);
    expect(beforeLesson.has('pattern-lesson')).toBe(true);
    expect(result.current.hiddenIds.has('pattern-lesson')).toBe(false);
  });
});
