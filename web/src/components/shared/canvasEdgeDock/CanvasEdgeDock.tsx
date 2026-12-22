import {
  forwardRef,
  type CSSProperties,
  type HTMLAttributes,
  type PointerEventHandler,
  type ReactNode,
} from 'react';
import { cn } from '@/lib/utils/cn';
import type { DockMode } from './useHoverExpandDock';
import './canvas-edge-dock.css';

export interface CanvasEdgeTriggerPillProps {
  /** Primary icon rendered inside the pill. */
  icon: ReactNode;
  /** Accessible label describing what clicking/hovering opens. */
  label: string;
  /** Optional short vertical label or readout (e.g. timer clock or count). */
  badgeText?: string | undefined;
  /** Show a live green status dot (active collab session or running tool). */
  live?: boolean | undefined;
  /** Show an unread activity indicator dot (red/accent). */
  unread?: boolean | undefined;
  /** Unread/item count chip. */
  unreadCount?: number | undefined;
  /** Reflects whether the dock panel is currently expanded (peek or pinned). */
  expanded: boolean;
  /** Offset flush to the left edge of a peeking dock so clicking pins it cleanly. */
  peekOffset?: number | undefined;
  /** Controlled panel DOM id. */
  controlsId?: string | undefined;
  /** Accent tint CSS variable override. */
  accent?: string | undefined;
  /** Visually highlight while hovered/peeking or receiving a spotlight. */
  spotlit?: boolean | undefined;
  className?: string | undefined;
  onClick: () => void;
  onPointerEnter?: PointerEventHandler<HTMLButtonElement> | undefined;
  onPointerLeave?: PointerEventHandler<HTMLButtonElement> | undefined;
}

/**
 * Flush right-edge pill trigger used by both CanvasStage and IdeaBoardSurface
 * when their side dock is collapsed. Shows live status, active tool/timer
 * readout, or unread activity and expands the dock on mouse hover.
 */
export const CanvasEdgeTriggerPill = forwardRef<HTMLButtonElement, CanvasEdgeTriggerPillProps>(
  function CanvasEdgeTriggerPill(
    {
      icon,
      label,
      badgeText,
      live = false,
      unread = false,
      unreadCount,
      expanded,
      peekOffset,
      controlsId,
      accent,
      spotlit = false,
      className,
      onClick,
      onPointerEnter,
      onPointerLeave,
    },
    ref,
  ) {
    const style =
      accent || peekOffset
        ? ({
            ...(accent ? { ['--dock-accent' as string]: accent } : null),
            ...(peekOffset ? { right: `${peekOffset}px` } : null),
          } as CSSProperties)
        : undefined;
    return (
      <button
        tabIndex={0}
        ref={ref}
        type="button"
        className={cn('canvas-edge-pill nodrag', className)}
        data-live={live || undefined}
        data-peeking={peekOffset ? 'true' : undefined}
        data-unread={unread || undefined}
        data-spotlit={spotlit || undefined}
        style={style}
        aria-label={label}
        aria-expanded={expanded}
        aria-controls={expanded ? controlsId : undefined}
        onClick={onClick}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
      >
        <span className="canvas-edge-pill__icon" aria-hidden>
          {icon}
        </span>
        {badgeText ? <span className="canvas-edge-pill__clock">{badgeText}</span> : null}
        {unreadCount && unreadCount > 0 ? (
          <span className="canvas-edge-pill__count" aria-hidden>
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        ) : unread ? (
          <span className="canvas-edge-pill__unread" aria-hidden />
        ) : null}
        {live ? <span className="canvas-edge-pill__live" aria-hidden /> : null}
      </button>
    );
  },
);

export interface CanvasEdgeDockPanelProps {
  id?: string | undefined;
  mode: Exclude<DockMode, 'collapsed'>;
  width: number;
  label: string;
  accent?: string | undefined;
  className?: string | undefined;
  resizeHandleProps?: HTMLAttributes<HTMLDivElement> | undefined;
  onPointerEnter?: PointerEventHandler<HTMLElement> | undefined;
  onPointerLeave?: PointerEventHandler<HTMLElement> | undefined;
  onBlur?: () => void;
  children: ReactNode;
}

/**
 * Right-edge docked or hover-peek panel container shared by CanvasStage and
 * IdeaBoardSurface. In `peek` mode it floats flush over the canvas edge with
 * zero layout shift; in `pinned` mode it docks into the stage flex layout.
 */
export const CanvasEdgeDockPanel = forwardRef<HTMLElement, CanvasEdgeDockPanelProps>(
  function CanvasEdgeDockPanel(
    {
      id,
      mode,
      width,
      label,
      accent,
      className,
      resizeHandleProps,
      onPointerEnter,
      onPointerLeave,
      onBlur,
      children,
    },
    ref,
  ) {
    const style = {
      width,
      ...(accent ? { ['--dock-accent' as string]: accent } : null),
    } as CSSProperties;

    return (
      <aside
        ref={ref}
        id={id}
        className={cn('canvas-edge-dock nodrag', className)}
        data-dock-mode={mode}
        aria-label={label}
        style={style}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        onBlur={onBlur}
      >
        {resizeHandleProps ? (
          <div
            {...resizeHandleProps}
            className={cn('canvas-edge-dock__resize', resizeHandleProps.className)}
          />
        ) : null}
        {children}
      </aside>
    );
  },
);
