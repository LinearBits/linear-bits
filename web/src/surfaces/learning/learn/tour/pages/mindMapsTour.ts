import type { PageTour } from '../tourScript';
import { TOUR_ANCHORS } from '../tourAnchors';

export const MIND_MAPS_TOUR: PageTour = {
  surface: 'mind-maps',
  name: 'Mind maps',
  steps: [
    {
      id: 'mind-maps-identity',
      route: 'mind-maps',
      anchor: TOUR_ANCHORS.mindMapsIdentity,
      side: 'bottom',
      kicker: 'Mind maps',
      title: 'One topic per map',
      body: [
        'Each map is one topic, with its group and place in the deck under the title.',
        'The board below is a jigsaw: a core piece with the memory model, and four branches — each a signal to spot, the move it calls for, and problems that use it.',
      ],
    },
    {
      id: 'mind-maps-jump',
      route: 'mind-maps',
      anchor: TOUR_ANCHORS.mindMapsJump,
      side: 'bottom',
      kicker: 'Find a map',
      title: 'Jump to any topic',
      body: [
        'Every map, grouped into Data Structures, Algorithms and Design. Picking one opens it at its own link, so a map can be bookmarked or shared.',
      ],
    },
    {
      id: 'mind-maps-recall',
      route: 'mind-maps',
      anchor: TOUR_ANCHORS.mindMapsRecall,
      side: 'bottom',
      kicker: 'Test yourself',
      title: 'Recall mode hides the branches',
      body: [
        'Each branch goes blank. Name its signal, move and examples from memory, then tap the piece to snap it in and check.',
        'Reveals do not carry over: every map, and every new recall round, starts blank.',
      ],
    },
    {
      id: 'mind-maps-deck',
      route: 'mind-maps',
      anchor: TOUR_ANCHORS.mindMapsDeck,
      side: 'top',
      kicker: 'Move through the deck',
      title: 'Step map by map',
      body: [
        'Prev and Next, or the ← and → keys, step through the deck and wrap from the last map back to the first. Each dot jumps straight to one map.',
      ],
      primaryLabel: 'Done',
    },
  ],
};
