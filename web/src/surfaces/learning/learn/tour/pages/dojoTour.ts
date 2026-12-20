import { TOUR_ANCHORS } from '../tourAnchors';
import type { PageTour } from '../tourScript';

export const DOJO_TOUR: PageTour = {
  surface: 'dojo',
  name: 'Dojo',
  steps: [
    {
      id: 'dojo-progress',
      route: 'dojo',
      anchor: TOUR_ANCHORS.dojoProgress,
      side: 'bottom',
      kicker: 'Dojo',
      title: 'Know where your progress lives',
      body: [
        'Each game here drills one algorithm concept through a run of levels, with up to three stars per level.',
        'Games come with Pro. Results save to your account, where they also feed Learn mastery and your streak; this note says if they are staying in this browser.',
      ],
    },
    {
      id: 'dojo-up-next',
      route: 'dojo',
      anchor: TOUR_ANCHORS.dojoUpNext,
      side: 'bottom',
      kicker: 'Up next',
      title: 'The arena picks your next game',
      body: [
        'It holds the game behind the problem you last opened, if you have not mastered it yet; otherwise the next unmastered game on the path. Enter Arena opens it.',
      ],
    },
    {
      id: 'dojo-filters',
      route: 'dojo',
      anchor: TOUR_ANCHORS.dojoFilters,
      side: 'right',
      kicker: 'Find a game',
      title: 'Search, realm and status',
      body: [
        'Search matches a game’s title, tagline or concept. Narrow by realm — Warm-up, Linear, Graphs, Strategy — or by status; each count shows how many games that choice leaves.',
        'The totals at the bottom add up your stars and mastered games.',
      ],
    },
    {
      id: 'dojo-settings',
      route: 'dojo',
      anchor: TOUR_ANCHORS.dojoSettings,
      side: 'bottom',
      kicker: 'Settings',
      title: 'Theme, sound and backups',
      body: [
        'Settings changes the Dojo theme, accent and sound, and exports or imports your Dojo progress as a JSON file.',
      ],
      primaryLabel: 'Done',
    },
  ],
};
