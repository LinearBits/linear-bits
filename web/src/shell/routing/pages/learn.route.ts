import { defineRoute } from '@linearbits/sdk';

/**
 * The Learning Studio shell (StudioTopBar + HubSpineBar) with the dashboard as its hub page.
 */
export default defineRoute({
  id: 'learn',
  path: '/learn',
  label: 'My Learning Studio',
  title: 'My Learning',
  load: () => import('./StudioRoute').then((m) => ({ default: m.LearnStudioRoute })),
  eager: true,
  flags: { keys: ['learn'], feature: 'Learn' },
  sync: true,
  core: 'learn',
  analytics: 'learning_dashboard',
  nav: { items: ['my-learning'] },
  seo: {
    disallow: 'learner dashboard — per-account state',
  },
  prefetch: { boot: 'learn' },
});
