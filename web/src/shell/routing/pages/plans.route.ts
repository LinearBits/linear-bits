import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

/**
 * A Learn surface with its own admin toggle: turning off either the product or the surface
 * closes the direct URL, not just the nav.
 */
export default defineRoute({
  id: 'plans',
  path: '/learn/plans',
  label: 'Practice',
  load: () => import('./StudioRoute').then((m) => ({ default: m.LearnStudioRoute })),
  eager: true,
  redirects: [{ from: '/plans' }],
  flags: { keys: ['learn', 'plans'], feature: 'Practice' },
  plan: { feature: 'plans', wall: false },
  sync: true,
  core: 'learn',
  analytics: 'learning_plans',
  nav: { items: ['plans'] },
  seo: {
    disallow: [
      { reason: 'Practice hub — local or account session state' },
      { path: '/plans', reason: 'legacy alias of the disallowed Practice hub' },
    ],
    noindexTitle: pageTitle('Practice'),
  },
  prefetch: { boot: 'plans' },
});
