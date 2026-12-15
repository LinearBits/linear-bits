/**
 * Every screen's own tour, in one list. Imported only by `PageTourHost`, so the
 * copy rides in the overlay's lazy chunk and never in the page that is toured.
 */

import { LIBRARY_TOUR } from './pages/libraryTour';
import { PROBLEM_TOUR } from './pages/problemTour';
import { PRACTICE_TOUR } from './pages/practiceTour';
import { BIG_O_CITY_TOUR } from './pages/bigOCityTour';
import { COLLABORATION_TOUR } from './pages/collaborationTour';
import { CERTIFICATIONS_TOUR } from './pages/certificationsTour';
import { SCRATCH_TOUR } from './pages/scratchTour';
import { ANALYTICS_TOUR } from './pages/analyticsTour';
import { MIND_MAPS_TOUR } from './pages/mindMapsTour';
import { DOJO_TOUR } from './pages/dojoTour';
import { TECH_TOUR } from './pages/techTour';
import { JOBS_TOUR } from './pages/jobsTour';
import { PROFILE_TOUR } from './pages/profileTour';
import type { PageTour } from './tourScript';
import type { TourSurface } from './tourSurface';

export const PAGE_TOURS: readonly PageTour[] = [
  LIBRARY_TOUR,
  PROBLEM_TOUR,
  PRACTICE_TOUR,
  BIG_O_CITY_TOUR,
  COLLABORATION_TOUR,
  CERTIFICATIONS_TOUR,
  SCRATCH_TOUR,
  ANALYTICS_TOUR,
  MIND_MAPS_TOUR,
  DOJO_TOUR,
  TECH_TOUR,
  JOBS_TOUR,
  PROFILE_TOUR,
];

export function pageTourFor(surface: TourSurface): PageTour | null {
  return PAGE_TOURS.find((tour) => tour.surface === surface) ?? null;
}
