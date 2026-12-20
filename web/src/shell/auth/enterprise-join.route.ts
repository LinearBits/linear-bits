import { defineRoute } from '@linearbits/sdk';

/**
 * Landed on from an email link carrying a one-time token, which it strips from the URL on read.
 */
export default defineRoute({
  id: 'enterprise-join',
  path: '/enterprise/join',
  label: 'Join your company',
  title: 'Join your company',
  load: () => import('./JoinCompanyPage').then((m) => ({ default: m.JoinCompanyPage })),
  analytics: 'enterprise_join',
  chrome: { header: false },
  seo: {
    disallow: 'tokenized company invitation flow',
  },
});
