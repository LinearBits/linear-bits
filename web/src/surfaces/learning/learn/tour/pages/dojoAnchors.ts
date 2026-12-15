/**
 * `data-tour` anchors for the Dojo page tour. Keys carry the page prefix so
 * the spread into `TOUR_ANCHORS` cannot collide; values are `dojo.<part>`.
 */
export const DOJO_TOUR_ANCHORS = {
  /** The note saying where Dojo progress is saved (this browser or the account). */
  dojoProgress: 'dojo.progress',
  /** Spotlight Arena: the next unmastered game on the path. */
  dojoUpNext: 'dojo.upNext',
  /** Desktop filter rail: search, realm, status, and totals. */
  dojoFilters: 'dojo.filters',
  /** Header Settings button: theme, accent, sound, progress export/import. */
  dojoSettings: 'dojo.settings',
} as const;
