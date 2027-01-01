import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  AlignStartVerticalIcon,
  AlignCenterVerticalIcon,
  AlignEndVerticalIcon,
  AlignStartHorizontalIcon,
  AlignCenterHorizontalIcon,
  AlignEndHorizontalIcon,
  AlignHorizontalDistributeCenterIcon,
  AlignVerticalDistributeCenterIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { createAnimationFrameScheduler } from '@/lib/performance/animationFrameScheduler';
import { CHROME_BTN } from '../../../../shell/chromeMetrics';
import { RADIUS_SHELL } from '@/components/shared/nodeui';
import type { AlignKind } from '../layout/align';
import type { CanvasToolsProps } from '@/store/workspace';

export type { CanvasToolsProps };

const HUD_BTN =
  'grid place-items-center rounded-[calc(var(--radius)-2px)] transition-[background-color,color,box-shadow,transform] active:scale-95 disabled:opacity-30 motion-reduce:active:scale-100';

export function HudBtn({
  onClick,
  title,
  active,
  disabled,
  tone,
  nodrag,
  variant = 'soft',
  children,
}: {
  onClick: () => void;
  title: string;
  active?: boolean;
  disabled?: boolean;
  tone?: 'play';
  nodrag?: boolean;
  /** `soft` = accent bg tint (sidebar tools); `solid` = filled accent (transport / canvas HUD). */
  variant?: 'soft' | 'solid';
  children: ReactNode;
}) {
  return (
    <Tooltip label={title}>
      <button
        tabIndex={disabled ? -1 : 0}
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={title}
        aria-pressed={active}
        className={cn(
          HUD_BTN,
          CHROME_BTN,
          'hud-btn',
          '[&_svg]:size-2.5',
          nodrag && 'nodrag',
          variant === 'solid' ? 'hud-btn--solid' : 'hud-btn--soft',
          active && 'hud-btn--active',
          tone === 'play' && 'hud-btn--play',
          tone === 'play' && active && 'bg-good text-[var(--accent-contrast)]',
          tone === 'play' && !active && 'text-ink2 hover:bg-panel2 hover:text-ink',
          !tone && variant === 'solid' && active && 'bg-accent text-[var(--accent-contrast)]',
          !tone && variant === 'solid' && !active && 'text-ink2 hover:bg-panel2 hover:text-ink',
          !tone && variant === 'soft' && active && 'bg-accentbg text-accent',
          !tone &&
            variant === 'soft' &&
            !active &&
            'text-ink2 enabled:hover:bg-panel2 enabled:hover:text-ink',
        )}
      >
        {children}
      </button>
    </Tooltip>
  );
}

const ALIGN_BTNS: { kind: AlignKind; title: string; icon: ReactNode }[] = [
  { kind: 'left', title: 'Align left', icon: <AlignStartVerticalIcon /> },
  { kind: 'hcenter', title: 'Align horizontal centers', icon: <AlignCenterVerticalIcon /> },
  { kind: 'right', title: 'Align right', icon: <AlignEndVerticalIcon /> },
  { kind: 'top', title: 'Align top', icon: <AlignStartHorizontalIcon /> },
  { kind: 'vmiddle', title: 'Align vertical centers', icon: <AlignCenterHorizontalIcon /> },
  { kind: 'bottom', title: 'Align bottom', icon: <AlignEndHorizontalIcon /> },
];

const POP_BTN =
  'grid min-h-9 w-full place-items-center rounded-md text-ink2 transition-colors hover:bg-panel2 hover:text-ink focus-visible:bg-accentbg focus-visible:outline-accent pointer-coarse:min-h-11 [&_svg]:size-4';

