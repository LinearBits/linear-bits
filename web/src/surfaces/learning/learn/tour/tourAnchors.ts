/**
 * The whole coupling between the walkthrough and the surfaces it explains.
 *
 * A step points at a `data-tour` attribute on an element that already exists
 * for its own reasons. No page component imports the tour, and the tour imports
 * no page component — the attribute is the entire contract, and it is greppable
 * from both ends, which a CSS-class selector is not.
 *
 * Anchors are advisory. Widgets on My Learning self-hide when they have nothing
 * to say, drawers start closed, and routes sit behind feature flags, so a step
 * whose anchor never appears is skipped rather than waited on forever. The
 * walkthrough degrades with the page instead of pinning it open.
 */

import { LIBRARY_TOUR_ANCHORS } from './pages/libraryAnchors';
import { PROBLEM_TOUR_ANCHORS } from './pages/problemAnchors';
import { PRACTICE_TOUR_ANCHORS } from './pages/practiceAnchors';
import { BIG_O_CITY_TOUR_ANCHORS } from './pages/bigOCityAnchors';
import { COLLABORATION_TOUR_ANCHORS } from './pages/collaborationAnchors';
import { CERTIFICATIONS_TOUR_ANCHORS } from './pages/certificationsAnchors';
import { SCRATCH_TOUR_ANCHORS } from './pages/scratchAnchors';
import { ANALYTICS_TOUR_ANCHORS } from './pages/analyticsAnchors';
import { MIND_MAPS_TOUR_ANCHORS } from './pages/mindMapsAnchors';
import { DOJO_TOUR_ANCHORS } from './pages/dojoAnchors';
import { TECH_TOUR_ANCHORS } from './pages/techAnchors';
import { JOBS_TOUR_ANCHORS } from './pages/jobsAnchors';
import { PROFILE_TOUR_ANCHORS } from './pages/profileAnchors';

/** Attribute name. Declared once so the selector and the helper cannot drift. */
const TOUR_ANCHOR_ATTR = 'data-tour';

export const TOUR_ANCHORS = {
  /** LearnerCard — the learner's identity and their BigO City guide. */
  learnIdentity: 'learn.identity',
  /** DashboardStrip — readiness, streak, weekly goal. */
  learnReadings: 'learn.readings',
  /** The "Today" widget — the run queue that answers "what now". */
  learnToday: 'learn.today',
  /** The "Reviews" widget — what has decayed and is due back. */
  learnReviews: 'learn.reviews',
  /** Memory House foyer — the landing before a room is open. */
  roomsFoyer: 'rooms.foyer',
  /** Memory rooms: the room art itself. */
  roomsStage: 'rooms.stage',
  /** Memory rooms: the study rail — the room's key, decoder, and anchors. */
  roomsKey: 'rooms.key',
  /** Memory rooms: the Memory House minimap. */
  roomsHouse: 'rooms.house',
  /** Memory rooms: the walk controls that move between rooms. */
  roomsWalk: 'rooms.walk',
  // Page tours — one file per screen under `pages/`.
  ...LIBRARY_TOUR_ANCHORS,
  ...PROBLEM_TOUR_ANCHORS,
  ...PRACTICE_TOUR_ANCHORS,
  ...BIG_O_CITY_TOUR_ANCHORS,
  ...COLLABORATION_TOUR_ANCHORS,
  ...CERTIFICATIONS_TOUR_ANCHORS,
  ...SCRATCH_TOUR_ANCHORS,
  ...ANALYTICS_TOUR_ANCHORS,
  ...MIND_MAPS_TOUR_ANCHORS,
  ...DOJO_TOUR_ANCHORS,
  ...TECH_TOUR_ANCHORS,
  ...JOBS_TOUR_ANCHORS,
  ...PROFILE_TOUR_ANCHORS,
} as const;

export type TourAnchorId = (typeof TOUR_ANCHORS)[keyof typeof TOUR_ANCHORS];

/**
 * Spread onto the anchored element: `<section {...tourAnchor(TOUR_ANCHORS.learnToday)}>`.
 *
 * A type alias, not an interface: `LearnWidget.dataAttrs` takes a
 * `Record<string, string | undefined>`, and only an alias gets the implicit
 * index signature that makes it assignable.
 */
export type TourAnchorAttrs = {
  readonly 'data-tour': TourAnchorId;
};

export function tourAnchor(id: TourAnchorId): TourAnchorAttrs {
  return { 'data-tour': id };
}

function tourAnchorSelector(id: TourAnchorId): string {
  return `[${TOUR_ANCHOR_ATTR}="${id}"]`;
}

/**
 * Rendered, as opposed to merely mounted. Tabs that stay mounted once visited,
 * a problem book parked behind its Run tab, and rails that swap at a breakpoint
 * all keep their anchor in the DOM under `hidden` or `display: none`, where a
 * spotlight would frame a 0×0 box in the corner.
 */
function isRendered(el: HTMLElement): boolean {
  return typeof el.checkVisibility === 'function' ? el.checkVisibility() : true;
}

/**
 * First rendered element for an anchor, or null while the surface is still
 * mounting — or only mounted out of sight. Callers treat null as "not yet" and
 * time out into a skip. An anchor may sit on several elements (a rail's
 * collapsed and expanded forms); whichever is showing wins.
 */
export function findTourAnchor(id: TourAnchorId, root: ParentNode = document): HTMLElement | null {
  for (const el of root.querySelectorAll<HTMLElement>(tourAnchorSelector(id))) {
    if (isRendered(el)) return el;
  }
  return null;
}
