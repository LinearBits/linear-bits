/**
 * `data-tour` anchors for the Jobs page tour. Keys carry the page prefix so
 * the spread into `TOUR_ANCHORS` cannot collide; values are `jobs.<part>`.
 */
export const JOBS_TOUR_ANCHORS = {
  /** JobsNav — the module nav, in Learn's header or above the page; absent while access is denied. */
  jobsNav: 'jobs.nav',
  /** Every page's bar but Home's: the JobsCommandRow (or a JobsSectionBar that is not folded), the Find jobs search row, Hiring, Résumés. */
  jobsSection: 'jobs.section',
  /** HomeSearchPanel — Home's search hero: role, location and remote. */
  jobsSearch: 'jobs.search',
  /** JobsHome — the "Needs attention" menu in the Your search row. */
  jobsNext: 'jobs.next',
  /** JobsHome — the tracker, saved-search, interviews and résumé cards. */
  jobsCards: 'jobs.cards',
  /** JobsTopBar — the gear that opens Jobs settings (`/jobs/settings`). */
  jobsPrefs: 'jobs.prefs',
} as const;