export function AlignDropdown({
  selCount,
  onAlign,
  onDistribute,
  triggerClassName,
}: Pick<CanvasToolsProps, 'selCount' | 'onAlign' | 'onDistribute'> & {
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);

  const { panelRef, pos, panelStyle } = useAnchoredPopover({
    open,
    onClose: close,
    align: 'right',
    panelWidth: 192,
    anchorRef: triggerRef,
    gap: 4,
  });
  useFocusTrap(open && pos !== null, panelRef, {
    onEscape: close,
    restoreFocusRef: triggerRef,
  });

  const pickAlign = (kind: AlignKind) => {
    onAlign(kind);
    setOpen(false);
  };

  const pickDistribute = (dir: 'h' | 'v') => {
    onDistribute(dir);
    setOpen(false);
  };

  const trigger = triggerClassName ? (
    <Tooltip label="Align and distribute">
      <button
        tabIndex={0}
        ref={triggerRef}
        type="button"
        aria-label="Align and distribute"
        aria-haspopup="dialog"
        aria-controls={open ? panelId : undefined}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          triggerClassName,
          open && 'canvas-toolbar__button--active bg-accentbg text-accent',
        )}
      >
        <AlignHorizontalDistributeCenterIcon className="h-4 w-4" />
      </button>
    </Tooltip>
  ) : (
    <Tooltip label="Align and distribute">
      <button
        tabIndex={0}
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Align and distribute"
        aria-haspopup="dialog"
        aria-controls={open ? panelId : undefined}
        aria-expanded={open}
        className={cn(
          HUD_BTN,
          CHROME_BTN,
          'hud-btn hud-btn--soft [&_svg]:size-2.5',
          open && 'hud-btn--active bg-accentbg text-accent',
          !open && 'text-ink2 enabled:hover:bg-panel2 enabled:hover:text-ink',
        )}
      >
        <AlignHorizontalDistributeCenterIcon />
      </button>
    </Tooltip>
  );

  return (
    <div className="align-dropdown relative">
      {trigger}
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-label="Align and distribute"
            style={panelStyle}
            className={cn(
              'align-dropdown__panel fixed z-[80] max-h-[min(24rem,70dvh)] w-48 max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain border border-edge bg-panel p-1 shadow-[var(--shadow-lg)]',
              RADIUS_SHELL,
              !pos && 'invisible',
            )}
          >
            <div className="flex items-center justify-between gap-2 px-2 py-1.5 text-xs font-medium text-ink2">
              Align
              <span className="font-normal tabular-nums text-ink3">{selCount} selected</span>
            </div>
            <div className="align-dropdown__grid grid grid-cols-3 gap-0.5">
              {ALIGN_BTNS.map((b) => (
                <Tooltip key={b.kind} label={b.title}>
                  <button
                    tabIndex={0}
                    type="button"
                    aria-label={b.title}
                    onClick={() => pickAlign(b.kind)}
                    className={cn(POP_BTN, 'align-dropdown__button')}
                  >
                    {b.icon}
                  </button>
                </Tooltip>
              ))}
            </div>
            {selCount >= 3 && (
              <>
                <div className="align-dropdown__divider mt-1 border-t border-edge px-2 py-1.5 text-xs font-medium text-ink2">
                  Distribute
                </div>
                <div className="align-dropdown__grid align-dropdown__grid--distribute grid grid-cols-2 gap-0.5">
                  <Tooltip label="Distribute horizontally">
                    <button
                      tabIndex={0}
                      type="button"
                      aria-label="Distribute horizontally"
                      onClick={() => pickDistribute('h')}
                      className={cn(POP_BTN, 'align-dropdown__button')}
                    >
                      <AlignHorizontalDistributeCenterIcon />
                    </button>
                  </Tooltip>
                  <Tooltip label="Distribute vertically">
                    <button
                      tabIndex={0}
                      type="button"
                      aria-label="Distribute vertically"
                      onClick={() => pickDistribute('v')}
                      className={cn(POP_BTN, 'align-dropdown__button')}
                    >
                      <AlignVerticalDistributeCenterIcon />
                    </button>
                  </Tooltip>
                </div>
              </>
            )}
            <button
              tabIndex={0}
              type="button"
              className="mt-1 min-h-9 w-full rounded-md border border-edge text-sm text-ink2 hover:bg-panel2 focus-visible:outline-accent pointer-coarse:min-h-11"
              onClick={close}
            >
              Close
            </button>
          </div>,
          document.body,
        )}
    </div>
  );
}

