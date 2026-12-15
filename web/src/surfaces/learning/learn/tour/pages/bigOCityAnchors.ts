/**
 * `data-tour` anchors for the BigO City page tour. Keys carry the page prefix so
 * the spread into `TOUR_ANCHORS` cannot collide; values are `bigOCity.<part>`.
 */
export const BIG_O_CITY_TOUR_ANCHORS = {
  /** Hero actions: the quiz, the code ↔ picture guide, and the practice rooms. */
  bigOCityActions: 'bigOCity.actions',
  /** City Decoder passport: clues mastered out of the whole quiz path. */
  bigOCityPassport: 'bigOCity.passport',
  /** Code pillars heading: how a room's scene maps onto code. */
  bigOCityPillars: 'bigOCity.pillars',
  /** Quiz path heading above the per-chapter quiz cards. */
  bigOCityRoute: 'bigOCity.route',
} as const;
