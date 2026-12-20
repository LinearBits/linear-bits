import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

/** `/pro` lists every Pro feature; `/pro/<feature>` explains one and opens it. */
export default defineRoute({
  id: 'pro',
  path: '/pro',
  label: 'Pro features',
  title: 'Pro features',
  load: () => import('./ProPage').then((m) => ({ default: m.ProPage })),
  nested: true,
  flags: { keys: ['billing'], feature: 'Pro features' },
  core: 'billing',
  analytics: 'pro_features',
  nav: { items: ['pro'], navigators: { enterPro: '' } },
  seo: {
    index: {
      key: 'pro',
      title: pageTitle('Pro features'),
      description:
        'What Pro adds to free learning: hosted runs, Debug Trace, AI Coach, practice plans, company loops, Depth Rooms, and learning saved to your account.',
      summary: 'Every Pro feature, what Free includes instead, and how to use it.',
      changefreq: 'monthly',
      priority: 0.6,
      section: 'product',
    },
  },
  commands: [
    {
      id: 'nav:pro-features',
      title: 'Pro features',
      hint: 'action',
      keywords: ['pro', 'upgrade', 'plan', 'benefits', 'perks', 'allowance', 'limits'],
    },
  ],
});
