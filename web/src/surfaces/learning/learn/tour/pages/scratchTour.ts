import { chordHint } from '@/lib/utils/keyboard';
import { TOUR_ANCHORS } from '../tourAnchors';
import type { PageTour } from '../tourScript';

export const SCRATCH_TOUR: PageTour = {
  surface: 'scratch',
  name: 'My Scratch',
  steps: [
    {
      id: 'scratch-bar',
      route: 'scratch',
      anchor: TOUR_ANCHORS.scratchBar,
      side: 'bottom',
      kicker: 'My Scratch',
      title: 'This bar runs the focused pane',
      body: [
        'Your code, note and whiteboard pads sit beside your bookmarked and tagged problems, up to three panes side by side.',
        'This bar acts on the focused pane: pin or duplicate its pad, change the layout on wide screens, or switch to focus mode.',
      ],
    },
    {
      id: 'scratch-totals',
      route: 'scratch',
      anchor: TOUR_ANCHORS.scratchTotals,
      side: 'bottom',
      kicker: 'At a glance',
      title: 'What you have kept',
      body: [
        'Saved counts the problems you bookmarked; tags and notes count your own tags and the problem notes you have written.',
        'The text beside them says whether bookmarks and tags sync to your account or stay on this device.',
      ],
    },
    {
      id: 'scratch-navigator',
      route: 'scratch',
      anchor: TOUR_ANCHORS.scratchNavigator,
      side: 'right',
      kicker: 'Navigator',
      title: 'Library above, pads below',
      body: [
        'Library opens your bookmarks, tags, problem notes and more as views. Pads lists every code pad, whiteboard and note; filter them by type or name, or start one from the New button.',
      ],
    },
    {
      id: 'scratch-more',
      route: 'scratch',
      anchor: TOUR_ANCHORS.scratchMore,
      side: 'bottom',
      kicker: 'Import and backups',
      title: 'Bring code in, keep a copy',
      body: [
        `This menu imports code into a pad (${chordHint('⌘I')} does the same), exports every pad to a backup file, and restores pads from one.`,
      ],
      primaryLabel: 'Done',
    },
  ],
};
