import { useCallback, useEffect, useRef, type MutableRefObject, type RefObject } from 'react';

export type Viewport = { x: number; y: number; zoom: number };

export type UseCanvasViewportOptions = {
  key: string;
  nodesInitialized: boolean;
  /** Docked board: pin via `fitCanvas` instead of restoring a saved pan/zoom. */
  pinViewport?: boolean;
  viewportRef: MutableRefObject<Record<string, Viewport>>;
  setViewport: (viewport: Viewport, options?: { duration?: number }) => void;
  fitCanvas: (duration?: number) => void;
  fitCanvasSignal: number;
  wrapperRef: RefObject<HTMLDivElement | null>;
  collab: { isCollaborating: boolean };
  persist: () => void;
};

/**
 * Everything that decides what part of the canvas is on screen: the one-time
 * restore-or-fit when a canvas opens, explicit refit requests, refit on resize,
 * and writing the viewport back to the layout store.
 */
export function useCanvasViewport({
  key,
  nodesInitialized,
  pinViewport = false,
  viewportRef,
  setViewport,
  fitCanvas,
  fitCanvasSignal,
  wrapperRef,
  collab,
  persist,
}: UseCanvasViewportOptions): { persistViewport: (vp: Viewport) => void } {
  /** Canvas key the one-time initial fit already ran for, or null before any. */
  const fittedKeyRef = useRef<string | null>(null);

  // Once per canvas, not once per mount: a boolean latch meant every canvas after
  // the first opened at the previous one's viewport instead of restoring its own
  // saved position or fitting to its content.
  useEffect(() => {
    if (!nodesInitialized) return;
    if (pinViewport) {
      fittedKeyRef.current = key;
      // Drop a saved freeform pan/zoom so a docked board always re-tiles on
      // refresh instead of briefly restoring an old viewport from localStorage.
      if (viewportRef.current[key]) {
        delete viewportRef.current[key];
        persist();
      }
      fitCanvas(0);
      return;
    }
    if (fittedKeyRef.current === key) return;
    fittedKeyRef.current = key;
    const saved = viewportRef.current[key];
    if (saved) {
      setViewport(saved, { duration: 0 });
      return;
    }
    let fitted = false;
    const id = requestAnimationFrame(() => {
      fitted = true;
      fitCanvas(0);
    });
    return () => {
      cancelAnimationFrame(id);
      // Re-run before the frame (a fitCanvas identity change, StrictMode) must
      // not leave the latch set with the fit cancelled — the canvas would open
      // at whatever viewport the previous one left behind.
      if (!fitted && fittedKeyRef.current === key) fittedKeyRef.current = null;
    };
  }, [nodesInitialized, pinViewport, fitCanvas, key, setViewport, viewportRef, persist]);

  useEffect(() => {
    const id = requestAnimationFrame(() => fitCanvas(200));
    return () => cancelAnimationFrame(id);
  }, [fitCanvasSignal, fitCanvas]);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    let t: number | undefined;
    // ResizeObserver reports the current size as soon as it observes. Refitting
    // on that report zoomed away the saved viewport the open had just restored
    // (and again whenever fitCanvas changed identity), so refit only on a real
    // size change.
    let last: { w: number; h: number } | null = null;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const prev = last;
      last = { w: rect.width, h: rect.height };
      if (!prev || (Math.abs(prev.w - rect.width) < 1 && Math.abs(prev.h - rect.height) < 1)) {
        return;
      }
      window.clearTimeout(t);
      t = window.setTimeout(() => fitCanvas(150), 150);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (t) window.clearTimeout(t);
    };
  }, [fitCanvas, wrapperRef]);

  const persistViewport = useCallback(
    (vp: Viewport) => {
      if (pinViewport || collab.isCollaborating) return;
      viewportRef.current[key] = vp;
      persist();
    },
    [pinViewport, collab.isCollaborating, key, persist, viewportRef],
  );

  return { persistViewport };
}
