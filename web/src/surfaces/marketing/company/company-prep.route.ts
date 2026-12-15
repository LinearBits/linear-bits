import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'company-prep',
  path: '/company-prep',
  label: 'Company Prep',
  title: 'Company DSA Interview Patterns',
  load: () => import('./CompanyPortalPage').then((m) => ({ default: m.CompanyPortalPage })),
  analytics: 'landing',
  chrome: { sidebar: 'rail', tabs: false, marketing: true },
  nav: { navigators: { enterCompanyPrep: '' } },
  seo: {
    index: {
      key: 'company-prep',
      title: pageTitle('Company-specific DSA pattern prep'),
      description:
        'Targeted algorithmic invariant distributions for Meta, Google, Amazon, Bloomberg, and Uber on-site technical interviews.',
      summary: 'Company-specific DSA pattern focus and the memory rooms to walk for each pattern.',
      changefreq: 'monthly',
      priority: 0.8,
      section: 'product',
    },
  },
  commands: [
    {
      id: 'nav:company-prep',
      title: 'Company Interview Portals',
      hint: 'action',
      keywords: [
        'company',
        'meta',
        'google',
        'amazon',
        'citadel',
        'uber',
        'interview prep',
        'on-site',
      ],
    },
  ],
});
