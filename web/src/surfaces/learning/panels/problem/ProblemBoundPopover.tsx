import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { analyzeProblemBound } from '@/lib/problem/boundLimitsMeta';
import { normalizeProgrammingLanguage, type ProgrammingLanguage } from '@/lib/programmingLanguage';
import { cn } from '@/lib/utils/cn';
import { useCodeStudioContentOptional } from '@/surfaces/learning/learn/studio/hooks/useCodeStudio';
import { useProgrammingLanguage } from '@/store/user-prefs/programmingLanguage';
import { ProblemBoundPopoverContent } from './ProblemBoundPopoverContent';
import './ProblemBoundPopover.css';

const HOVER_CLOSE_MS = 160;
const DEFAULT_POPOVER_WIDTH_PX = 376; // 23.5rem
const DEFAULT_POPOVER_HEIGHT_PX = 310;

export type BoundAnchorRect = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;
export type BoundPopoverSide = 'right' | 'left';

/**
 * Computes fixed positioning anchored to the **right side** of the bound chip
 * (falling back to the left side only when the chip is near the right edge of
 * the viewport) and vertically clamped so the full dialog height stays visible.
 */
export function computeBoundPopoverStyle({
  anchor,
  panelWidth = DEFAULT_POPOVER_WIDTH_PX,
  panelHeight = DEFAULT_POPOVER_HEIGHT_PX,
  viewportWidth,
  viewportHeight,
}: {
  anchor: BoundAnchorRect;
  panelWidth?: number | undefined;
  panelHeight?: number | undefined;
  viewportWidth: number;
  viewportHeight: number;
}): CSSProperties & { top: number; left: number; side: BoundPopoverSide } {
  const margin = 10;
  const gap = 10;
  const effectiveWidth = Math.min(
    panelWidth > 0 ? panelWidth : DEFAULT_POPOVER_WIDTH_PX,
    Math.max(240, viewportWidth - margin * 2),
  );
  const effectiveHeight = panelHeight > 0 ? panelHeight : DEFAULT_POPOVER_HEIGHT_PX;
  const visibleHeight = Math.min(effectiveHeight, Math.max(0, viewportHeight - margin * 2));

  const rightSpace = viewportWidth - anchor.right - gap - margin;
  const leftSpace = anchor.left - gap - margin;
  const placeRight = rightSpace >= effectiveWidth || rightSpace >= leftSpace;

  const maxLeft = Math.max(margin, viewportWidth - effectiveWidth - margin);
  const rawLeft = placeRight ? anchor.right + gap : anchor.left - effectiveWidth - gap;
  const left = Math.round(Math.max(margin, Math.min(rawLeft, maxLeft)));

  const maxTop = Math.max(margin, viewportHeight - visibleHeight - margin);
  const top = Math.round(Math.max(margin, Math.min(anchor.top - 8, maxTop)));

  return {
    position: 'fixed',
    top,
    left,
    maxHeight: Math.max(220, viewportHeight - top - margin),
    side: placeRight ? 'right' : 'left',
  };
}

function useActiveStudioLanguage(): ProgrammingLanguage {
  const studioContent = useCodeStudioContentOptional();
  const [preferredLang] = useProgrammingLanguage();
  const studioLang = normalizeProgrammingLanguage(studioContent?.code?.lang);
  return studioLang ?? preferredLang;
}

