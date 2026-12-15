import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'company-prep',
  path: '/company-prep',
  label: 'Company Prep',
  title: 'Company Prep',
  load: () => import('./CompanyPortalPage').then((m) => ({ default: m.CompanyPortalPage })),
  analytics: 'landing',
  chrome: { sidebar: 'rail', tabs: false, marketing: true },
  nav: { navigators: { enterCompanyPrep: '' } },
  seo: {
    index: {
      key: 'company-prep',
      title: pageTitle('Coding interview practice by company'),
      description:
        'Explore suggested study plans for Meta, Google, Amazon, Bloomberg and Uber. Pick a topic and practice with a coding example.',
      summary: 'Suggested topics and examples for coding interview practice by company.',
      changefreq: 'monthly',
      priority: 0.8,
      section: 'product',
    },
  },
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
