import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { PanelLeftDashedIcon } from 'lucide-react';
import { chromeText } from './chromeTypography';
import { cx } from './cx';
import { focusRing, RADIUS_CTRL } from './typography';
import { useAnchoredPopover } from './useAnchoredPopover';

/**
 * Supabase-inspired 3-mode desktop sidebar behavior:
 * - `'open'`: pinned open in layout flow (pushes page content).
 * - `'closed'`: locked to the compact icon rail (tooltips on hover).
 * - `'expandable'`: reserves only the icon rail in layout flow and floats open
 *   as an overlay on pointer hover or keyboard focus (zero layout shift).
 */
export type SidebarBehavior = 'expandable' | 'open' | 'closed';

export const DEFAULT_SIDEBAR_BEHAVIOR: SidebarBehavior = 'expandable';

export interface SidebarBehaviorOption {
  readonly value: SidebarBehavior;
  readonly label: string;
  readonly description: string;
}

export const SIDEBAR_BEHAVIOR_OPTIONS: readonly SidebarBehaviorOption[] = [
  {
    value: 'open',
    label: 'Expanded',
    description: 'Keep sidebar pinned open beside content',
  },
  {
    value: 'closed',
    label: 'Collapsed',
    description: 'Keep compact icon rail only',
  },
  {
    value: 'expandable',
    label: 'Expand on hover',
    description: 'Compact icon rail that floats open on hover',
  },
] as const;

export function isSidebarBehavior(value: unknown): value is SidebarBehavior {
  return value === 'expandable' || value === 'open' || value === 'closed';
}

export interface UseHoverExpandSidebarOptions {
  /** Persisted user preference. */
  readonly behavior: SidebarBehavior;
  /**
   * When true (mid-density / immersive views or narrow tablet widths),
   * `'open'` is downgraded to `'expandable'` so the sidebar never pin-pushes
   * the page, while `'closed'` stays locked closed.
   */
  readonly autoCollapse?: boolean | undefined;
  /** Keep hover-expanded overlay open while a portalled menu/popover is open inside the rail. */
  readonly lockedOpen?: boolean | undefined;
  /** Hover-intent delay (ms) before opening on pointer enter. Defaults to 120ms. */
  readonly enterDelayMs?: number | undefined;
  /** Grace delay (ms) before collapsing on pointer leave. Defaults to 140ms. */
  readonly leaveDelayMs?: number | undefined;
  /** Disable hover expansion entirely (e.g. inside a mobile modal drawer). */
  readonly disabled?: boolean | undefined;
}

export interface UseHoverExpandSidebarResult {
  readonly effectiveBehavior: SidebarBehavior;
  /** True when the sidebar uses the 48px layout slot and floats open over content. */
  readonly isOverlayMode: boolean;
  /** True when the sidebar is pinned expanded in layout flow. */
  readonly isPinnedOpen: boolean;
  /** True when the sidebar labels/body are currently expanded (pinned OR hover/focus overlay). */
  readonly isExpanded: boolean;
  /** True specifically when floating open as an overlay over main content. */
  readonly isHoverExpanded: boolean;
  /** True when showing the 48px icon rail. */
  readonly isCollapsed: boolean;
  /** Manually expand or collapse the floating overlay (no-op outside overlay mode). */
  readonly setOverlayOpen: (next: boolean) => void;
  /** Collapse the floating overlay immediately (e.g. on Escape). */
  readonly collapseNow: () => void;
  /** Handlers to attach directly to the sidebar `<aside>` element. */
  readonly pointerHandlers: {
    readonly onMouseEnter: () => void;
    readonly onMouseLeave: () => void;
    readonly onFocus: (event: ReactFocusEvent<HTMLElement>) => void;
    readonly onBlur: (event: ReactFocusEvent<HTMLElement>) => void;
    readonly onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => void;
  };
}

/**
 * Shared hover-intent + focus + popover-lock controller for Supabase-style
 * expandable sidebars across the unified platform rail, fallback rail, and Admin Console.
 */