/** Presentation-mode laser pointer (#148): a glowing dot that follows the cursor. */
export function LaserPointer({ host }: { host: React.RefObject<HTMLElement | null> }) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const hideTimer = useRef<number | null>(null);
  const clientRef = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    // Both the host measurement and the commit are coalesced into one frame:
    // reading `getBoundingClientRect` straight out of `pointermove` forced a
    // synchronous layout flush on every event, and the dot can only paint once
    // per frame anyway.
    const frame = createAnimationFrameScheduler(() => {
      const point = clientRef.current;
      if (!point) return;
      const r = el.getBoundingClientRect();
      setPos({ x: point.x - r.left, y: point.y - r.top });
    });
    const move = (e: PointerEvent) => {
      clientRef.current = { x: e.clientX, y: e.clientY };
      frame.schedule();
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
      hideTimer.current = window.setTimeout(() => setPos(null), 1600);
    };
    el.addEventListener('pointermove', move);
    return () => {
      el.removeEventListener('pointermove', move);
      frame.cancel();
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
    };
  }, [host]);
  if (!pos) return null;
  return (
    <div
      className="laser-pointer pointer-events-none absolute z-40 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full"
      style={{
        left: pos.x,
        top: pos.y,
        background:
          'radial-gradient(circle, rgba(255,60,60,0.95) 0%, rgba(255,60,60,0.4) 45%, transparent 70%)',
        boxShadow: '0 0 12px 4px rgba(255,60,60,0.45)',
      }}
    />
  );
}

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  danger?: boolean;
}

/** A right-click context menu rendered at screen coordinates. */
export function ContextMenu({
  x,
  y,
  items,
  onClose,
}: {
  x: number;
  y: number;
  items: MenuItem[];
  onClose: () => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  // A menu that never took focus was unreachable from the keyboard: arrows
  // and Enter kept driving the board underneath it.
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    menuRef.current
      ?.querySelector<HTMLElement>('[role="menuitem"]')
      ?.focus({ preventScroll: true });
    return () => {
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  const onMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      onClose();
      return;
    }
    const rows = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    if (!rows.length) return;
    const current = rows.indexOf(document.activeElement as HTMLElement);
    const next =
      e.key === 'ArrowDown'
        ? (current + 1) % rows.length
        : e.key === 'ArrowUp'
          ? current <= 0
            ? rows.length - 1
            : current - 1
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? rows.length - 1
              : null;
    if (next == null) return;
    e.preventDefault();
    rows[next]?.focus();
  };
  return (
    <div
      className="context-menu-layer absolute inset-0 z-[var(--z-popover)]"
      onClick={onClose}
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        ref={menuRef}
        role="menu"
        onKeyDown={onMenuKeyDown}
        className="context-menu absolute min-w-[168px] overflow-hidden rounded-[var(--radius)] border border-edge bg-panel py-0.5 shadow-[var(--shadow-xl)]"
        style={{ left: x, top: y }}
        onClick={(e) => e.stopPropagation()}
      >
        {items.map((it, i) => (
          <button
            tabIndex={0}
            key={i}
            type="button"
            role="menuitem"
            onClick={() => {
              it.onClick();
              onClose();
            }}
            className={cn(
              'flex w-full items-center gap-1.5 px-2.5 py-1 text-left transition-colors hover:bg-panel2',
              'context-menu__item',
              it.danger ? 'text-bad' : 'text-ink2 hover:text-ink',
            )}
          >
            {it.icon && (
              <span className="context-menu__icon grid h-4 w-4 place-items-center text-ink3">
                {it.icon}
              </span>
            )}
            {it.label}
          </button>
        ))}
      </div>
    </div>
  );
}
