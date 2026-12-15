import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react';

/**
 * Hover-to-enlarge for the docked memory-room panels.
 *
 * The art is the point of these dialogs, so pointing at one grows it by half
 * again and leaving returns it to size. The factor is *measured* rather than
 * hard-coded to 1.5: the panel is docked in a corner, so a blind 1.5× runs off
 * the top of a short window and silently clips the picture — the one thing this
 * feature must never do. We take the largest factor that still fits the
 * viewport, capped at 1.5.
 *
 * Nothing happens for touch pointers (there is no hover) or when the viewer
 * prefers reduced motion.
 */

export const MEMORY_ROOM_ZOOM = 1.5;
/** Breathing room kept around the enlarged panel, in px. */
const VIEWPORT_MARGIN = 16;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Largest factor up to {@link MEMORY_ROOM_ZOOM} that keeps the panel on screen. */
export function fittedZoom(
  rect: { width: number; height: number },
  viewport: { width: number; height: number },
): number {
  if (rect.width <= 0 || rect.height <= 0) return 1;
  const room = Math.min(
    (viewport.width - VIEWPORT_MARGIN * 2) / rect.width,
    (viewport.height - VIEWPORT_MARGIN * 2) / rect.height,
  );
  // Never shrink: a panel already larger than the viewport just stays put.
  return Math.max(1, Math.min(MEMORY_ROOM_ZOOM, room));
}

export type MemoryRoomZoom = {
  /** `style` for the panel — drives the CSS `scale`. */
  style: CSSProperties;
  onPointerEnter: (event: { pointerType?: string }) => void;
  onPointerLeave: () => void;
  /** Keyboard parity: a focused panel enlarges the same way. */
  onFocus: () => void;
  onBlur: (event: { currentTarget: HTMLElement; relatedTarget: EventTarget | null }) => void;
};

export function useMemoryRoomZoom(panelRef: RefObject<HTMLElement | null>): MemoryRoomZoom {
  const [zoom, setZoom] = useState(1);
  // A pointer that left the panel must not be un-zoomed by a stale focus event
  // (and vice versa), so the two sources are tracked apart.
  const hoveredRef = useRef(false);
  const focusedRef = useRef(false);
  const frameRef = useRef(0);

  const enlarge = useCallback(() => {
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = 0;
      const panel = panelRef.current;
      if (!panel || prefersReducedMotion()) return;
      const rect = { width: panel.offsetWidth, height: panel.offsetHeight };
      const nextZoom = fittedZoom(rect, { width: window.innerWidth, height: window.innerHeight });
      setZoom((prev) => (Math.abs(prev - nextZoom) < 0.001 ? prev : nextZoom));
    });
  }, [panelRef]);

  const settle = useCallback(() => {
    if (hoveredRef.current || focusedRef.current) return;
    cancelAnimationFrame(frameRef.current);
    frameRef.current = 0;
    setZoom((prev) => (prev === 1 ? prev : 1));
  }, []);

  useEffect(() => () => cancelAnimationFrame(frameRef.current), []);

  const onPointerEnter = useCallback<MemoryRoomZoom['onPointerEnter']>(
    (event) => {
      // Touch and pen "enter" on tap and never leave — the panel would stay big.
      if (event.pointerType && event.pointerType !== 'mouse') return;
      hoveredRef.current = true;
      enlarge();
    },
    [enlarge],
  );
  const onPointerLeave = useCallback(() => {
    hoveredRef.current = false;
    settle();
  }, [settle]);
  const onFocus = useCallback(() => {
    focusedRef.current = true;
    enlarge();
  }, [enlarge]);
  const onBlur = useCallback<MemoryRoomZoom['onBlur']>(
    (event) => {
      // Focus moving between controls inside the panel is not leaving it.
      const next = event.relatedTarget;
      if (next instanceof Node && event.currentTarget.contains(next)) return;
      focusedRef.current = false;
      settle();
    },
    [settle],
  );

  // Stable props: several docked panels spread this onto memoized children, and
  // fresh handler/style identities on every render defeated those memos.
  return useMemo<MemoryRoomZoom>(
    () => ({
      style: { '--memory-room-zoom': zoom } as CSSProperties,
      onPointerEnter,
      onPointerLeave,
      onFocus,
      onBlur,
    }),
    [zoom, onPointerEnter, onPointerLeave, onFocus, onBlur],
  );
}