export function useHoverExpandSidebar({
  behavior,
  autoCollapse = false,
  lockedOpen = false,
  enterDelayMs = 120,
  leaveDelayMs = 140,
  disabled = false,
}: UseHoverExpandSidebarOptions): UseHoverExpandSidebarResult {
  const effectiveBehavior: SidebarBehavior =
    autoCollapse && behavior === 'open' ? 'expandable' : behavior;
  const isOverlayMode = !disabled && effectiveBehavior === 'expandable';
  const isPinnedOpen = !disabled && effectiveBehavior === 'open';

  const [hovered, setHovered] = useState(false);
  const [focusedInside, setFocusedInside] = useState(false);
  const hoveringRef = useRef(false);
  const enterTimerRef = useRef<number | null>(null);
  const leaveTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (enterTimerRef.current !== null) {
      window.clearTimeout(enterTimerRef.current);
      enterTimerRef.current = null;
    }
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  // Reset transient overlay state whenever we leave overlay mode.
  useEffect(() => {
    if (!isOverlayMode) {
      clearTimers();
      hoveringRef.current = false;
      setHovered(false);
      setFocusedInside(false);
    }
  }, [isOverlayMode, clearTimers]);

  // Once a locked popover closes, collapse gently if the pointer already left.
  useEffect(() => {
    if (!isOverlayMode || lockedOpen || hoveringRef.current) return;
    if (!hovered) return;
    leaveTimerRef.current = window.setTimeout(() => {
      leaveTimerRef.current = null;
      if (!hoveringRef.current) setHovered(false);
    }, leaveDelayMs);
    return () => {
      if (leaveTimerRef.current !== null) {
        window.clearTimeout(leaveTimerRef.current);
        leaveTimerRef.current = null;
      }
    };
  }, [hovered, isOverlayMode, leaveDelayMs, lockedOpen]);

  const setOverlayOpen = useCallback(
    (next: boolean) => {
      if (!isOverlayMode) return;
      clearTimers();
      setHovered(next);
      if (!next) setFocusedInside(false);
    },
    [clearTimers, isOverlayMode],
  );

  const collapseNow = useCallback(() => {
    clearTimers();
    hoveringRef.current = false;
    setHovered(false);
    setFocusedInside(false);
  }, [clearTimers]);

  const onMouseEnter = useCallback(() => {
    if (!isOverlayMode) return;
    hoveringRef.current = true;
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    if (hovered) return;
    if (enterDelayMs <= 0) {
      setHovered(true);
      return;
    }
    enterTimerRef.current = window.setTimeout(() => {
      enterTimerRef.current = null;
      if (hoveringRef.current) setHovered(true);
    }, enterDelayMs);
  }, [enterDelayMs, hovered, isOverlayMode]);

  const onMouseLeave = useCallback(() => {
    if (!isOverlayMode) return;
    hoveringRef.current = false;
    if (enterTimerRef.current !== null) {
      window.clearTimeout(enterTimerRef.current);
      enterTimerRef.current = null;
    }
    if (lockedOpen) return;
    if (leaveDelayMs <= 0) {
      setHovered(false);
      return;
    }
    leaveTimerRef.current = window.setTimeout(() => {
      leaveTimerRef.current = null;
      if (!hoveringRef.current) setHovered(false);
    }, leaveDelayMs);
  }, [isOverlayMode, leaveDelayMs, lockedOpen]);

  const onFocus = useCallback(
    (event: ReactFocusEvent<HTMLElement>) => {
      if (!isOverlayMode) return;
      // Only expand on keyboard focus (`:focus-visible`), not on mouse click focus.
      const target = event.target;
      if (target instanceof HTMLElement) {
        let keyboardFocus = false;
        try {
          keyboardFocus = target.matches(':focus-visible');
        } catch {
          keyboardFocus = false;
        }
        if (keyboardFocus) setFocusedInside(true);
      }
    },
    [isOverlayMode],
  );

  const onBlur = useCallback(
    (event: ReactFocusEvent<HTMLElement>) => {
      if (!isOverlayMode) return;
      const related = event.relatedTarget;
      if (related instanceof Node && event.currentTarget.contains(related)) return;
      setFocusedInside(false);
    },
    [isOverlayMode],
  );

  const onKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLElement>) => {
      if (!isOverlayMode || event.defaultPrevented) return;
      if (event.key === 'Escape' && (hovered || focusedInside) && !lockedOpen) {
        collapseNow();
      }
    },
    [collapseNow, focusedInside, hovered, isOverlayMode, lockedOpen],
  );

  const isHoverExpanded = isOverlayMode && (hovered || focusedInside || lockedOpen);
  const isExpanded = disabled ? true : isPinnedOpen || isHoverExpanded;
  const isCollapsed = !isExpanded;

  return {
    effectiveBehavior,
    isOverlayMode,
    isPinnedOpen,
    isExpanded,
    isHoverExpanded,
    isCollapsed,
    setOverlayOpen,
    collapseNow,
    pointerHandlers: {
      onMouseEnter,
      onMouseLeave,
      onFocus,
      onBlur,
      onKeyDown,
    },
  };
}

