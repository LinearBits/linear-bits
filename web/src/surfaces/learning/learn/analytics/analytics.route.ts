import { defineRoute } from '@linearbits/sdk';
import { prefetchAnalyticsPage } from '@/shell/prefetchRouteChunks';

export default defineRoute({
  id: 'analytics',
  path: '/learn/analytics',
  label: 'Analytics',
  title: 'Learning Analytics & Mastery — cognitive telemetry and credentials',
  load: () => prefetchAnalyticsPage().then((m) => ({ default: m.AnalyticsPage })),
  flags: { keys: ['learn', 'learning_analytics'], feature: 'Learning Analytics' },
  sync: true,
  core: 'learn',
  analytics: 'learning_analytics',
  nav: { items: ['analytics'], navigators: { enterAnalytics: '' }, learnMode: true },
  seo: {
    noindexTitle: 'Analytics · LinearBits',
    disallow: [{ path: '/learn/analytics', reason: 'learner analytics — per-account telemetry' }],
  },
});
