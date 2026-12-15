/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useCanvasCommandPalette } from './useCanvasCommandPalette';
import type { PanelFlowNode } from '../nodes';

vi.mock('@/content/catalogLive', () => ({
  useCatalog: () => ({
    catalog: {
      items: [
        {
          id: 'two-sum',
          kind: 'problem',
          title: 'Two sum',
          tags: ['arrays'],
          difficulty: 'easy',
          summary: 'Find a pair',
        },
      ],
      courses: [
        {
          id: 'arrays',
          title: 'Arrays',
          topics: [{ items: [{ id: 'two-sum' }] }],
        },
      ],
      breadcrumb: () => ({ course: { title: 'Arrays' } }),
    },
  }),
}));

vi.mock('@/surfaces/career/interview', () => ({
  useSendToBoard: () => ({ canSend: false, sendQuestion: vi.fn() }),
  buildNativeQuestionCard: vi.fn(() => ({ strokes: [], sysElements: [], notePreset: {} })),
}));

vi.mock('@/surfaces/career/interview/console', () => ({
  recordEvent: vi.fn(),
}));

function makeOpts(overrides: Partial<Parameters<typeof useCanvasCommandPalette>[0]> = {}) {
  const wrapper = document.createElement('div');
  wrapper.getBoundingClientRect = () =>
    ({
      left: 10,
      top: 20,
      width: 800,
      height: 600,
      right: 810,
      bottom: 620,
      x: 10,
      y: 20,
      toJSON: () => ({}),
    }) as DOMRect;
  return {
    present: false,
    lock: false,
    consoleMode: false,
    isInterviewCanvas: false,
    wrapperRef: { current: wrapper },
    nodesRef: { current: [] as PanelFlowNode[] },
    screenToFlowPosition: (p: { x: number; y: number }) => ({ x: p.x * 2, y: p.y * 2 }),
    fitCanvas: vi.fn(),
    reset: vi.fn(),
    onFillCanvas: vi.fn(),
    enterProblemInMode: vi.fn(),
    collab: {
      updateSubDocPayload: vi.fn(),
    } as unknown as Parameters<typeof useCanvasCommandPalette>[0]['collab'],
    ...overrides,
  };
}

describe('useCanvasCommandPalette', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('opens the command menu at the pointer when unlocked', () => {
    const { result } = renderHook(() => useCanvasCommandPalette(makeOpts()));

    act(() => {
      result.current.openCommandMenu({ x: 110, y: 220 });
    });

    expect(result.current.cmdMenu).toEqual({
      anchor: { x: 100, y: 200, w: 0, h: 0 },
      align: 'left',
      flow: { x: 220, y: 440 },
    });
    expect(result.current.menu).toBeNull();
  });

  it('ignores openCommandMenu while presenting or locked', () => {
    const present = renderHook(() => useCanvasCommandPalette(makeOpts({ present: true })));
    act(() => {
      present.result.current.openCommandMenu({ x: 1, y: 1 });
    });
    expect(present.result.current.cmdMenu).toBeNull();

    const locked = renderHook(() => useCanvasCommandPalette(makeOpts({ lock: true })));
    act(() => {
      locked.result.current.openCommandMenu({ x: 1, y: 1 });
    });
    expect(locked.result.current.cmdMenu).toBeNull();
  });

  it('withholds the layout actions from a seat that may not edit the board', () => {
    const { result } = renderHook(() => useCanvasCommandPalette(makeOpts({ canModify: false })));
    const actionIds = result.current.commandSections
      .flatMap((section) => section.items)
      .map((item) => item.id);
    expect(actionIds).toContain('act:fit');
    expect(actionIds).not.toContain('act:tidy');
    expect(actionIds).not.toContain('act:fill');
  });

  it('omits fill-canvas while in console mode and tidies via custom event', () => {
    const reset = vi.fn();
    const onFillCanvas = vi.fn();
    const dispatchSpy = vi.spyOn(window, 'dispatchEvent');
    const { result } = renderHook(() =>
      useCanvasCommandPalette(makeOpts({ consoleMode: true, reset, onFillCanvas })),
    );

    const actionIds = result.current.commandSections
      .flatMap((section) => section.items)
      .map((item) => item.id);
    expect(actionIds).toContain('act:fit');
    expect(actionIds).toContain('act:tidy');
    expect(actionIds).not.toContain('act:fill');

    act(() => {
      result.current.tidyCanvas();
    });
    expect(reset).not.toHaveBeenCalled();
    expect(dispatchSpy).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'studio-reset-arrangement' }),
    );
    dispatchSpy.mockRestore();
  });

  it('drops a picked problem onto the collaborative canvas', () => {
    const enterProblemInMode = vi.fn();
    const onProblemDrop = vi.fn();
    const { result } = renderHook(() =>
      useCanvasCommandPalette(
        makeOpts({
          isInterviewCanvas: true,
          enterProblemInMode,
          onProblemDrop,
        }),
      ),
    );

    act(() => {
      result.current.openCommandMenu({ x: 110, y: 220 });
    });
    const problem = result.current.commandSections
      .flatMap((section) => section.items)
      .find((item) => item.id === 'problem:two-sum');
    act(() => {
      problem?.onSelect();
    });

    expect(onProblemDrop).toHaveBeenCalledWith('two-sum', { x: 220, y: 440 });
    expect(enterProblemInMode).not.toHaveBeenCalled();
  });

  it('opens a picked course problem on the collaborative canvas', () => {
    const enterProblemInMode = vi.fn();
    const onProblemDrop = vi.fn();
    const { result } = renderHook(() =>
      useCanvasCommandPalette(
        makeOpts({
          isInterviewCanvas: true,
          enterProblemInMode,
          onProblemDrop,
        }),
      ),
    );
    const course = result.current.commandSections
      .flatMap((section) => section.items)
      .find((item) => item.id === 'course:arrays');
    act(() => {
      course?.onSelect();
    });

    expect(onProblemDrop).toHaveBeenCalledWith('two-sum', { x: 240, y: 240 });
    expect(enterProblemInMode).not.toHaveBeenCalled();
  });

  it('calls reset for freeform tidy', () => {
    const reset = vi.fn();
    const { result } = renderHook(() =>
      useCanvasCommandPalette(makeOpts({ consoleMode: false, reset })),
    );
    act(() => {
      result.current.tidyCanvas();
    });
    expect(reset).toHaveBeenCalledTimes(1);
  });
});
