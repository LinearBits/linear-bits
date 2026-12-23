import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';

/** Where the study-tool popover opens relative to its trigger. */
export type ToolbarPopoverSide = 'bottom' | 'left';

export const ToolbarPopoverSideContext = createContext<ToolbarPopoverSide>('bottom');

type PopoverBounds = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;

export function computeToolbarPopoverStyle({
  anchor,
  panelHeight,
  viewportWidth,
  viewportHeight,
  side,
  wide,
}: {
  anchor: PopoverBounds;
  panelHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  side: ToolbarPopoverSide;
  wide: boolean;
}): CSSProperties {
  const margin = 8;
  const gap = 6;
  const width = Math.min(wide ? 304 : 240, Math.max(0, viewportWidth - margin * 2));
  const visibleHeight = Math.min(panelHeight, Math.max(0, viewportHeight - margin * 2));
  const clamp = (value: number, max: number) => Math.max(margin, Math.min(value, max));
  const maxLeft = Math.max(margin, viewportWidth - width - margin);
  const maxTop = Math.max(margin, viewportHeight - visibleHeight - margin);

  if (side === 'left') {
    const leftSpace = anchor.left - gap - margin;
    const rightSpace = viewportWidth - anchor.right - gap - margin;
    const placeLeft = leftSpace >= width || leftSpace >= rightSpace;
    const left = clamp(placeLeft ? anchor.left - width - gap : anchor.right + gap, maxLeft);
    const top = clamp(anchor.top, maxTop);
    return {
      position: 'fixed',
      top,
      left,
      width,
      maxHeight: viewportHeight - top - margin,
      overflowY: 'auto',
    };
  }

  const belowSpace = viewportHeight - anchor.bottom - gap - margin;
  const aboveSpace = anchor.top - gap - margin;
  const placeAbove = panelHeight > belowSpace && aboveSpace > belowSpace;
  const top = clamp(placeAbove ? anchor.top - gap - visibleHeight : anchor.bottom + gap, maxTop);
  const left = clamp(anchor.right - width, maxLeft);
  return {
    position: 'fixed',
    top,
    left,
    width,
    maxHeight: viewportHeight - top - margin,
    overflowY: 'auto',
  };
}

/**
 * Small anchored popover for the Run study tools: icon trigger, light-dismiss
 * on outside click / Escape, optional count badge. The panel renders in a portal so the
 * host column's overflow never clips it.
 */
export function ToolbarPopover({
  icon,
  label,
  shortLabel,
  title,
  badge,
  active,
  wide,
  locked = false,
  onLockedClick,
  children,
}: {
  icon: ReactNode;
  label: string;
  shortLabel?: string;
  title?: string;
  badge?: string | number | undefined;
  /** Highlights the trigger even while closed (e.g. notes exist). */
  active?: boolean;
  wide?: boolean;
  /**
   * What the panel keeps is plan-held for this viewer (resolved, never while
   * loading): the trigger keeps its glyph and wears the small Pro lock. Give
   * the icon its own size class — the trigger sizes only a direct-child glyph.
   */
  locked?: boolean;
  /** With `locked`: the click opens this sign-in or upgrade prompt instead of the panel. */
  onLockedClick?: () => void;
  children: ReactNode | ((close: () => void) => ReactNode);
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const [panelStyle, setPanelStyle] = useState<CSSProperties>({});
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const side = useContext(ToolbarPopoverSideContext);

  const updatePosition = useCallback(() => {
    const anchor = triggerRef.current?.getBoundingClientRect();
    const panel = panelRef.current;
    if (!anchor || !panel) return;
    const next = computeToolbarPopoverStyle({
      anchor,
      panelHeight: panel.scrollHeight,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      side,
      wide: Boolean(wide),
    });
    setPanelStyle((current) =>
      current.top === next.top &&
      current.left === next.left &&
      current.width === next.width &&
      current.maxHeight === next.maxHeight
        ? current
        : next,
    );
  }, [side, wide]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    let frame = 0;
    const schedulePosition = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        updatePosition();
      });
    };
    schedulePosition();
    window.addEventListener('resize', schedulePosition, { passive: true });
    window.addEventListener('scroll', schedulePosition, { capture: true, passive: true });
    window.addEventListener('wheel', schedulePosition, { capture: true, passive: true });
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', schedulePosition);
      window.removeEventListener('scroll', schedulePosition, true);
      window.removeEventListener('wheel', schedulePosition, true);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    // Capture phase so Escape closes only this popover — panel-level handlers (focus
    // mode exit, workspace overlays) never see the same keypress.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [close, open]);

  // The panel is portalled to document.body, so it lands at the end of the DOM:
  // Tab from the trigger went to the next toolbar button and the panel's own
  // contents — run history, case lab, study notes — were unreachable by keyboard
  // even though the trigger advertised aria-expanded. Escape stays with the
  // capture-phase handler above so only this popover consumes it.
  useFocusTrap(open, panelRef, { restoreFocusRef: triggerRef });

  return (
    <>
      <Tooltip label={title ?? label} side={side} disabled={open}>
        <button
          tabIndex={0}
          ref={triggerRef}
          type="button"
          className={cn(
            'tal-run__popover-trigger',
            (open || active) && 'tal-run__popover-trigger--active',
          )}
          aria-label={`${label}${locked ? PRO_LOCK_SR_SUFFIX : ''}`}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          onClick={() => {
            if (locked && onLockedClick) {
              onLockedClick();
              return;
            }
            setOpen((current) => !current);
          }}
        >
          <ProLockGlyph locked={locked}>{icon}</ProLockGlyph>
          <span className="tal-run__dock-label" aria-hidden>
            {shortLabel ?? label}
          </span>
          {badge !== undefined && badge !== 0 ? (
            <span className="tal-run__popover-badge">{badge}</span>
          ) : null}
        </button>
      </Tooltip>
      {open
        ? createPortal(
            <div
              ref={panelRef}
              id={panelId}
              className={cn('tal-run__popover-panel', wide && 'tal-run__popover-panel--wide')}
              style={panelStyle}
              role="dialog"
              aria-label={label}
            >
              {typeof children === 'function' ? children(close) : children}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
