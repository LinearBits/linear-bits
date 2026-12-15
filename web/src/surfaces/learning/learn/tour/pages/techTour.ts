import { TOUR_ANCHORS } from '../tourAnchors';
import type { PageTour } from '../tourScript';

export const TECH_TOUR: PageTour = {
  surface: 'tech',
  name: 'Tech Encyclopedia',
  steps: [
    {
      id: 'tech-search',
      route: 'tech',
      anchor: TOUR_ANCHORS.techSearch,
      side: 'bottom',
      kicker: 'Tech Encyclopedia',
      title: 'Find a skill by name',
      body: [
        'Search matches names and aliases first, then the one-line summaries, and opens any folded category that holds a hit.',
        'Press / anywhere on the page to jump here.',
      ],
    },
    {
      id: 'tech-kinds',
      route: 'tech',
      anchor: TOUR_ANCHORS.techKinds,
      side: 'bottom',
      kicker: 'Filter by kind',
      title: 'Narrow to one kind',
      body: [
        'Languages, frameworks, libraries, tools, platforms, cloud, databases or concepts. The count underneath shows how many entries are left, and Clear resets both the kind and the search.',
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
        'A skill sits under every category it belongs to. Categories fold open and shut, and the rail remembers which ones you left open.',
        'With a row focused, ↑ and ↓ walk the list, and → and ← open and close a category.',
      ],
    },
    {
      id: 'tech-reader',
      route: 'tech',
      anchor: TOUR_ANCHORS.techReader,
      side: 'left',
      kicker: 'The entry',
      title: 'One page per skill',
      body: [
        'An entry covers what the skill is, when to use it, pitfalls, interview angles, a cheat sheet and related tech — as far as it has them.',
        'On this page jumps between sections; Previous and Next step through the index.',
      ],
      primaryLabel: 'Done',
    },
  ],
};
