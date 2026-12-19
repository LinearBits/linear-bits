import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { clampSplitPct } from '@/lib/editor/resizeSplit';
import { createAnimationFrameScheduler } from '@/lib/performance/animationFrameScheduler';

export type ResizeDirection = 'horizontal' | 'vertical';

export interface UseResizeSplitOptions {
  direction: ResizeDirection;
  splitPct: number;
  onSplitPctChange?: (pct: number) => void;
  minPct?: number;
  maxPct?: number;
  defaultPct?: number;
}

export function useResizeSplit({
  direction,
  splitPct: splitPctProp,
  onSplitPctChange,
  minPct = 20,
  maxPct = 80,
  defaultPct = 50,
}: UseResizeSplitOptions) {
  const [splitPct, setSplitPct] = useState(() =>
    clampSplitPct(splitPctProp, minPct, maxPct, defaultPct),
  );
  const splitRef = useRef(splitPct);
  splitRef.current = splitPct;
  const dragging = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const onSplitPctChangeRef = useRef(onSplitPctChange);
  onSplitPctChangeRef.current = onSplitPctChange;

  useEffect(() => {
    if (!dragging.current) setSplitPct(clampSplitPct(splitPctProp, minPct, maxPct, defaultPct));
  }, [splitPctProp, minPct, maxPct, defaultPct]);

  const updateSplit = useCallback(
    (pct: number, persist = false) => {
      const clamped = clampSplitPct(pct, minPct, maxPct, defaultPct);
      splitRef.current = clamped;
      setSplitPct(clamped);
      if (persist) onSplitPctChangeRef.current?.(clamped);
    },
    [minPct, maxPct, defaultPct],
  );

  const directionRef = useRef(direction);
  directionRef.current = direction;
  const updateSplitRef = useRef(updateSplit);
  updateSplitRef.current = updateSplit;

  const detachDragListeners = useRef<(() => void) | null>(null);

  const startDrag = useCallback((event: ReactPointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    // A second pointerdown mid-drag (another finger) replaces the live drag;
    // without this the first set's listeners and rAF outlive the unmount detach.
    detachDragListeners.current?.();
    detachDragListeners.current = null;
    dragging.current = true;
    const target = event.currentTarget;
    if (target instanceof HTMLElement) {
      try {
        target.setPointerCapture(event.pointerId);
      } catch {
        // Ignore capture failures (detached node / unsupported).
      }
    }
    // The container cannot resize mid-drag, so measure it once here. Reading it
    // per pointermove forced a synchronous layout flush ~120x/second, on a
    // divider whose panes host CodeMirror and canvas subtrees.
    const rect = containerRef.current?.getBoundingClientRect() ?? null;
    let pending: { x: number; y: number } | null = null;
    const commit = () => {
      if (!pending || !rect || !dragging.current) return;
      const { x, y } = pending;
      pending = null;
      const pct =
        directionRef.current === 'horizontal'
          ? ((x - rect.left) / Math.max(1, rect.width)) * 100
          : ((y - rect.top) / Math.max(1, rect.height)) * 100;
      updateSplitRef.current(pct, false);
    };
    const frame = createAnimationFrameScheduler(commit);
    const onMove = (e: globalThis.PointerEvent) => {
      if (!dragging.current || !rect) return;
      pending = { x: e.clientX, y: e.clientY };
      frame.schedule();
    };
    const onUp = () => {
      // Unregister before the guard: overlapping pointerdowns (a second finger
      // on the handle) bind a second set, and only this set's own handler can
      // remove it once `detachDragListeners` has been overwritten.
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (!dragging.current) return;
      // Flush the last coalesced sample before persisting, or the stored split
      // trails the pointer's final position by up to one frame.
      commit();
      frame.cancel();
      dragging.current = false;
      detachDragListeners.current = null;
      onSplitPctChangeRef.current?.(splitRef.current);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    detachDragListeners.current = () => {
      frame.cancel();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, []);

  useEffect(
    () => () => {
      detachDragListeners.current?.();
      dragging.current = false;
    },
    [],
  );

  const resetSplit = useCallback(() => {
    updateSplit(defaultPct, true);
  }, [defaultPct, updateSplit]);

  const onKeyDown = useCallback(
    (event: ReactKeyboardEvent) => {
      const step = event.shiftKey ? 10 : 2;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        event.preventDefault();
        updateSplit(splitRef.current - step, true);
      } else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        event.preventDefault();
        updateSplit(splitRef.current + step, true);
      } else if (event.key === 'Home') {
        event.preventDefault();
        updateSplit(minPct, true);
      } else if (event.key === 'End') {
        event.preventDefault();
        updateSplit(maxPct, true);
      }
    },
    [maxPct, minPct, updateSplit],
  );

  const handleProps = {
    role: 'separator' as const,
    'aria-orientation': (direction === 'horizontal' ? 'vertical' : 'horizontal') as
      | 'vertical'
      | 'horizontal',
    'aria-valuenow': Math.round(splitPct),
    'aria-valuemin': minPct,
    'aria-valuemax': maxPct,
    tabIndex: 0,
    title: 'Drag to resize · double-click to reset',
    onPointerDown: startDrag,
    onKeyDown,
    onDoubleClick: resetSplit,
  };

  return { containerRef, splitPct, handleProps };
}
