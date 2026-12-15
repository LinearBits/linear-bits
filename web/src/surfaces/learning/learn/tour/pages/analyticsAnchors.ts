/**
 * `data-tour` anchors for the Analytics & Mastery page tour. Keys carry the page prefix so
 * the spread into `TOUR_ANCHORS` cannot collide; values are `analytics.<part>`.
 */
export const ANALYTICS_TOUR_ANCHORS = {
  /** AnalyticsPage — the four KPI tiles: streak, week activity, solved, mastered. */
  analyticsStats: 'analytics.stats',
  /** AnalyticsPage — the tablist that switches the page's three views. */
  analyticsViews: 'analytics.views',
  /** DashboardAnalyticsSuite — the visualizers' title bar and filter. */
  analyticsVisualizers: 'analytics.visualizers',
  /** AnalyticsPage — the topic and pattern tag cloud card. */
  analyticsTopics: 'analytics.topics',
  /** MlAndCoachIntelligenceSection — personal model cards and the saved AI Coach library. */
  analyticsCoach: 'analytics.coach',
} as const;
