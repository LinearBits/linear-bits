/**
 * Hover previews: rest the pointer on a button (or tab to it) and a small
 * panel shows what it would open — the live output of a tool, the slides a
 * presentation would show, the Markdown an export would write. Spread
 * `anchorProps` on the button and render `node` anywhere; the panel portals
 * to the body, sits beside the button, and closes on leave, press, Escape, or
 * a scroll that actually moves. Read-only by design: the button is still how you act.
 */
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { createScrollMovementGuard } from '@/lib/utils/scrollDidMove';
import './hover-peek.css';

type HoverPeekPlacement = 'below' | 'below-start' | 'below-end' | 'above' | 'right';

const OPEN_DELAY_MS = 380;
const CLOSE_DELAY_MS = 110;
const GAP = 8;
const MARGIN = 10;

interface PeekOptions {
  /** Small caps label above the content ("Preview", "Live"). */
  title?: string | undefined;
  placement?: HoverPeekPlacement | undefined;
  /** Hold the preview back (the button's own menu is open). */
  disabled?: boolean | undefined;
  render: () => ReactNode;
}

export interface HoverPeekHandle {
  anchorProps: {
    onPointerEnter: (event: PointerEvent<HTMLElement>) => void;
    onPointerLeave: (event: PointerEvent<HTMLElement>) => void;
    onPointerDown: () => void;
    onFocus: (event: FocusEvent<HTMLElement>) => void;
    onBlur: () => void;
    'aria-describedby'?: string | undefined;
    /** Set while the preview is open, so surrounding chrome can stay put. */
    'data-peek-open'?: '' | undefined;
  };
  node: ReactNode;
  open: boolean;
}

function place(
  anchor: DOMRect,
  panel: { width: number; height: number },
  placement: HoverPeekPlacement,
): { left: number; top: number; side: 'above' | 'below' | 'right' } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let side: 'above' | 'below' | 'right' =
    placement === 'above' ? 'above' : placement === 'right' ? 'right' : 'below';
  if (side === 'below' && anchor.bottom + GAP + panel.height > vh - MARGIN) side = 'above';
  else if (side === 'above' && anchor.top - GAP - panel.height < MARGIN) side = 'below';
  else if (side === 'right' && anchor.right + GAP + panel.width > vw - MARGIN) side = 'below';
  let left: number;
  let top: number;
  if (side === 'right') {
    left = anchor.right + GAP;
    top = anchor.top + anchor.height / 2 - panel.height / 2;
  } else {
    top = side === 'below' ? anchor.bottom + GAP : anchor.top - GAP - panel.height;
    left =
      placement === 'below-end'
        ? anchor.right - panel.width
        : placement === 'below-start'
          ? anchor.left
          : anchor.left + anchor.width / 2 - panel.width / 2;
  }
  left = Math.max(MARGIN, Math.min(vw - MARGIN - panel.width, left));
  top = Math.max(MARGIN, Math.min(vh - MARGIN - panel.height, top));
  return { left, top, side };
}

export function useHoverPeek({
  title,
  placement = 'below',
  disabled,
  render,
}: PeekOptions): HoverPeekHandle {
  const id = useId();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const openTimer = useRef<number | null>(null);
  const closeTimer = useRef<number | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number; side: string } | null>(
    null,
  );

  const clearTimers = () => {
    if (openTimer.current !== null) window.clearTimeout(openTimer.current);
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    openTimer.current = null;
    closeTimer.current = null;
  };
  const close = useCallback(() => {
    clearTimers();
    setAnchor(null);
    setPosition(null);
  }, []);
  const scheduleOpen = (element: HTMLElement, delay: number) => {
    clearTimers();
    openTimer.current = window.setTimeout(() => {
      openTimer.current = null;
      setAnchor(element);
    }, delay);
  };
  const scheduleClose = () => {
    if (openTimer.current !== null) window.clearTimeout(openTimer.current);
    openTimer.current = null;
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(close, CLOSE_DELAY_MS);
  };

  useEffect(() => {
    if (disabled) close();
  }, [disabled, close]);
  useEffect(() => () => clearTimers(), []);

  // Place it once it has a size; follow the anchor if the page moves under it.
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!anchor || !panel) return;
    const update = () => {
      if (!anchor.isConnected) {
        close();
        return;
      }
      const rect = panel.getBoundingClientRect();
      setPosition(place(anchor.getBoundingClientRect(), rect, placement));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(panel);
    return () => observer.disconnect();
  }, [anchor, placement, close]);

  useEffect(() => {
    if (!anchor) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // This Escape closes the preview only, not the board's selection or a menu behind it.
      event.stopPropagation();
      close();
    };
    const scrollMoved = createScrollMovementGuard([anchor]);
    const onScroll = (event: Event) => {
      if (scrollMoved(event)) close();
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('wheel', close, { passive: true });
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('wheel', close);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [anchor, close]);

  const anchorProps: HoverPeekHandle['anchorProps'] = {
    onPointerEnter: (event) => {
      if (disabled || event.pointerType !== 'mouse') return;
      scheduleOpen(event.currentTarget, OPEN_DELAY_MS);
    },
    onPointerLeave: () => scheduleClose(),
    onPointerDown: () => close(),
    onFocus: (event) => {
      const element = event.currentTarget;
      if (disabled || 'peekSuppress' in element.dataset || !element.matches(':focus-visible'))
        return;
      scheduleOpen(element, 120);
    },
    onBlur: () => scheduleClose(),
    ...(anchor ? { 'aria-describedby': id, 'data-peek-open': '' as const } : {}),
  };

  const node =
    anchor && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={panelRef}
            id={id}
            role="tooltip"
            className="hover-peek"
            data-side={position?.side}
            data-placed={position ? '' : undefined}
            style={position ? { left: position.left, top: position.top } : undefined}
            onPointerEnter={() => {
              if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
              closeTimer.current = null;
            }}
            onPointerLeave={scheduleClose}
          >
            {title ? <span className="hover-peek__title">{title}</span> : null}
            {render()}
          </div>,
          document.body,
        )
      : null;

  return { anchorProps, node, open: !!anchor };
}
