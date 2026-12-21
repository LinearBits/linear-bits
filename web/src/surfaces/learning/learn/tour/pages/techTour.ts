import { TOUR_ANCHORS } from '../tourAnchors';
import type { PageTour } from '../tourScript';

export const TECH_TOUR: PageTour = {
  surface: 'tech',
  name: 'Tech Encyclopedia',
  steps: [
    {
      id: 'tech-guides',
      route: 'tech',
      anchor: TOUR_ANCHORS.techGuides,
      side: 'bottom',
      kicker: 'Tech Encyclopedia',
      title: 'Start with a study guide',
      body: [
        'A guide teaches one topic from its mental model to the questions asked of senior engineers, with examples and common mistakes.',
        'Answer the questions beside each concept. The ones you grade come back shortly before you would forget them.',
      ],
    },
    {
      id: 'tech-prep',
      route: 'tech',
      anchor: TOUR_ANCHORS.techModes,
      side: 'bottom',
      kicker: 'Interview prep',
      title: 'Practice for an interview',
      body: [
        'Interview prep builds a set of questions for a role or for the topics you choose. When reviews are due, the count shows here.',
      ],
    },
    {
      id: 'tech-search',
      route: 'tech',
      anchor: TOUR_ANCHORS.techSearch,
      side: 'bottom',
      kicker: 'The index',
      title: 'Find a topic by name',
      body: [
        'Search matches names and aliases first, then summaries. Press / anywhere on the page to jump here.',
      ],
    },
    {
      id: 'tech-index',
      route: 'tech',
      anchor: TOUR_ANCHORS.techIndex,
      side: 'right',
      kicker: 'The index',
      title: 'Grouped by category',
      body: [
        'A topic sits under every category it belongs to. A number beside it counts the questions due for review.',
        'With a row focused, ↑ and ↓ walk the list, and → and ← open and close a category.',
      ],
      primaryLabel: 'Done',
    },
  ],
};
