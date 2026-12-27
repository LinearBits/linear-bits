/**
 * @vitest-environment happy-dom
 */
import type { DragOverEvent } from '@dnd-kit/core';
import { act, renderHook } from '@testing-library/react';
import { createElement, createRef, StrictMode, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CodePiece } from '../code/index';
import { useReassembleLogic } from './useReassembleLogic';

const PIECES: CodePiece[] = [
  { id: 'a', code: 'first', role: 'body' },
  { id: 'b', code: 'second', role: 'body' },
];

function renderSolved(onComplete: (placed: CodePiece[], mistakes: number) => void) {
  return renderHook(
    ({ cb }: { cb: (placed: CodePiece[], mistakes: number) => void }) =>
      useReassembleLogic({
        pieces: PIECES,
        initialPlacedIds: PIECES.map((p) => p.id),
        initialTrayIds: [],
        onComplete: cb,
        rootRef: createRef<HTMLDivElement>(),
        assembledRef: createRef<HTMLDivElement>(),
      }),
    { initialProps: { cb: onComplete } },
  );
}

describe('useReassembleLogic completion', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('still reports completion when the callback identity changes during the finish delay', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = renderSolved(first);

    // A parent re-render with an inline `onComplete` used to cancel the pending
    // timer, and the "already completed" guard stopped it from being rescheduled.
    rerender({ cb: second });
    act(() => void vi.advanceTimersByTime(1000));

    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
    expect(second.mock.calls[0]?.[0]).toHaveLength(PIECES.length);
  });

  it('reports completion exactly once', () => {
    const onComplete = vi.fn();
    const { rerender } = renderSolved(onComplete);
    rerender({ cb: onComplete });
    act(() => void vi.advanceTimersByTime(1000));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('still fires onComplete under StrictMode double-effect invocation', () => {
    const onComplete = vi.fn();
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(StrictMode, null, children);
    renderHook(
      () =>
        useReassembleLogic({
          pieces: PIECES,
          initialPlacedIds: PIECES.map((p) => p.id),
          initialTrayIds: [],
          onComplete,
          rootRef: createRef<HTMLDivElement>(),
          assembledRef: createRef<HTMLDivElement>(),
        }),
      { wrapper },
    );
    act(() => void vi.advanceTimersByTime(1000));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});

describe('useReassembleLogic restored progress', () => {
  const pieces: CodePiece[] = [
    { id: 'p0', code: 'func f() {', role: 'body' },
    { id: 'p1-new', code: 'x := 1', role: 'body' },
    { id: 'p2', code: 'return x', role: 'body' },
    { id: 'p3', code: '}', role: 'body' },
  ];

  it('keeps only the in-order prefix when saved ids went stale, so play can continue', () => {
    // Saved before a content edit renamed the middle piece.
    const { result } = renderHook(() =>
      useReassembleLogic({
        pieces,
        initialPlacedIds: ['p0', 'p1-old', 'p2'],
        initialTrayIds: ['p3'],
        onComplete: vi.fn(),
        rootRef: createRef<HTMLDivElement>(),
        assembledRef: createRef<HTMLDivElement>(),
      }),
    );
    // Restoring [p0, p2] asked for p2 again while the real p1 sat in the tray.
    expect(result.current.placed.map((p) => p.id)).toEqual(['p0']);
    expect(result.current.expected?.id).toBe('p1-new');
    expect(result.current.tray.map((p) => p.id).sort()).toEqual(['p1-new', 'p2', 'p3']);
  });
});

describe('useReassembleLogic mistakes', () => {
  it('reports a wrong placement once, with the new mistake count', () => {
    const onProgress = vi.fn();
    const { result } = renderHook(() =>
      useReassembleLogic({
        pieces: PIECES,
        initialPlacedIds: [],
        initialTrayIds: ['b', 'a'],
        onComplete: vi.fn(),
        onProgress,
        rootRef: createRef<HTMLDivElement>(),
        assembledRef: createRef<HTMLDivElement>(),
      }),
    );
    onProgress.mockClear();
    act(() => void result.current.tryPlace(PIECES[1]!));
    expect(result.current.mistakes).toBe(1);
    expect(onProgress).toHaveBeenCalledTimes(1);
    expect(onProgress).toHaveBeenLastCalledWith([], ['b', 'a'], 1);
  });

  it('preserves accumulated mistakes across resetOnWrong and cancels pending wrong reset on valid placement', () => {
    vi.useFakeTimers();
    try {
      const onComplete = vi.fn();
      const { result } = renderHook(() =>
        useReassembleLogic({
          pieces: PIECES,
          initialPlacedIds: [],
          initialTrayIds: ['b', 'a'],
          resetOnWrong: true,
          onComplete,
          rootRef: createRef<HTMLDivElement>(),
          assembledRef: createRef<HTMLDivElement>(),
        }),
      );

      // 1. Wrong click followed by full WRONG_MS board clear keeps mistakes = 1.
      act(() => void result.current.tryPlace(PIECES[1]!));
      expect(result.current.mistakes).toBe(1);
      act(() => void vi.advanceTimersByTime(400));
      expect(result.current.placed).toEqual([]);
      expect(result.current.mistakes).toBe(1);

      // 2. Wrong click followed immediately by valid placements cancels pending reset.
      act(() => void result.current.tryPlace(PIECES[1]!));
      expect(result.current.mistakes).toBe(2);
      act(() => void result.current.tryPlace(PIECES[0]!));
      expect(result.current.wrongId).toBeNull();
      act(() => void vi.advanceTimersByTime(400));
      expect(result.current.placed.map((p) => p.id)).toEqual(['a']);

      act(() => void result.current.tryPlace(PIECES[1]!));
      act(() => void vi.advanceTimersByTime(500));
      expect(onComplete).toHaveBeenCalledWith(PIECES, 2);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('useReassembleLogic keyboard and drag', () => {
  it('leaves browser shortcuts alone and lights the solution only under the block', () => {
    const root = document.createElement('div');
    const { result } = renderHook(() =>
      useReassembleLogic({
        pieces: PIECES,
        initialTrayIds: ['b', 'a'],
        onComplete: vi.fn(),
        rootRef: { current: root },
        assembledRef: createRef<HTMLDivElement>(),
      }),
    );
    const press = (init: KeyboardEventInit) => {
      const event = new KeyboardEvent('keydown', { ...init, cancelable: true });
      act(() => void root.dispatchEvent(event));
      return event.defaultPrevented;
    };
    expect(press({ key: 'b', metaKey: true })).toBe(false);
    expect(press({ key: 'h', ctrlKey: true })).toBe(false);
    expect(press({ key: '1', metaKey: true })).toBe(false);
    expect(result.current.showOverview || result.current.showHint).toBe(false);
    expect(press({ key: 'h' })).toBe(true);
    expect(result.current.showHint).toBe(true);

    const over = (id: string | null) =>
      act(() =>
        result.current.onDndDragOver({ over: id ? { id } : null } as unknown as DragOverEvent),
      );
    over('assembled-drop');
    expect(result.current.dragOver).toBe(true);
    over(null);
    expect(result.current.dragOver).toBe(false);
    over('assembled-drop');
    act(() => result.current.onDndDragCancel());
    expect(result.current.dragOver).toBe(false);
  });
});
