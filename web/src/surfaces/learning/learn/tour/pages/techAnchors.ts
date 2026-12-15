/**
 * `data-tour` anchors for the Tech Encyclopedia page tour. Keys carry the page prefix so
 * the spread into `TOUR_ANCHORS` cannot collide; values are `tech.<part>`.
 */
export const TECH_TOUR_ANCHORS = {
  /** TechSkillTree — the index search box. */
  techSearch: 'tech.search',
  /** TechSkillTree — the filter-by-kind buttons. */
  techKinds: 'tech.kinds',
  /** TechSkillTree — the category tree of entries. */
  techIndex: 'tech.index',
  /** TechEncyclopediaPage — the reader pane (an entry, or the browse prompt). */
  techReader: 'tech.reader',
} as const;
