import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'terms',
  path: '/terms',
  label: 'Terms of Service',
  load: () => import('./LegalPageRoute').then((m) => ({ default: m.TermsPage })),
  analytics: 'published_page',
  chrome: { sidebar: false, tabs: false, marketing: true },
  seo: {
    index: {
      key: 'terms',
      title: pageTitle('Terms of service'),
      description:
        'The terms and conditions that govern use of LinearBits websites and services.',
      summary: 'Terms of service.',
      changefreq: 'yearly',
      priority: 0.3,
      section: 'optional',
    },
  },
});
