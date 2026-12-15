/**
 * The lazy chunk `App.tsx` mounts: the first-run walkthrough and the page tours
 * side by side. They share the overlay and never show at once — page tours hold
 * off while the walkthrough is active.
 */

import { LearnFirstRunTour } from './LearnFirstRunTour';
import { PageTourHost } from './PageTourHost';

export function LearnTours() {
  return (
    <>
      <LearnFirstRunTour />
      <PageTourHost />
    </>
  );
}
