import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';

export const DOCK_HOVER_OPEN_MS = 140;
export const DOCK_HOVER_CLOSE_MS = 260;

export type DockMode = 'collapsed' | 'peek' | 'pinned';

export interface UseHoverExpandDockOptions {
  /** Controlled pinned state. */
  pinned: boolean;
  /** Change the pinned state (click on trigger, pin button, Cmd+], touch tap). */
  setPinned: (next: boolean) => void;
  /** Ref to the trigger pill button (used for focus restoration and hover tracking). */
  triggerRef: RefObject<HTMLButtonElement | null>;
  /** Ref to the expanded dock panel (used for focus/popover keep-open guards). */
  panelRef: RefObject<HTMLElement | null>;
  /** Disable hover-to-peek (e.g. while presenting or hidden). */
  hoverEnabled?: boolean;
  /** Keep peek open while dragging/resizing. */
  busyRef?: RefObject<boolean>;
  /** Optional callback fired when Escape dismisses a pinned panel. */
  onEscapePinned?: () => void;
}

function panelHasKeepOpenControl(panel: HTMLElement | null): boolean {
  if (!panel) return false;
  if (panel.querySelector('[aria-expanded="true"], [data-dock-keep-open="true"]')) return true;
  const active = document.activeElement;
  return Boolean(active instanceof Node && panel.contains(active) && active !== document.body);
}

/**
 * Shared collapse-to-pill + hover-to-peek + click-to-pin controller for
 * canvas-edge docks.
 *
 * - Mouse pointers hovering the trigger pill smoothly peek the panel open after
 *   a 140ms dwell and keep it open across the hover bridge into the panel.
 * - Leaving both trigger and panel closes the peek after a 260ms grace period
 *   unless focus is inside, a menu/dialog is expanded, or a resize drag is active.
 * - Touch and pen taps bypass hover and toggle `pinned` directly.
 * - Escape closes a peek immediately (returning focus to the trigger pill).
 */
