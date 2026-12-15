import { useCallback, useMemo, useRef, useState } from 'react';

interface SwipeBind {
  onPointerDown: (e: React.PointerEvent) => void;
  onPointerMove: (e: React.PointerEvent) => void;
  onPointerUp: (e: React.PointerEvent) => void;
  onPointerCancel: (e: React.PointerEvent) => void;
}

export interface SwipeState {
  /** Live horizontal drag offset in px (0 when idle). */
  dx: number;
  dragging: boolean;
  direction: 'next' | 'prev' | null;
  velocity: number;
  bind: SwipeBind;
}

/**
 * Horizontal swipe gesture for the card deck. Pointer-based so it works with
 * touch and mouse. The deck surface should set `touch-action: pan-y` so vertical
 * scrolling still works while we own horizontal pans. Gestures that start inside a
 * `[data-noswipe]` subtree (e.g. the drag-to-reorder tray) are ignored.
 */
export function useSwipe({
  onNext,
  onPrev,
  threshold = 60,
  enabled = true,
}: {
  onNext: () => void;
  onPrev: () => void;
  threshold?: number;
  enabled?: boolean;
}): SwipeState {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const lastX = useRef(0);
  const lastTime = useRef(0);
  const velocity = useRef(0);
  const axis = useRef<null | 'x' | 'y'>(null);
  const captured = useRef<number | null>(null);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (!enabled) return;
      // One gesture pointer at a time. The same pointer going down again means
      // its up landed off this element (a mouse released outside the deck) —
      // holding on to that gesture refused every later swipe.
      if (start.current !== null && start.current.id !== e.pointerId) return;
      if ((e.target as HTMLElement).closest('[data-noswipe]')) return;
      start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
      lastX.current = e.clientX;
      lastTime.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
      velocity.current = 0;
      axis.current = null;
    },
    [enabled],
  );

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (!start.current || e.pointerId !== start.current.id) return;
    const ddx = e.clientX - start.current.x;
    const ddy = e.clientY - start.current.y;
    if (axis.current === null) {
      if (Math.abs(ddx) < 8 && Math.abs(ddy) < 8) return;
      axis.current = Math.abs(ddx) > Math.abs(ddy) ? 'x' : 'y';
      if (axis.current === 'x') {
        setDragging(true);
        try {
          (e.currentTarget as HTMLElement).setPointerCapture(start.current.id);
          captured.current = start.current.id;
        } catch {
          /* capture is best-effort */
        }
      }
    }
    if (axis.current === 'x') {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const dt = now - lastTime.current;
      if (dt > 4) {
        velocity.current = (e.clientX - lastX.current) / dt;
        lastTime.current = now;
        lastX.current = e.clientX;
      }

      // light rubber-band and boundary clamp to prevent dragging off-screen
      const clamped = Math.max(-240, Math.min(240, ddx));
      const damped =
        Math.sign(clamped) * Math.min(Math.abs(clamped), 140 + (Math.abs(clamped) - 140) * 0.35);
      setDx(Number.isFinite(damped) ? damped : clamped);
    }
  }, []);

  /** Tear the gesture down and report how far it travelled, or null if it wasn't ours. */
  const release = useCallback(
    (e: React.PointerEvent): { ddx: number; wasX: boolean; vel: number } | null => {
      if (!start.current || e.pointerId !== start.current.id) return null;
      if (captured.current !== null) {
        try {
          (e.currentTarget as HTMLElement).releasePointerCapture(captured.current);
        } catch {
          /* may already be released */
        }
        captured.current = null;
      }
      const ddx = e.clientX - start.current.x;
      const wasX = axis.current === 'x';
      const vel = velocity.current;
      start.current = null;
      axis.current = null;
      velocity.current = 0;
      setDragging(false);
      setDx(0);
      return { ddx, wasX, vel };
    },
    [],
  );

  const finish = useCallback(
    (e: React.PointerEvent) => {
      const done = release(e);
      if (!done) return;
      if (!enabled || !done.wasX) return;
      const isFlickNext = done.vel < -0.45 && done.ddx < -20;
      const isFlickPrev = done.vel > 0.45 && done.ddx > 20;
      if (done.ddx <= -threshold || isFlickNext) onNext();
      else if (done.ddx >= threshold || isFlickPrev) onPrev();
    },
    [release, onNext, onPrev, threshold, enabled],
  );

  // The OS reclaimed the pointer (system gesture, capture loss). Drop the
  // gesture — navigating on an interaction we were told to abandon is worse
  // than losing a swipe.
  const cancel = useCallback(
    (e: React.PointerEvent) => {
      release(e);
    },
    [release],
  );

  const direction = dx < -10 ? ('next' as const) : dx > 10 ? ('prev' as const) : null;

  const bind = useMemo(
    () => ({ onPointerDown, onPointerMove, onPointerUp: finish, onPointerCancel: cancel }),
    [onPointerDown, onPointerMove, finish, cancel],
  );

  return {
    dx,
    dragging,
    direction,
    velocity: velocity.current,
    bind,
  };
}
