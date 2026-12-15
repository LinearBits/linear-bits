import { TOUR_ANCHORS } from '../tourAnchors';
import type { PageTour } from '../tourScript';

export const LIBRARY_TOUR: PageTour = {
  surface: 'library',
  name: 'Library',
  steps: [
    {
      id: 'library-search',
      route: 'library',
      anchor: TOUR_ANCHORS.librarySearch,
      side: 'bottom',
      kicker: 'Library',
      title: 'Search the whole catalog',
      body: [
        'Type a problem, a topic, or a pattern. Suggestions come back as topics and as lessons and problems: a topic filters the list below, a problem opens straight away.',
        'Press / anywhere on the page to jump here.',
      ],
    },
    {
      id: 'library-filters',
      route: 'library',
      anchor: TOUR_ANCHORS.libraryFilters,
      side: 'right',
      kicker: 'Narrow it down',
      title: 'Filters stack on one list',
      body: [
        'Status, difficulty, course and topic, and the companies that ask a problem all narrow the same table. Saved keeps only what you bookmarked.',
        'Reset clears every filter and the search at once.',
      ],
    },
    {
      id: 'library-progress',
      route: 'library',
      anchor: TOUR_ANCHORS.libraryProgress,
      side: 'bottom',
      kicker: 'Where you stand',
      title: 'Progress for what is open',
      body: [
        'How many you have solved and how many are in progress, across the course, topic or search you have open. Status and difficulty filters leave the count alone.',
        'Each difficulty meter is also a filter: click Hard to list only the Hards.',
      ],
    },
    {
      id: 'library-columns',
      route: 'library',
      anchor: TOUR_ANCHORS.libraryColumns,
      side: 'bottom',
      kicker: 'The list',
      title: 'Click a column to sort',
      body: [
        'A header sorts by its column. Click it again to reverse the order, and a third time to go back to the recommended order.',
        'Open a row by its title. The topic in a row filters the table to that topic.',
      ],
    },
    {
      id: 'library-tools',
      route: 'library',
      anchor: TOUR_ANCHORS.libraryTools,
      side: 'bottom',
      kicker: 'When you cannot choose',
      title: 'Let the library pick',
      body: [
        'Pick one opens a random unsolved problem from the rows you have filtered to. Sort reorders them by course path, frequency, difficulty and more.',
        'The keyboard button lists the shortcuts: j and k move, Enter opens, r picks at random.',
      ],
      primaryLabel: 'Done',
    },
  ],
};
