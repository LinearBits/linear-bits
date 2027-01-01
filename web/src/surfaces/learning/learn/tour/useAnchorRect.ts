/**
 * Keeps the spotlight glued to a live element.
 *
 * Three problems this solves, none of which a one-shot `getBoundingClientRect`
 * handles:
 *
 *  - The target may not exist yet. After a route change the next surface mounts
 *    a frame or two later, and its data arrives later still, so the hook polls
 *    briefly and then reports `missing` so the run can skip the step rather than
 *    hang on it.
 *  - The target moves. My Learning scrolls inside its own container, widgets
 *    resize as data lands, and the window resizes. Every one of those has to
 *    move the spotlight, so the rect is re-read on a coalesced frame.
 *  - Scrolling it into view is placement-aware: see `tourScrollTop`.
 */

import { useEffect, useState } from 'react';
import { createAnimationFrameScheduler } from '@linearbits/shared/ui/animationFrameScheduler';
import { findTourAnchor, type TourAnchorId } from './tourAnchors';
import { tourScrollTop, type TourRect, type TourSide } from './tourPlacement';

const RESOLVE_POLL_MS = 80;

type AnchorStatus = 'pending' | 'ready' | 'missing';

export interface AnchorTracking {
  /**
   * The anchor this reading describes. Callers MUST check it against the step
   * they are rendering: a step change re-renders before this effect re-runs, so
   * for one commit the tracking still belongs to the step just left. Acting on
   * that stale reading skipped two steps for every one that was missing.
   */
  readonly anchor: TourAnchorId | null;
  readonly status: AnchorStatus;
  /** Viewport-space rect of the anchored element, or null until it resolves. */
  readonly rect: TourRect | null;
}

function toRect(el: Element): TourRect {
  const { left, top, width, height } = el.getBoundingClientRect();
  return { x: left, y: top, width, height };
}

/**
 * Nearest ancestor that actually scrolls. The dashboard body and the memory
 * rooms workspace both scroll internally, so scrolling `window` would move
 * nothing and leave the target off screen.
 */
function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let node = el.parentElement; node; node = node.parentElement) {
    const { overflowY } = window.getComputedStyle(node);
    const scrollable = overflowY === 'auto' || overflowY === 'scroll';
    if (scrollable && node.scrollHeight > node.clientHeight + 1) return node;
  }
  return null;
}

function revealWithin(el: HTMLElement, prefer: TourSide): void {
  const scroller = scrollParent(el);
  if (!scroller) return;
  const top =
    el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
  scroller.scrollTop = tourScrollTop({
    targetTop: top,
    targetHeight: el.offsetHeight,
    viewportHeight: scroller.clientHeight,
    maxScrollTop: scroller.scrollHeight - scroller.clientHeight,
    prefer,
  });
}

/**
 * @param anchor   Target to follow, or null for a centred step with no spotlight.
 * @param prefer   Side the card wants, which decides how the target is scrolled.
 * @param active   False while the run is idle, so nothing observes the DOM.
 * @param budgetMs How long to wait for the target before reporting it missing.
 *                 The caller sets this because only it knows whether the screen
 *                 was just navigated to — the Memory House settles entitlements
 *                 and then fetches a ~200 KB chunk, so a budget sized for a
 *                 painted page would call every one of its anchors missing.
 */
export function useAnchorRect(
  anchor: TourAnchorId | null,
  prefer: TourSide,
  active: boolean,
  budgetMs: number,
): AnchorTracking {
  const [tracking, setTracking] = useState<AnchorTracking>({
    anchor: null,
    status: 'pending',
    rect: null,
  });

  useEffect(() => {
    if (!active || anchor === null) {
      setTracking({ anchor, status: anchor === null ? 'ready' : 'pending', rect: null });
      return;
    }

    setTracking({ anchor, status: 'pending', rect: null });

    let element: HTMLElement | null = null;
    let poll: number | null = null;
    let deadline: number | null = null;
    let resizeObserver: ResizeObserver | null = null;

    const scheduler = createAnimationFrameScheduler(() => {
      if (!element || !element.isConnected) return;
      const nextRect = toRect(element);
      setTracking((prev) => {
        if (
          prev.anchor === anchor &&
          prev.status === 'ready' &&
          prev.rect !== null &&
          Math.round(prev.rect.x) === Math.round(nextRect.x) &&
          Math.round(prev.rect.y) === Math.round(nextRect.y) &&
          Math.round(prev.rect.width) === Math.round(nextRect.width) &&
          Math.round(prev.rect.height) === Math.round(nextRect.height)
        ) {
          return prev;
        }
        return { anchor, status: 'ready', rect: nextRect };
      });
    });

    const stopPolling = () => {
      if (poll != null) window.clearInterval(poll);
      if (deadline != null) window.clearTimeout(deadline);
      poll = null;
      deadline = null;
    };

    const attach = (found: HTMLElement) => {
      stopPolling();
      element = found;
      revealWithin(found, prefer);
      setTracking({ anchor, status: 'ready', rect: toRect(found) });
      // The scroll listener is on `window` with capture: that is the one way to
      // hear a scroll on ANY ancestor, including the internal scrollers, without
      // knowing which of them the target happens to live in.
      window.addEventListener('scroll', scheduler.schedule, { capture: true, passive: true });
      window.addEventListener('resize', scheduler.schedule, { passive: true });
      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(scheduler.schedule);
        resizeObserver.observe(found);
      }
    };

    const first = findTourAnchor(anchor);
    if (first) {
      attach(first);
    } else {
      poll = window.setInterval(() => {
        const found = findTourAnchor(anchor);
        if (found) attach(found);
      }, RESOLVE_POLL_MS);
      deadline = window.setTimeout(() => {
        stopPolling();
        setTracking({ anchor, status: 'missing', rect: null });
      }, budgetMs);
    }

    return () => {
      stopPolling();
      scheduler.cancel();
      resizeObserver?.disconnect();
      window.removeEventListener('scroll', scheduler.schedule, { capture: true });
      window.removeEventListener('resize', scheduler.schedule);
    };
  }, [anchor, prefer, active, budgetMs]);

  return tracking;
}
