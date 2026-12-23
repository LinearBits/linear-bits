import { useEffect } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { SPINE_ORDER, spineNodeId } from '@/lib/canvas/studioTabs';
import { getStudioSpineApi } from '@/store/study/studioSpineStore';
import { isEditableTarget } from '@/lib/utils/keyboard';
import { isDojoDialogOpen } from '@/store/dojo/dojoDialogStore';

/**
 * A modal over the studio (doodle explainer, quiz sheet, Game Dojo) and the
 * composite widgets that rove with ↑ / ↓ keep those keys; stepping the stage
 * then changed the page under the dialog and swallowed its scroll.
 */
const MODAL_SELECTOR = '[aria-modal="true"]';
const COMPOSITE_SELECTOR =
  '[role="menu"], [role="menubar"], [role="listbox"], [role="radiogroup"], [role="tablist"], [role="tree"], [role="grid"], [role="slider"]';

/**
 * True when a scroller the arrow would move, from `from` outward, still has room
 * that way. ↑ / ↓ scroll first; the stage only steps once that edge is reached.
 */
function canScrollFurther(from: Element | null, step: number): boolean {
  for (let el = from; el; el = el.parentElement) {
    if (el.scrollHeight - el.clientHeight < 1) continue;
    const { overflowY } = getComputedStyle(el);
    if (el !== document.scrollingElement && overflowY !== 'auto' && overflowY !== 'scroll') {
      continue;
    }
    if (step > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0) {
      return true;
    }
  }
  return false;
}

/**
 * ↑ / ↓ step through the present learning stages — masthead / float timeline
 * and stage footers (Understand · Run · Quiz). Problem paging owns ← / →.
 * Reads the live spine api at keypress, so it no-ops outside a mounted problem
 * canvas and always sees the current stage / handler.
 */
function useStudioStageKeys(): void {
  const runtime = useAppRuntime();
  useEffect(() => {
    // With nothing focused, the browser scrolls the region last clicked.
    let lastPointerTarget: Element | null = null;
    const onPointerDown = (e: PointerEvent) => {
      lastPointerTarget = e.target instanceof Element ? e.target : null;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (isEditableTarget(e.target)) return;
      if (e.target instanceof Element && e.target.closest(COMPOSITE_SELECTOR)) return;
      if (isDojoDialogOpen(runtime) || document.querySelector(MODAL_SELECTOR)) return;
      const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
      if (step === 0) return;
      const focused =
        e.target instanceof Element &&
        e.target !== document.body &&
        e.target !== document.documentElement
          ? e.target
          : null;
      const scrollFrom = focused ?? (lastPointerTarget?.isConnected ? lastPointerTarget : null);
      if (canScrollFurther(scrollFrom ?? document.scrollingElement, step)) return;
      const spine = getStudioSpineApi();
      if (!spine) return;
      const order = SPINE_ORDER.map(spineNodeId).filter((id) => spine.presentNodeIds.has(id));
      if (order.length === 0) return;
      // 'viz' is the animated overview board — treat it as the overview stage.
      const active = spine.activeNodeId === 'viz' ? 'overview' : spine.activeNodeId;
      const current = active ? order.indexOf(active) : -1;
      const target = (current === -1 ? 0 : current) + step;
      if (target < 0 || target >= order.length) return; // clamp at the ends
      const next = order[target];
      if (!next || next === spine.activeNodeId) return;
      e.preventDefault();
      spine.onSelect(next);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [runtime]);
}

/** Keybind host for stage ↑ / ↓ navigation. Renders nothing. */
export function StudioStageKeys(): null {
  useStudioStageKeys();
  return null;
}
