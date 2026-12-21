import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

/**
 * A Learn surface with its own admin toggle: turning off either the product or the surface
 * closes the direct URL, not just the nav. The formerly indexed `/company-prep` 301s here, so
 * crawlers may fetch it under the disallowed `/learn` to read its `noindex`.
 */
export default defineRoute({
  id: 'plans',
  path: '/learn/plans',
  label: 'Practice',
  load: () => import('./StudioRoute').then((m) => ({ default: m.LearnStudioRoute })),
  eager: true,
  redirects: [{ from: '/plans' }, { from: '/company-prep' }],
  flags: { keys: ['learn', 'plans'], feature: 'Practice' },
  plan: { feature: 'plans', wall: false },
  sync: true,
  core: 'learn',
  analytics: 'learning_plans',
  nav: {
    items: ['plans'],
    navigators: { enterCompanyPrep: '' },
  },
  seo: {
    disallow: [{ path: '/plans', reason: 'legacy alias of the unlisted Practice hub' }],
    noindexTitle: pageTitle('Practice'),
    crawlable: true,
  },
  prefetch: { boot: 'plans' },
  commands: [
    {
      id: 'nav:company-prep',
      title: 'Company Prep',
      hint: 'action',
      keywords: [
        'company',
        'meta',
        'google',
        'amazon',
        'bloomberg',
        'uber',
        'interview prep',
        'on-site',
      ],
    },
  ],
});
