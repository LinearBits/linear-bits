import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

/**
 * The code studio. Same product kill switch as `/learn`, so turning Learn off closes it too.
 * Crawlers may fetch it under the disallowed `/learn` only to read its `noindex`.
 */
export default defineRoute({
  id: 'workspace',
  path: '/learn/studio',
  label: 'Studio',
  load: () => import('./StudioRoute').then((m) => ({ default: m.StudioRoute })),
  eager: true,
  redirects: [{ from: '/workspace' }],
  flags: { keys: ['learn'], feature: 'Learn' },
  sync: true,
  core: 'learn',
  analytics: 'workspace',
  nav: { items: ['library'] },
  seo: {
    disallow: [{ path: '/workspace', reason: 'legacy alias of the disallowed code studio' }],
    noindexTitle: pageTitle('Studio'),
    crawlable: true,
  },
  prefetch: { boot: 'workspace', bootSubtree: true },
});