export interface SidebarControlMenuProps {
  /** User's persisted preference. */
  readonly value: SidebarBehavior;
  readonly onChange: (next: SidebarBehavior) => void;
  /** True when the current view suppresses pinning (e.g. mid-density/immersive or narrow tablet). */
  readonly autoCollapsed?: boolean | undefined;
  /** Notifies the parent sidebar whenever the menu opens or closes so hover-expand stays locked. */
  readonly onOpenChange?: ((open: boolean) => void) | undefined;
  /** Optional ref forwarded to the trigger button (for focus handoff). */
  readonly triggerRef?: React.RefObject<HTMLButtonElement | null> | undefined;
  /** Extra classes on the trigger button. */
  readonly className?: string | undefined;
  /** Show compact text label beside the icon when expanded. Defaults to false (Supabase icon-only). */
  readonly showLabel?: boolean | undefined;
}

/**
 * Supabase-inspired bottom sidebar control button (`PanelLeftDashed`) opening an
 * anchored upward radio menu: Expanded / Collapsed / Expand on hover.
 */
export function SidebarControlMenu({
  value,
  onChange,
  autoCollapsed = false,
  onOpenChange,
  triggerRef: externalTriggerRef,
  className,
  showLabel = false,
}: SidebarControlMenuProps) {
  const [open, setOpen] = useState(false);
  const openRef = useRef(false);
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;
  const openedByKeyboardRef = useRef(false);
  const menuId = useId();
  const labelId = useId();
  const internalTriggerRef = useRef<HTMLButtonElement>(null);
  const triggerRef = externalTriggerRef ?? internalTriggerRef;

  const setOpenState = useCallback((next: boolean) => {
    if (openRef.current === next) return;
    openRef.current = next;
    setOpen(next);
    onOpenChangeRef.current?.(next);
  }, []);

  useEffect(
    () => () => {
      if (openRef.current) {
        openRef.current = false;
        onOpenChangeRef.current?.(false);
      }
    },
    [],
  );

  const close = useCallback(
    (restoreFocus = false) => {
      setOpenState(false);
      if (restoreFocus) {
        requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
      }
    },
    [setOpenState, triggerRef],
  );

  const handleCloseFromPopover = useCallback(() => {
    setOpenState(false);
  }, [setOpenState]);

  const { panelRef, panelStyle } = useAnchoredPopover({
    open,
    onClose: handleCloseFromPopover,
    anchorRef: triggerRef,
    placement: 'above',
    align: 'left',
    panelWidth: 204,
    gap: 6,
  });

  // Keyboard-opened menus focus the checked radio item immediately; pointer opens keep focus cleanly on trigger.
  useEffect(() => {
    if (!open || !openedByKeyboardRef.current) return;
    openedByKeyboardRef.current = false;
    const panel = panelRef.current;
    if (!panel) return;
    const checked =
      panel.querySelector<HTMLButtonElement>('[role="menuitemradio"][aria-checked="true"]') ??
      panel.querySelector<HTMLButtonElement>('[role="menuitemradio"]');
    checked?.focus({ preventScroll: true });
  }, [open, panelRef]);

  const toggleOpen = () => {
    setOpenState(!openRef.current);
  };

  const onTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      openedByKeyboardRef.current = true;
      if (!openRef.current) {
        setOpenState(true);
      } else {
        const panel = panelRef.current;
        const first = panel?.querySelector<HTMLButtonElement>('[role="menuitemradio"]');
        first?.focus({ preventScroll: true });
      }
    } else if (event.key === 'Enter' || event.key === ' ') {
      openedByKeyboardRef.current = true;
    }
  };

  const onMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]'),
    );
    if (!items.length) return;
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      items[(index + 1 + items.length) % items.length]?.focus({ preventScroll: true });
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      items[(index - 1 + items.length) % items.length]?.focus({ preventScroll: true });
    } else if (event.key === 'Home') {
      event.preventDefault();
      items[0]?.focus({ preventScroll: true });
    } else if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1]?.focus({ preventScroll: true });
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.key === 'Tab') {
      close(false);
    }
  };

  const selectBehavior = (next: SidebarBehavior) => {
    onChange(next);
    close(false);
  };

  const activeLabel =
    SIDEBAR_BEHAVIOR_OPTIONS.find((opt) => opt.value === value)?.label ?? 'Expand on hover';

  const menu = open ? (
    <div
      ref={panelRef}
      id={menuId}
      role="menu"
      aria-labelledby={labelId}
      onKeyDown={onMenuKeyDown}
      style={{ ...panelStyle, zIndex: 'var(--z-menu, 95)' }}
      className="fixed min-w-[12.75rem] rounded-[var(--card-radius,var(--radius))] bg-overlay p-1 text-ink shadow-floating-panel"
    >
      <div
        id={labelId}
        className={cx(chromeText.xs, 'px-2 py-1.5 font-semibold tracking-tight text-ink3')}
      >
        Sidebar control
      </div>
      <hr aria-hidden="true" className="my-1 border-0 border-t border-edge" />
      <div role="group" aria-label="Sidebar mode" className="flex flex-col gap-0.5">
        {SIDEBAR_BEHAVIOR_OPTIONS.map((option) => {
          const checked = value === option.value;
          const suppressedHere = autoCollapsed && option.value === 'open';
          return (
            <button
              tabIndex={0}
              key={option.value}
              type="button"
              role="menuitemradio"
              aria-checked={checked}
              onClick={() => selectBehavior(option.value)}
              className={cx(
                focusRing,
                RADIUS_CTRL,
                'flex w-full items-center gap-2 px-2 py-1.5 text-start text-[0.8125rem] transition-colors',
                checked
                  ? 'bg-panel2 font-medium text-ink'
                  : 'text-ink2 hover:bg-panel2 hover:text-ink',
              )}
            >
              <span aria-hidden="true" className="grid size-3.5 shrink-0 place-items-center">
                {checked && <span className="size-1.5 rounded-full bg-accent" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate leading-tight">{option.label}</span>
                {suppressedHere && (
                  <span className={cx(chromeText.xs, 'block text-ink3')}>
                    Auto-collapsed on this view
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  ) : null;

  return (
    <>
      <button
        tabIndex={0}
        ref={triggerRef}
        type="button"
        data-sidebar-control=""
        data-erp-rail-toggle=""
        aria-label="Sidebar control"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        title={`Sidebar control (${activeLabel})`}
        onClick={toggleOpen}
        onKeyDown={onTriggerKeyDown}
        className={cx(
          focusRing,
          RADIUS_CTRL,
          'inline-flex h-8 shrink-0 items-center justify-center gap-1.5 text-ink3 transition-colors hover:bg-panel2 hover:text-ink',
          showLabel ? 'px-2' : 'w-8 px-0',
          open && 'bg-panel2 text-ink',
          className,
        )}
      >
        <PanelLeftDashedIcon aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.65} />
        {showLabel && (
          <span className={cx(chromeText.xs, 'truncate font-medium')}>{activeLabel}</span>
        )}
      </button>
      {menu && typeof document !== 'undefined' ? createPortal(menu, document.body) : menu}
    </>
  );
}

export interface SidebarTooltipProps {
  /** Label shown in the floating right-side pill. */
  readonly label: string;
  /** Keyboard shortcut hint: one chord ("⌘K") or a key sequence (`['G', 'H']` reads "G then H"). */
  readonly shortcut?: string | readonly string[] | undefined;
  /** Only active when the sidebar is collapsed to its icon rail. */
  readonly enabled: boolean;
  /**
   * Also show the tooltip on an expanded sidebar after this hover delay (ms), to teach a
   * shortcut without flashing while the pointer skims the list. Keyboard focus never shows it.
   */
  readonly expandedDelayMs?: number | undefined;
  readonly children: ReactNode;
}

/**
 * Instant right-side tooltip for icon-only sidebar items (Supabase style).
 * Portalled to `document.body` so sidebar scroll clipping never hides it,
 * dismissible with Escape (WCAG 1.4.13), and renders zero overhead when expanded.
 */
export function SidebarTooltip({
  label,
  shortcut,
  enabled,
  expandedDelayMs,
  children,
}: SidebarTooltipProps) {
  const [open, setOpen] = useState(false);
  const delayRef = useRef<number | null>(null);
  const delayed = !enabled && expandedDelayMs !== undefined;
  const active = enabled || delayed;
  const keys = typeof shortcut === 'string' ? [shortcut] : (shortcut ?? []);
  const [coords, setCoords] = useState<{ top: number; left?: number; right?: number } | null>(null);
  const wrapRef = useRef<HTMLSpanElement>(null);

  const measure = useCallback(() => {
    const wrap = wrapRef.current;
    // Expanded, the wrapper is `display: contents` and has no box of its own.
    const el = enabled ? wrap : wrap?.firstElementChild;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const top = Math.max(8, Math.min(window.innerHeight - 36, rect.top + rect.height / 2));
    const isRtl = getComputedStyle(el).direction === 'rtl';
    if (isRtl) {
      const right = Math.max(8, window.innerWidth - rect.left + 8);
      setCoords({ top, right });
    } else {
      const left = Math.min(window.innerWidth - 16, rect.right + 8);
      setCoords({ top, left });
    }
  }, [enabled]);

  const cancelDelay = useCallback(() => {
    if (delayRef.current === null) return;
    window.clearTimeout(delayRef.current);
    delayRef.current = null;
  }, []);

  // Expanding or collapsing the sidebar moves the trigger, so the tooltip starts over.
  useEffect(
    () => () => {
      cancelDelay();
      setOpen(false);
    },
    [cancelDelay, enabled],
  );

  useLayoutEffect(() => {
    if (!open || !active) return;
    measure();
  }, [active, measure, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const handleEnter = () => {
    measure();
    setOpen(true);
  };
  const handleDelayedEnter = () => {
    cancelDelay();
    delayRef.current = window.setTimeout(() => {
      delayRef.current = null;
      handleEnter();
    }, expandedDelayMs);
  };
  const handleLeave = () => {
    cancelDelay();
    setOpen(false);
  };

  const tip =
    active && open && coords ? (
      <span
        role="tooltip"
        style={{
          top: coords.top,
          ...(coords.right !== undefined ? { right: coords.right } : { left: coords.left }),
          transform: 'translateY(-50%)',
          zIndex: 'var(--z-menu, 95)',
        }}
        className="pointer-events-none fixed inline-flex items-center gap-1.5 whitespace-nowrap rounded-[var(--radius)] bg-overlay px-2 py-1.5 text-xs font-medium text-ink shadow-floating-panel"
      >
        <span>{label}</span>
        {keys.map((key, index) => (
          <Fragment key={`${index}:${key}`}>
            {index > 0 && <span className="text-[12px] font-normal text-ink3">then</span>}
            <kbd className="rounded border border-edge bg-panel2 px-1 py-px font-mono text-[12px] text-ink3">
              {key}
            </kbd>
          </Fragment>
        ))}
      </span>
    ) : null;

  // Keep a stable wrapper element across enabled flips (`contents` when expanded)
  // so expanding/collapsing the rail never unmounts the focused trigger inside.
  return (
    <span
      ref={wrapRef}
      className={enabled ? 'flex w-full justify-center' : 'contents'}
      onMouseEnter={enabled ? handleEnter : delayed ? handleDelayedEnter : undefined}
      onMouseLeave={active ? handleLeave : undefined}
      onMouseDown={delayed ? handleLeave : undefined}
      onFocus={enabled ? handleEnter : undefined}
      onBlur={enabled ? handleLeave : undefined}
    >
      {children}
      {tip && typeof document !== 'undefined' ? createPortal(tip, document.body) : tip}
    </span>
  );
}
