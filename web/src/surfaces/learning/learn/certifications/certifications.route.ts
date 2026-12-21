import { defineRoute } from '@linearbits/sdk';
import { prefetchCertificationsPage } from '@/shell/prefetchRouteChunks';
import { CERTIFICATIONS_PROMISE, pageTitle } from '@/lib/seo/site';

/**
 * Standing is computed from learner progress stores, so account sync must run before the page
 * counts anything.
 */
export default defineRoute({
  id: 'certifications',
  path: '/learn/certifications',
  label: 'Certifications',
  load: () => prefetchCertificationsPage().then((m) => ({ default: m.CertificationsPage })),
  flags: { keys: ['learn', 'certifications'], feature: 'Certifications' },
  sync: true,
  core: 'certifications',
  analytics: 'certifications',
  nav: { items: ['certifications'] },
  seo: {
    index: {
      key: 'learn-certifications',
      title: pageTitle('Certifications'),
      description: CERTIFICATIONS_PROMISE,
      summary:
        'Practice DSA tracks free with progress saved in this browser. Pro saves progress to your account and supports shareable awards after verified solves, courses, streaks, and reviews.',
      changefreq: 'weekly',
      priority: 0.6,
      section: 'learn',
    },
  },
  prefetch: { boot: 'certifications' },
});
