/**
 * `data-tour` anchors for the My Scratch page tour. Keys carry the page prefix so
 * the spread into `TOUR_ANCHORS` cannot collide; values are `scratch.<part>`.
 */
export const SCRATCH_TOUR_ANCHORS = {
  /** Workspace bar: the focused pane's tab, pad tools, pane layout, focus mode. */
  scratchBar: 'scratch.bar',
  /** Page masthead: saved / tag / note totals and the sync line. */
  scratchTotals: 'scratch.totals',
  /** Navigator column: Library views and the pads list. */
  scratchNavigator: 'scratch.navigator',
  /** Workspace bar "More" button: import code and backups. */
  scratchMore: 'scratch.more',
} as const;
