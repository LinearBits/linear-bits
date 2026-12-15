/**
 * `data-tour` anchors for the Mind maps page tour. Keys carry the page prefix so
 * the spread into `TOUR_ANCHORS` cannot collide; values are `mindMaps.<part>`.
 */
export const MIND_MAPS_TOUR_ANCHORS = {
  /** MindMapsPage — the open map's title, group and place in the deck. */
  mindMapsIdentity: 'mindMaps.identity',
  /** MindMapsPage — the grouped "jump to a mind map" select. */
  mindMapsJump: 'mindMaps.jump',
  /** MindMapsPage — the Recall mode toggle. */
  mindMapsRecall: 'mindMaps.recall',
  /** MindMapsPage — the footer rail: hint, slide dots and Prev / Next pager. */
  mindMapsDeck: 'mindMaps.deck',
} as const;
