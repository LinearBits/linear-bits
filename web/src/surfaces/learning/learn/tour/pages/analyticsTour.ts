import { TOUR_ANCHORS } from '../tourAnchors';
import type { PageTour } from '../tourScript';

export const ANALYTICS_TOUR: PageTour = {
  surface: 'analytics',
  name: 'Analytics & Mastery',
  steps: [
    {
      id: 'analytics-stats',
      route: 'analytics',
      anchor: TOUR_ANCHORS.analyticsStats,
      side: 'bottom',
      kicker: 'Analytics & Mastery',
      title: 'Four numbers at a glance',
      body: [
        'Your day streak, this week’s activity against your weekly goal, catalog problems solved, and review cards mastered — a card counts once you have reviewed it three times.',
        'The mastered tile shows a dash unless your plan includes saved spaced review.',
      ],
    },
    {
      id: 'analytics-views',
      route: 'analytics',
      anchor: TOUR_ANCHORS.analyticsViews,
      side: 'bottom',
      kicker: 'Three views',
      title: 'Switch what the page shows',
      body: [
        'Deep Visualizers holds the charts. Credentials & Certificates shows your featured certificate and how to claim it. Ecosystem Pulse rolls up your collaboration rooms, scheduling links and certifications.',
      ],
    },
    {
      id: 'analytics-visualizers',
      route: 'analytics',
      anchor: TOUR_ANCHORS.analyticsVisualizers,
      side: 'bottom',
      kicker: 'Deep Visualizers',
      title: 'Six charts, one filter',
      body: [
        'Below this bar: a retention forecast, a skill radar, a readiness scorecard, your difficulty split, weekly pace, and a shuffler for a random problem or a quick review blitz.',
        'The filter narrows them to Skills & Readiness, Pacing & Goals, or Memory & Retention.',
      ],
    },
    {
      id: 'analytics-topics',
      route: 'analytics',
      anchor: TOUR_ANCHORS.analyticsTopics,
      side: 'top',
      kicker: 'Topics',
      title: 'Where each pattern stands',
      body: [
        'Catalog tags, sized by how many problems carry them and marked mastered, in progress, weak or not started from your own solves and accuracy.',
        'Pick a tag to see how many you have solved and open a problem from it.',
      ],
    },
    {
      id: 'analytics-coach',
      route: 'analytics',
      anchor: TOUR_ANCHORS.analyticsCoach,
      side: 'top',
      kicker: 'Personal models',
      title: 'Tuned to your reviews',
      body: [
        'After 15 graded reviews, the review scheduler swaps its default weights for ones fitted to you. Beside it: your skill mastery and a next-up list of overdue reviews and weak skills.',
        'Answers you save from AI Coach collect underneath.',
      ],
      primaryLabel: 'Done',
    },
  ],
};
