/**
 * Public API of the first-run walkthrough.
 *
 * Two kinds of consumer, and nothing else should reach past this file:
 *
 *  - Surfaces the tour points at import `TOUR_ANCHORS` / `tourAnchor` and spread
 *    one attribute onto an element they already render.
 *  - Chrome that offers a replay or a page tour imports `requestLearnTourReplay`
 *    / `requestPageTour` and `hasPageTour`, all leaf modules with no edge into
 *    the overlay's chunk or the page tours' copy.
 *
 * `LearnTours` is deliberately NOT re-exported here: `App.tsx` imports it lazily
 * by path so the overlay, its stylesheet, the page tours and their dependencies
 * stay out of every chunk that only wanted an anchor id.
 */

export { TOUR_ANCHORS, tourAnchor } from './tourAnchors';
export { isTourRoute } from './tourScript';
export { hasSeenLearnTour, hasSeenPageTour, pageToursMuted } from './tourState';
export {
  requestLearnTourReplay,
  requestPageTour,
  useLearnTourReplayRequests,
  usePageTourRequests,
} from './tourStore';
export { hasPageTour, tourSurfaceOf } from './tourSurface';
