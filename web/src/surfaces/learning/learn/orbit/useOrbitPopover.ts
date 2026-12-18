import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';

const PANEL_WIDTH = 420;
const PANEL_MAX_HEIGHT = 620;
const GAP = 10;
const MARGIN = 12;
const MIN_HEIGHT = 240;
/** Below this much room under the trigger, open above if there is more there. */
const MIN_COMFORT = 380;
/** Narrower than this, the discussion is a bottom sheet, not an anchored card. */
const SHEET_BELOW = 640;

type OrbitPopPlacement = 'above' | 'below' | 'sheet';

export type OrbitPopLayout = {
  readonly placement: OrbitPopPlacement;
  readonly style: CSSProperties;
};

/**
 * Where the discussion card goes. It is content-sized up to a cap: a quiet
 * thread is a small card, a busy one scrolls inside. On a phone it docks to the
 * bottom edge at full width, where a thumb can reach the composer.
 */
export function placeOrbitPop(anchor: DOMRect): OrbitPopLayout {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  if (viewportWidth < SHEET_BELOW) {
    const maxHeight = Math.max(MIN_HEIGHT, Math.floor(viewportHeight * 0.86));
    return {
      placement: 'sheet',
      style: { position: 'fixed', left: 0, right: 0, bottom: 0, top: 'auto', maxHeight },
    };
  }
  const width = Math.min(PANEL_WIDTH, viewportWidth - MARGIN * 2);
  // Right-align to the trigger (toolbars sit at the right of their row), but a
  // trigger near the left edge pulls the card with it.
  const left = Math.max(MARGIN, Math.min(anchor.right - width, viewportWidth - width - MARGIN));
  const spaceBelow = viewportHeight - anchor.bottom - GAP - MARGIN;
  const spaceAbove = anchor.top - GAP - MARGIN;
  const placement: OrbitPopPlacement =
    spaceBelow >= MIN_COMFORT || spaceBelow >= spaceAbove ? 'below' : 'above';
  const room = placement === 'below' ? spaceBelow : spaceAbove;
  const maxHeight = Math.max(MIN_HEIGHT, Math.min(PANEL_MAX_HEIGHT, Math.floor(room)));
  const style: CSSProperties =
    placement === 'below'
      ? { position: 'fixed', top: anchor.bottom + GAP, bottom: 'auto', left, width, maxHeight }
      : {
          position: 'fixed',
          top: 'auto',
          bottom: viewportHeight - anchor.top + GAP,
          left,
          width,
          maxHeight,
        };
  return { placement, style };
}

function layoutKey(layout: OrbitPopLayout): string {
  const { style, placement } = layout;
  return `${placement}:${style.top}:${style.bottom}:${style.left}:${style.width}:${style.maxHeight}`;
}

/**
 * Anchor, follow, light-dismiss, and focus trap for the orbit popover.
 * Follows the trigger on a canvas pan so the panel never detaches.
 * Escape is captured so a host overlay does not close with it.
 */
export function useOrbitPopover(open: boolean, onClose: () => void) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<OrbitPopLayout | null>(null);
  const keyRef = useRef('');

  useLayoutEffect(() => {
    if (!open) {
      keyRef.current = '';
      setLayout(null);
      return;
    }
    const isSheetMode = () => window.innerWidth < SHEET_BELOW;
    const apply = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const anchor = isSheetMode()
        ? ({
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            width: 0,
            height: 0,
            x: 0,
            y: 0,
            toJSON: () => ({}),
          } as DOMRect)
        : trigger.getBoundingClientRect();
      const next = placeOrbitPop(anchor);
      const key = layoutKey(next);
      if (key === keyRef.current) return;
      keyRef.current = key;
      setLayout(next);
    };
    apply();
    // Follow canvas pan without a permanent 60 Hz layout loop. Park after a
    // few unchanged frames; active drag/resize/scroll kicks it back.
    let frame = 0;
    let idle = 0;
    const tick = () => {
      if (isSheetMode()) {
        apply();
        frame = 0;
        return;
      }
      const before = keyRef.current;
      apply();
      idle = keyRef.current === before ? idle + 1 : 0;
      if (idle < 8) {
        frame = window.requestAnimationFrame(tick);
        return;
      }
      frame = 0;
    };
    const kick = () => {
      if (isSheetMode()) return;
      idle = 0;
      if (frame !== 0) return;
      frame = window.requestAnimationFrame(tick);
    };
    const onPointerMove = (event: PointerEvent) => {
      // Passive cursor hovering never pans the host canvas; only active drags do.
      if (event.buttons === 0 || isSheetMode()) return;
      kick();
    };
    const onResize = () => {
      apply();
      if (!isSheetMode()) kick();
    };
    if (!isSheetMode()) {
      frame = window.requestAnimationFrame(tick);
    }
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('wheel', kick, { capture: true, passive: true });
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', kick, { capture: true, passive: true });
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('wheel', kick, true);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', kick, true);
    };
  }, [open]);

  // Capture phase: a host dialog that stops pointerdown at its own scrim (the
  // memory room does) would otherwise hide every outside click from us. The
  // phone scrim is not "outside": it closes on its click, so the tap that
  // dismisses the sheet never lands on whatever sits under it.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        panelRef.current?.contains(target) ||
        scrimRef.current?.contains(target)
      ) {
        return;
      }
      onClose();
    };
    window.addEventListener('pointerdown', onPointerDown, { capture: true });
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, { capture: true });
    };
  }, [open, onClose]);

  useFocusTrap(open, panelRef, {
    onEscape: onClose,
    restoreFocusRef: triggerRef,
    // Never the composer: focusing it would raise a phone keyboard on open.
    initialFocusSelector: '[data-orbit-initial-focus]',
  });

  return { triggerRef, panelRef, scrimRef, layout };
}
