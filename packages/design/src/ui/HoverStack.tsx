import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from './cn';
import { TONE_CHIP, type UiTone } from './tone';
import { focusRing } from './typography';

export interface HoverStackItem {
  readonly id: string;
  readonly label: string;
  /** Compact label when collapsed in the stack (defaults to `label`). */
  readonly shortLabel?: string | undefined;
  readonly tone?: UiTone | undefined;
  /** Optional CSS color swatch dot rendered inside the chip (e.g. garment color). */
  readonly swatch?: string | undefined;
  readonly meta?: string | undefined;
  readonly icon?: ReactNode;
  readonly onClick?: (() => void) | undefined;
}

export interface HoverStackProps {
  readonly items: readonly HoverStackItem[];
  /** Accessible group name (e.g. "Assigned roles", "Product variants"). */
  readonly label: string;
  /** Maximum pills visible before collapsing the rest into a `+N` stack badge. */
  readonly maxCollapsed?: number | undefined;
  /** Optional title shown at the top of the hover-expanded popover tray. */
  readonly trayTitle?: string | undefined;
  /** Align the expanded popover tray to the start or end edge. */
  readonly align?: 'start' | 'end' | undefined;
  /** Fallback text when `items` is empty. */
  readonly empty?: ReactNode;
  readonly className?: string | undefined;
}

const PILL_TONE: Record<UiTone, string> = {
  default: 'border-edge bg-panel2 text-ink2',
  accent: TONE_CHIP.accent,
  good: TONE_CHIP.good,
  warn: TONE_CHIP.warn,
  bad: TONE_CHIP.bad,
  muted: 'border-edge bg-panel text-ink3',
};

function StackChip({
  item,
  compact,
  stacked,
  interactive,
}: {
  readonly item: HoverStackItem;
  readonly compact: boolean;
  readonly stacked: boolean;
  readonly interactive: boolean;
}) {
  const tone = item.tone ?? 'default';
  const text = compact && item.shortLabel ? item.shortLabel : item.label;
  const cls = cn(
    'inline-flex max-w-[11rem] items-center gap-1.5 rounded-full border px-2 py-0.5 text-[12px] font-medium leading-tight whitespace-nowrap ring-2 ring-panel',
    'transition-[margin,transform,box-shadow] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none',
    PILL_TONE[tone],
    stacked && '-ms-1.5 group-hover/hstack:ms-0 group-focus-within/hstack:ms-0',
    interactive && focusRing,
    interactive && 'cursor-pointer hover:brightness-95 active:scale-[0.97]',
  );

  const inner = (
    <>
      {item.swatch ? (
        <span
          aria-hidden="true"
          className="size-2 shrink-0 rounded-full border border-ink/20"
          style={{ backgroundColor: item.swatch }}
        />
      ) : item.icon ? (
        <span aria-hidden="true" className="shrink-0">
          {item.icon}
        </span>
      ) : null}
      <span className="truncate">{text}</span>
      {!compact && item.meta ? (
        <span className="shrink-0 font-mono text-[12px] opacity-75 tabular-nums">{item.meta}</span>
      ) : null}
    </>
  );

  if (interactive && item.onClick) {
    return (
      <button tabIndex={0} type="button" onClick={item.onClick} className={cls}>
        {inner}
      </button>
    );
  }
  return <span className={cls}>{inner}</span>;
}

interface TrayPos {
  readonly top: number;
  readonly left?: number;
  readonly right?: number;
  readonly above: boolean;
}

/**
 * Compact stacked pill group for similar items (roles, variants, colors, tags,
 * related shortcuts). Stays dense by default and fans out smoothly on hover,
 * keyboard focus-within, or tap—revealing overflow items in a portaled
 * hover-bridged tray that never clips inside table cells or scroll containers.
 */
