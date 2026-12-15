/**
 * The walkthrough's state machine. No DOM of its own — it decides which step is
 * current, gets the app onto that step's route, resolves the step's anchor, and
 * hands the result to `TourOverlay` to draw.
 *
 * Two rules do the interesting work:
 *
 *  - A step whose anchor never mounts is skipped IN THE DIRECTION OF TRAVEL, so
 *    walking Back through a surface that has since gone away keeps going back
 *    rather than bouncing off it.
 *  - Anchor tracking is disabled until the route matches. Without that, the step
 *    that crosses from My Learning to the Memory House would spend its resolve
 *    budget during the navigation and report its target missing.
 *
 * What an ending MEANS is the caller's business — the first-run walkthrough
 * remembers every ending, a page tour forgets one that never found its screen —
 * so the run reports a reason and records nothing itself.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { findTourAnchor } from './tourAnchors';
import { nextLegIndex, stepOpensLeg, type TourStep } from './tourScript';
import type { TourSurface } from './tourSurface';
import { useAnchorRect, type AnchorTracking } from './useAnchorRect';

type Direction = 1 | -1;

/**
 * A step already beside the one before it is either there or it is not.
 * A step that opens a screen has to outlast the navigation: the Memory House
 * settles its entitlement, paints a placeholder, then fetches its content
 * chunk, which is far longer than anything an in-place step ever waits for.
 */
const IN_LEG_BUDGET_MS = 1_500;
const LEG_ARRIVAL_BUDGET_MS = 9_000;

/**
 * - `finished`: walked off the last step, or every remaining step was absent.
 * - `dismissed`: the learner closed it.
 * - `left`: the learner went somewhere the run cannot follow.
 * - `unavailable`: the opening screen never produced its first anchor, so the
 *   learner saw a floating card and nothing it pointed at.
 */
export type TourEndReason = 'finished' | 'dismissed' | 'unavailable' | 'left';

export interface TourRun {
  readonly running: boolean;
  readonly step: TourStep | null;
  readonly index: number;
  readonly total: number;
  readonly tracking: AnchorTracking;
  readonly start: () => void;
  readonly next: () => void;
  /** Forward to `index`; past the last step ends the run as finished. */
  readonly skipTo: (index: number) => void;
  readonly back: () => void;
  /** The learner closed it. */
  readonly stop: () => void;
}

export function useTourRun(options: {
  readonly steps: readonly TourStep[];
  /** The screen the learner is on now. */
  readonly route: TourSurface;
  /**
   * Gets the app onto a step's screen. Returns false when the run cannot follow
   * from where the learner is — they left — which ends it. `null` for a tour
   * that never changes screen: any move off it ends the run.
   */
  readonly navigate: ((to: TourSurface, from: TourSurface) => boolean) | null;
  readonly onEnd: (reason: TourEndReason) => void;
}): TourRun {
  const { steps, route, navigate, onEnd } = options;
  const [running, setRunning] = useState(false);
  const [index, setIndex] = useState(0);
  const directionRef = useRef<Direction>(1);
  // Read through a ref so a caller's inline callback does not re-run every
  // effect below on each render.
  const onEndRef = useRef(onEnd);
  useEffect(() => {
    onEndRef.current = onEnd;
  }, [onEnd]);

  const step = steps[index] ?? null;
  const onStepRoute = step != null && route === step.route;
  const opensLeg = stepOpensLeg(steps, index);
  const tracking = useAnchorRect(
    step?.anchor ?? null,
    step?.side ?? 'bottom',
    running && onStepRoute,
    opensLeg ? LEG_ARRIVAL_BUDGET_MS : IN_LEG_BUDGET_MS,
  );

  const end = useCallback((reason: TourEndReason) => {
    setRunning(false);
    onEndRef.current(reason);
  }, []);

  const stop = useCallback(() => end('dismissed'), [end]);

  const move = useCallback((direction: Direction) => {
    directionRef.current = direction;
    setIndex((current) => {
      const next = current + direction;
      return next < 0 ? 0 : next;
    });
  }, []);

  const start = useCallback(() => {
    directionRef.current = 1;
    setIndex(0);
    setRunning(true);
  }, []);

  const next = useCallback(() => {
    if (index >= steps.length - 1) {
      end('finished');
      return;
    }
    move(1);
  }, [index, steps.length, move, end]);

  const skipTo = useCallback((target: number) => {
    directionRef.current = 1;
    setIndex(target);
  }, []);

  // Earlier steps on this screen whose anchor is not showing are passed over at
  // once, as Next passes over them; a step on another screen still goes there
  // and waits for its anchor.
  const back = useCallback(() => {
    let target = index - 1;
    for (; target >= 0; target -= 1) {
      const earlier = steps[target];
      if (earlier == null || earlier.route !== route || earlier.anchor == null) break;
      if (findTourAnchor(earlier.anchor) != null) break;
    }
    if (target < 0) return;
    directionRef.current = -1;
    setIndex(target);
  }, [index, steps, route]);

  // Walking off either end after a skip run ends the tour rather than leaving
  // an index the step list cannot answer for.
  useEffect(() => {
    if (running && index >= steps.length) end('finished');
  }, [running, index, steps.length, end]);

  useEffect(() => {
    if (!running || step == null || route === step.route) return;
    if (navigate == null || !navigate(step.route, route)) end('left');
  }, [running, step, route, navigate, end]);

  useEffect(() => {
    if (!running || !onStepRoute || tracking.status !== 'missing') return;
    // Stale reading from the step just left — see AnchorTracking.anchor.
    if (step == null || tracking.anchor !== step.anchor) return;
    if (directionRef.current === -1) {
      // Walking back out of a screen that has since gone away keeps going back.
      if (index === 0) end('finished');
      else move(-1);
      return;
    }
    // A leg whose opening anchor never arrived is a screen this learner does
    // not have. Stepping through the rest one timeout at a time would dim the
    // page for the sum of them, so the leg goes as a unit.
    if (opensLeg) {
      const resume = nextLegIndex(steps, index);
      if (resume < steps.length) setIndex(resume);
      else end(index === 0 ? 'unavailable' : 'finished');
      return;
    }
    move(1);
  }, [
    running,
    onStepRoute,
    tracking.anchor,
    tracking.status,
    step,
    steps,
    index,
    opensLeg,
    move,
    end,
  ]);

  return useMemo(
    () => ({
      running,
      step: running ? step : null,
      index,
      total: steps.length,
      tracking,
      start,
      next,
      skipTo,
      back,
      stop,
    }),
    [running, step, index, steps.length, tracking, start, next, skipTo, back, stop],
  );
}
