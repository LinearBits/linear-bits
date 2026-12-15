/**
 * `data-tour` anchors for the Certifications page tour. Keys carry the page prefix so
 * the spread into `TOUR_ANCHORS` cannot collide; values are `certifications.<part>`.
 */
export const CERTIFICATIONS_TOUR_ANCHORS = {
  /** CertificationsPage hero panel — overall progress, counts, and the rung ladder. */
  certificationsProgress: 'certifications.progress',
  /** Spotlight — the next unclaimed track and its closest remaining requirements. */
  certificationsNext: 'certifications.next',
  /** The "Tracks" heading row with its state filter. */
  certificationsTracks: 'certifications.tracks',
  /** CompareTable — every requirement against each rung's threshold. */
  certificationsCompare: 'certifications.compare',
  /** HowItWorks — how claims are checked, signed and verified. */
  certificationsVerify: 'certifications.verify',
} as const;
