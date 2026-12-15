import { TOUR_ANCHORS } from '../tourAnchors';
import type { PageTour } from '../tourScript';

export const BIG_O_CITY_TOUR: PageTour = {
  surface: 'memory-language',
  name: 'BigO City',
  steps: [
    {
      id: 'bigOCity-actions',
      route: 'memory-language',
      anchor: TOUR_ANCHORS.bigOCityActions,
      side: 'bottom',
      kicker: 'BigO City',
      title: 'Start with a clue or chapter',
      body: [
        'BigO City teaches the picture language every memory room is drawn in: a place tells you the data structure, a visible behavior tells you the algorithm.',
        'Start the City Decoder, browse a chapter, or open the Code ↔ picture guide.',
      ],
    },
    {
      id: 'bigOCity-passport',
      route: 'memory-language',
      anchor: TOUR_ANCHORS.bigOCityPassport,
      side: 'bottom',
      kicker: 'Your progress',
      title: 'The passport counts mastered clues',
      body: [
        'It shows how many clues you have mastered in the City Decoder, out of every clue on the path.',
        'Answering is free. Pro saves mastered clues to the passport across sessions and devices.',
      ],
    },
    {
      id: 'bigOCity-route',
      route: 'memory-language',
      anchor: TOUR_ANCHORS.bigOCityRoute,
      side: 'bottom',
      kicker: 'Your route',
      title: 'One quiz card per chapter',
      body: [
        'Search chapters, practice their clues, or read each picture path first. Every card shows how many clues you have mastered.',
      ],
    },
    {
      id: 'bigOCity-pillars',
      route: 'memory-language',
      anchor: TOUR_ANCHORS.bigOCityPillars,
      side: 'bottom',
      kicker: 'How a room becomes code',
      title: 'Three pillars in every room',
      body: [
        'The foreground container is the data structure, the midground action is the core update, and the background guard is the stop condition and the return value.',
        'The examples below set each problem’s original story beside the scene that replaces it.',
      ],
      primaryLabel: 'Done',
    },
  ],
};
