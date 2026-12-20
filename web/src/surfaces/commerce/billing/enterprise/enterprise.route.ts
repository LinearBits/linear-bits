import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

/** What a company pays for Pro, and where it buys. */
export default defineRoute({
  id: 'enterprise',
  path: '/enterprise',
  label: 'Enterprise',
  title: 'Enterprise — Pro for your company',
  load: () => import('./EnterprisePage').then((m) => ({ default: m.EnterprisePage })),
  flags: { keys: ['billing'], feature: 'Enterprise' },
  core: 'billing',
  analytics: 'enterprise',
  nav: { navigators: { enterEnterprise: '' } },
  seo: {
    index: {
      key: 'enterprise',
      title: pageTitle('Enterprise plan'),
      description:
        'Give every developer in your company LinearBits Pro on one bill. Pay per person up to a fixed maximum, then add as many people as you like at the same price.',
      summary: 'Pro for a whole company: per-person pricing with a fixed maximum.',
      changefreq: 'monthly',
      priority: 0.7,
      section: 'product',
    },
  },
  commands: [
    {
      id: 'nav:enterprise',
      title: 'Enterprise plan',
      hint: 'action',
      keywords: ['company', 'team', 'seats', 'enterprise', 'business', 'organization'],
    },
  ],
});
