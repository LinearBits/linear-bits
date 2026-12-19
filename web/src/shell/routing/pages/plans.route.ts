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
    disallow: [
      { reason: 'Practice hub — local or account session state' },
      { path: '/plans', reason: 'legacy alias of the disallowed Practice hub' },
      { path: '/company-prep', reason: 'merged into /learn/plans company playbooks' },
    ],
    noindexTitle: pageTitle('Practice'),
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
