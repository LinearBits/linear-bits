/**
 * Which screen the learner is looking at, in the walkthrough's terms.
 *
 * A route is not enough on its own: `/learn/studio` is one `AppRoute` that
 * shows the Library grid, the Practice hub, or an open problem depending on the
 * hub page and focus. Page tours are about screens, so the hub states that are
 * really separate screens get their own surface id here, and every other route
 * is its own surface.
 *
 * Leaf module — type-only imports — so cold-boot chrome (the Help menu, the
 * tour gate in `App.tsx`) can ask "does this screen have a tour?" without an
 * edge into the overlay's chunk or the page tours' copy.
 */

import type { AppRoute, HubPage } from '@/store/workspace';

export type TourSurface = AppRoute | 'library' | 'problem';

/** The routes the walkthrough visits, in the order it visits them. */
export const TOUR_ROUTES = ['learn', 'learn-memory'] as const;

type TourRoute = (typeof TOUR_ROUTES)[number];

export function isTourRoute(route: TourSurface): route is TourRoute {
  return (TOUR_ROUTES as readonly string[]).includes(route);
}

export interface TourSurfaceInput {
  readonly route: AppRoute;
  readonly hubPage: HubPage;
  readonly problemFocused: boolean;
}

export function tourSurfaceOf({ route, hubPage, problemFocused }: TourSurfaceInput): TourSurface {
  if (route !== 'workspace') return route;
  // Opening a lesson or a quiz sets `problemFocused` too; neither is the problem page.
  if (hubPage === 'lesson' || hubPage === 'quiz') return 'workspace';
  if (problemFocused || hubPage === 'problem') return 'problem';
  if (hubPage === 'gallery') return 'library';
  // The studio's Practice hub is the same screen as `/learn/plans`.
  if (hubPage === 'plans') return 'plans';
  return 'workspace';
}

/**
 * Screens that carry their own short tour, in sidebar order. Kept here rather
 * than derived from `PAGE_TOURS` so this file stays a leaf; `pageTours.test.ts`
 * fails if the two lists drift.
 */
export const PAGE_TOUR_SURFACES = [
  'library',
  'problem',
  'plans',
  'interviews',
  'certifications',
  'scratch',
  'analytics',
  'dojo',
  'tech',
  'jobs',
  'profile',
] as const satisfies readonly TourSurface[];

export type PageTourSurface = (typeof PAGE_TOUR_SURFACES)[number];

export function hasPageTour(surface: TourSurface): surface is PageTourSurface {
  return (PAGE_TOUR_SURFACES as readonly string[]).includes(surface);
}
