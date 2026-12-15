/**
 * `data-tour` anchors for the Practice page tour. Keys carry the page prefix so
 * the spread into `TOUR_ANCHORS` cannot collide; values are `practice.<part>`.
 */
export const PRACTICE_TOUR_ANCHORS = {
  practiceHeader: 'practice.header',
  practiceCompanies: 'practice.companies',
  practiceSets: 'practice.sets',
  practiceSession: 'practice.session',
  /** PlansHub — the "Your sessions" prep queue. */
  practiceQueue: 'practice.queue',
} as const;