export function HoverStack({
  items,
  label,
  maxCollapsed = 3,
  trayTitle,
  align = 'start',
  empty = null,
  className,
}: HoverStackProps) {
  const trayId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [hovered, setHovered] = useState(false);
  const [pinnedOpen, setPinnedOpen] = useState(false);
  const [pos, setPos] = useState<TrayPos | null>(null);

  const open = hovered || pinnedOpen;

  const clearCloseTimer = useCallback(() => {
    if (closeTimer.current !== null) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }, []);

  const updatePosition = useCallback(() => {
    const el = rootRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const above = window.innerHeight - rect.bottom < 160 && rect.top > 160;
    const top = above ? rect.top - 6 : rect.bottom + 6;
    if (align === 'end') {
      setPos({ top, right: Math.max(8, window.innerWidth - rect.right), above });
    } else {
      setPos({ top, left: Math.max(8, Math.min(rect.left, window.innerWidth - 220)), above });
    }
  }, [align]);

  useEffect(() => clearCloseTimer, [clearCloseTimer]);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const onMove = () => updatePosition();
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    return () => {
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
    };
  }, [open, updatePosition]);

  if (items.length === 0) return empty;

  const visible = items.slice(0, maxCollapsed);
  const overflowCount = Math.max(0, items.length - visible.length);
  const hasTray = overflowCount > 0 || items.some((i) => Boolean(i.meta || i.shortLabel));

  const openHover = () => {
    clearCloseTimer();
    if (hasTray) {
      updatePosition();
      setHovered(true);
    }
  };

  const scheduleClose = () => {
    clearCloseTimer();
    closeTimer.current = setTimeout(() => {
      setHovered(false);
      setPinnedOpen(false);
    }, 110);
  };

  const trayContent = hasTray && open && pos && typeof document !== 'undefined' ? (
    createPortal(
      <div
        id={trayId}
        role="region"
        aria-label={trayTitle ?? label}
        onMouseEnter={openHover}
        onMouseLeave={scheduleClose}
        style={{
          position: 'fixed',
          top: pos.top,
          ...(pos.left !== undefined ? { left: pos.left } : {}),
          ...(pos.right !== undefined ? { right: pos.right } : {}),
          transform: pos.above ? 'translateY(-100%)' : undefined,
        }}
        className="z-[90] animate-in fade-in-0 zoom-in-95 duration-150 motion-reduce:animate-none"
      >
        <div className="min-w-[13rem] max-w-[22rem] rounded-[var(--radius)] border border-edge bg-panel p-2 shadow-lg">
          <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-edge/60 pb-1">
            <span className="text-[12px] font-semibold text-ink">{trayTitle ?? label}</span>
            <span className="font-mono text-[12px] text-ink3 tabular-nums">{items.length}</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {items.map((item) => (
              <StackChip
                key={item.id}
                item={item}
                compact={false}
                stacked={false}
                interactive={Boolean(item.onClick)}
              />
            ))}
          </div>
        </div>
      </div>,
      document.body,
    )
  ) : null;

  return (
    <div
      ref={rootRef}
      role="group"
      aria-label={label}
      data-slot="hover-stack"
      data-expanded={open ? 'true' : undefined}
      onMouseEnter={openHover}
      onMouseLeave={scheduleClose}
      onFocus={openHover}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setHovered(false);
          setPinnedOpen(false);
        }
      }}
      className={cn(
        'group/hstack relative inline-flex max-w-full items-center align-middle',
        className,
      )}
    >
      <div className="inline-flex items-center gap-0.5 transition-[gap] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] group-hover/hstack:gap-1 group-focus-within/hstack:gap-1 motion-reduce:transition-none">
        {visible.map((item, idx) => (
          <StackChip
            key={item.id}
            item={item}
            compact
            stacked={idx > 0}
            interactive={Boolean(item.onClick && !hasTray)}
          />
        ))}
        {overflowCount > 0 ? (
          <button
            tabIndex={0}
            type="button"
            aria-expanded={open}
            aria-controls={trayId}
            aria-label={`Show all ${items.length} ${label.toLowerCase()}`}
            onClick={(event) => {
              event.stopPropagation();
              updatePosition();
              setPinnedOpen((prev) => !prev);
            }}
            className={cn(
              focusRing,
              '-ms-1.5 inline-flex items-center rounded-full border border-border-default bg-panel2 px-2 py-0.5 font-mono text-[12px] font-semibold leading-tight text-ink2 tabular-nums ring-2 ring-panel',
              'transition-[margin,background-color,color,transform] duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none',
              'group-hover/hstack:ms-0 group-focus-within/hstack:ms-0 hover:border-border-brand hover:bg-accent/12 hover:text-ink active:scale-[0.97]',
            )}
          >
            +{overflowCount}
          </button>
        ) : null}
      </div>
      {trayContent}
    </div>
  );
}