export function ProblemBoundChip({
  constraint,
  allConstraints,
  className,
  children,
  hasInteractiveChild = false,
}: {
  constraint: string;
  allConstraints?: readonly string[] | undefined;
  className?: string | undefined;
  children?: ReactNode | undefined;
  /**
   * Set to true when `children` already renders a `<button>` (e.g. Guide mode's
   * `BriefGuidedText`), so clicking the chip triggers the child button while
   * hovering/focusing still opens the bound popover.
   */
  hasInteractiveChild?: boolean | undefined;
}) {
  const analysis = useMemo(
    () => analyzeProblemBound(constraint, allConstraints),
    [allConstraints, constraint],
  );
  const activeLang = useActiveStudioLanguage();
  const panelId = useId();
  const triggerWrapRef = useRef<HTMLLIElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restoringFocusRef = useRef(false);
  const focusPanelOnOpenRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [panelStyle, setPanelStyle] = useState<
    (CSSProperties & { top: number; left: number; side: BoundPopoverSide }) | null
  >(null);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = null;
  }, []);

  const close = useCallback(() => {
    clearCloseTimer();
    focusPanelOnOpenRef.current = false;
    setPinned(false);
    setOpen(false);
  }, [clearCloseTimer]);

  const openNow = useCallback(() => {
    if (restoringFocusRef.current) return;
    clearCloseTimer();
    setOpen(true);
  }, [clearCloseTimer]);

  const pin = useCallback(() => {
    clearCloseTimer();
    setPinned(true);
    setOpen(true);
  }, [clearCloseTimer]);

  const pinAndFocus = useCallback(() => {
    focusPanelOnOpenRef.current = true;
    pin();
  }, [pin]);

  const scheduleClose = useCallback(() => {
    if (pinned) return;
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => setOpen(false), HOVER_CLOSE_MS);
  }, [clearCloseTimer, pinned]);

  const isPopoverOpen = Boolean(analysis) && open;

  const updatePosition = useCallback(() => {
    const anchorEl = triggerWrapRef.current;
    const panelEl = panelRef.current;
    if (!anchorEl || !panelEl) return;
    const anchor = anchorEl.getBoundingClientRect();
    const rect = panelEl.getBoundingClientRect();
    const next = computeBoundPopoverStyle({
      anchor,
      panelWidth: rect.width || panelEl.offsetWidth || DEFAULT_POPOVER_WIDTH_PX,
      panelHeight: panelEl.scrollHeight || rect.height || DEFAULT_POPOVER_HEIGHT_PX,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    });
    setPanelStyle((current) =>
      current &&
      current.top === next.top &&
      current.left === next.left &&
      current.maxHeight === next.maxHeight &&
      current.side === next.side
        ? current
        : next,
    );
  }, []);

  useLayoutEffect(() => {
    if (!isPopoverOpen) {
      setPanelStyle(null);
      return;
    }
    updatePosition();
    let frame = 0;
    const scheduleUpdate = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        updatePosition();
      });
    };
    window.addEventListener('resize', scheduleUpdate, { passive: true });
    window.addEventListener('scroll', scheduleUpdate, { capture: true, passive: true });
    const panelEl = panelRef.current;
    const ro =
      typeof ResizeObserver !== 'undefined' && panelEl
        ? new ResizeObserver(() => scheduleUpdate())
        : null;
    if (ro && panelEl) ro.observe(panelEl);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('scroll', scheduleUpdate, true);
      ro?.disconnect();
    };
  }, [isPopoverOpen, updatePosition]);

  useEffect(() => {
    if (!isPopoverOpen) return;
    const onPointerDown = (event: MouseEvent | PointerEvent | globalThis.MouseEvent) => {
      const target = event.target as Node | null;
      if (
        target &&
        (triggerWrapRef.current?.contains(target) || panelRef.current?.contains(target))
      ) {
        return;
      }
      close();
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [close, isPopoverOpen]);

  useLayoutEffect(() => {
    if (!open || !pinned || !panelStyle || !focusPanelOnOpenRef.current) return;
    const panel = panelRef.current;
    if (!panel) return;
    focusPanelOnOpenRef.current = false;
    panel.focus({ preventScroll: true });
  }, [open, pinned, panelStyle]);

  const onBlur = useCallback(
    (next: EventTarget | null) => {
      if (next instanceof Node && triggerWrapRef.current?.contains(next)) return;
      if (next instanceof Node && panelRef.current?.contains(next)) return;
      scheduleClose();
    },
    [scheduleClose],
  );

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (event.key === 'Escape' && open) {
        event.preventDefault();
        event.stopPropagation();
        close();
        const trigger =
          triggerWrapRef.current?.querySelector<HTMLElement>('button') ?? triggerWrapRef.current;
        if (trigger && document.activeElement !== trigger) {
          restoringFocusRef.current = true;
          trigger.focus({ preventScroll: true });
          restoringFocusRef.current = false;
        }
        return;
      }
      if (
        !hasInteractiveChild &&
        (event.key === 'Enter' || event.key === ' ') &&
        event.target === triggerWrapRef.current
      ) {
        event.preventDefault();
        if (pinned) close();
        else pinAndFocus();
      }
    },
    [close, hasInteractiveChild, open, pinAndFocus, pinned],
  );

  const onClick = useCallback(
    (event: MouseEvent<HTMLLIElement>) => {
      if (hasInteractiveChild) return;
      event.stopPropagation();
      if (pinned) close();
      else pinAndFocus();
    },
    [close, hasInteractiveChild, pinAndFocus, pinned],
  );

  useEffect(() => () => clearCloseTimer(), [clearCloseTimer]);

  if (!analysis) {
    return <li className={className}>{children ?? constraint}</li>;
  }

  return (
    <li
      ref={triggerWrapRef}
      className={cn(className, 'problem-bound-chip nodrag', open && 'problem-bound-chip--open')}
      data-bound-interactive="true"
      data-bound-category={analysis.category}
      {...(!hasInteractiveChild
        ? {
            tabIndex: 0,
            'aria-expanded': open,
            'aria-haspopup': 'dialog' as const,
            ...(open ? { 'aria-controls': panelId } : {}),
          }
        : {})}
      onMouseEnter={openNow}
      onMouseLeave={scheduleClose}
      onFocusCapture={openNow}
      onBlurCapture={(event) => onBlur(event.relatedTarget)}
      onKeyDownCapture={onKeyDown}
      onClick={onClick}
    >
      {children ?? <code>{constraint}</code>}
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            tabIndex={-1}
            aria-label={`Integer limits for ${constraint}`}
            data-side={panelStyle?.side ?? 'right'}
            style={
              panelStyle
                ? {
                    position: panelStyle.position,
                    top: panelStyle.top,
                    left: panelStyle.left,
                    maxHeight: panelStyle.maxHeight,
                  }
                : { position: 'fixed', top: 0, left: 0 }
            }
            className={cn(
              'problem-bound-popover nodrag nowheel fixed z-[400]',
              !panelStyle && 'invisible',
              panelStyle && 'problem-bound-popover--visible',
            )}
            onMouseEnter={openNow}
            onMouseLeave={scheduleClose}
            onClick={(event) => event.stopPropagation()}
            onKeyDownCapture={onKeyDown}
          >
            <ProblemBoundPopoverContent
              analysis={analysis}
              activeLang={activeLang}
              onInteractPin={pin}
            />
          </div>,
          document.body,
        )}
    </li>
  );
}