export function useHoverExpandDock({
  pinned,
  setPinned,
  triggerRef,
  panelRef,
  hoverEnabled = true,
  busyRef,
  onEscapePinned,
}: UseHoverExpandDockOptions) {
  const [peeking, setPeeking] = useState(false);
  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointerInsideRef = useRef(false);
  const pinnedRef = useRef(pinned);
  pinnedRef.current = pinned;
  const peekingRef = useRef(peeking);
  peekingRef.current = peeking;

  const clearTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  // If the dock gets pinned or hover is turned off, clear any transient peek.
  useEffect(() => {
    if (pinned || !hoverEnabled) {
      clearTimers();
      setPeeking(false);
    }
  }, [pinned, hoverEnabled, clearTimers]);

  const scheduleClose = useCallback(() => {
    if (closeTimerRef.current !== null) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      if (pinnedRef.current || pointerInsideRef.current) return;
      if (busyRef?.current) return;
      if (panelHasKeepOpenControl(panelRef.current)) return;
      setPeeking(false);
    }, DOCK_HOVER_CLOSE_MS);
  }, [busyRef, panelRef]);

  const onHoverEnter = useCallback(
    (event: ReactPointerEvent) => {
      if (!hoverEnabled || event.pointerType !== 'mouse') return;
      pointerInsideRef.current = true;
      if (closeTimerRef.current !== null) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      if (pinnedRef.current || peekingRef.current) return;
      if (openTimerRef.current !== null) clearTimeout(openTimerRef.current);
      openTimerRef.current = setTimeout(() => {
        openTimerRef.current = null;
        if (!pinnedRef.current && pointerInsideRef.current) setPeeking(true);
      }, DOCK_HOVER_OPEN_MS);
    },
    [hoverEnabled],
  );

  const onHoverLeave = useCallback(
    (event: ReactPointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      pointerInsideRef.current = false;
      if (openTimerRef.current !== null) {
        clearTimeout(openTimerRef.current);
        openTimerRef.current = null;
      }
      if (pinnedRef.current) return;
      scheduleClose();
    },
    [scheduleClose],
  );

  const onPanelFocusOut = useCallback(() => {
    if (pinnedRef.current || !peekingRef.current) return;
    // Wait a tick so document.activeElement settles on the newly focused element.
    requestAnimationFrame(() => {
      if (
        !pinnedRef.current &&
        !pointerInsideRef.current &&
        !panelHasKeepOpenControl(panelRef.current)
      ) {
        scheduleClose();
      }
    });
  }, [panelRef, scheduleClose]);

  const onTriggerClick = useCallback(() => {
    clearTimers();
    if (pinnedRef.current) {
      setPinned(false);
      setPeeking(false);
    } else {
      setPeeking(false);
      setPinned(true);
    }
  }, [clearTimers, setPinned]);

  const dismissPeek = useCallback(
    (restoreFocus = false) => {
      clearTimers();
      setPeeking(false);
      if (restoreFocus) {
        requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
      }
    },
    [clearTimers, triggerRef],
  );

  const pinFromPeek = useCallback(() => {
    clearTimers();
    setPeeking(false);
    setPinned(true);
  }, [clearTimers, setPinned]);

  // Escape closes a hover peek (and optionally a pinned dock) cleanly.
  useEffect(() => {
    if (!peeking && !(pinned && onEscapePinned)) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (peekingRef.current) {
        event.preventDefault();
        dismissPeek(true);
        return;
      }
      if (
        pinnedRef.current &&
        onEscapePinned &&
        panelRef.current?.contains(document.activeElement)
      ) {
        event.preventDefault();
        onEscapePinned();
        requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [peeking, pinned, onEscapePinned, dismissPeek, panelRef, triggerRef]);

  const mode: DockMode = pinned ? 'pinned' : peeking ? 'peek' : 'collapsed';

  return {
    mode,
    isOpen: mode !== 'collapsed',
    peeking,
    pinned,
    onHoverEnter,
    onHoverLeave,
    onPanelFocusOut,
    onTriggerClick,
    dismissPeek,
    pinFromPeek,
    scheduleClose,
  };
}

export interface UseDockResizeOptions {
  width: number;
  min: number;
  max: number;
  step?: number;
  onWidthChange: (next: number) => void;
  onWidthCommit?: (next: number) => void;
}

/**
 * Drag & keyboard resizer for a right-edge canvas dock. Cleans up window
 * listeners if the dock unmounts mid-drag and tracks `resizingRef` so hover
 * peek never collapses while resizing.
 */
export function useDockResize({
  width,
  min,
  max,
  step = 24,
  onWidthChange,
  onWidthCommit,
}: UseDockResizeOptions) {
  const resizingRef = useRef(false);
  const cleanupRef = useRef<(() => void) | null>(null);
  const latestRef = useRef({ width, min, max, onWidthChange, onWidthCommit });
  latestRef.current = { width, min, max, onWidthChange, onWidthCommit };

  useEffect(() => () => cleanupRef.current?.(), []);

  const clamp = (value: number) =>
    Math.round(Math.max(latestRef.current.min, Math.min(latestRef.current.max, value)));

  const onResizePointerDown = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startWidth = latestRef.current.width;
    let last = startWidth;
    resizingRef.current = true;
    document.body.classList.add('canvas-edge-dock-resizing');

    const handleMove = (moveEvent: PointerEvent) => {
      // Right-edge dock: dragging left increases width.
      const next = clamp(startWidth + (startX - moveEvent.clientX));
      if (next !== last) {
        last = next;
        latestRef.current.onWidthChange(next);
      }
    };

    const stop = () => {
      resizingRef.current = false;
      document.body.classList.remove('canvas-edge-dock-resizing');
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      cleanupRef.current = null;
      latestRef.current.onWidthCommit?.(last);
    };

    cleanupRef.current?.();
    cleanupRef.current = stop;
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  }, []);

  const onResizeKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLElement>) => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        const next = clamp(latestRef.current.width + step);
        latestRef.current.onWidthChange(next);
        latestRef.current.onWidthCommit?.(next);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        const next = clamp(latestRef.current.width - step);
        latestRef.current.onWidthChange(next);
        latestRef.current.onWidthCommit?.(next);
      } else if (event.key === 'Home') {
        event.preventDefault();
        latestRef.current.onWidthChange(latestRef.current.min);
        latestRef.current.onWidthCommit?.(latestRef.current.min);
      } else if (event.key === 'End') {
        event.preventDefault();
        latestRef.current.onWidthChange(latestRef.current.max);
        latestRef.current.onWidthCommit?.(latestRef.current.max);
      }
    },
    [step],
  );

  return {
    resizingRef,
    resizeHandleProps: {
      role: 'separator' as const,
      'aria-orientation': 'vertical' as const,
      'aria-label': 'Resize panel',
      'aria-valuemin': min,
      'aria-valuemax': max,
      'aria-valuenow': Math.round(width),
      tabIndex: 0,
      onPointerDown: onResizePointerDown,
      onKeyDown: onResizeKeyDown,
    },
  };
}
