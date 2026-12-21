/**
 * `data-tour` anchors for the Tech Encyclopedia page tour. Keys carry the page prefix so
 * the spread into `TOUR_ANCHORS` cannot collide; values are `tech.<part>`.
 */
export const TECH_TOUR_ANCHORS = {
  /** TechSkillTree — the index search box. */
  techSearch: 'tech.search',
  /** TechSkillTree — the category tree of entries. */
  techIndex: 'tech.index',
  /** StudyGuideShelf — the topics with a study guide. */
  techGuides: 'tech.guides',
  /** TechHubModeBar — the encyclopedia tools, Interview prep among them. */
  techModes: 'tech.modes',
} as const;
