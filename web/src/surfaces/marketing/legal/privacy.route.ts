import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'privacy',
  path: '/privacy',
  label: 'Privacy Policy',
  load: () => import('./LegalPageRoute').then((m) => ({ default: m.PrivacyPage })),
  analytics: 'published_page',
  chrome: { sidebar: false, tabs: false, marketing: true },
  seo: {
    index: {
      key: 'privacy',
      title: pageTitle('Privacy policy'),
      description: 'What LinearBits collects, why, and how to have it removed.',
      summary: 'Privacy policy, including analytics and consent handling.',
      changefreq: 'yearly',
      priority: 0.3,
      section: 'optional',
    },
  },
});
