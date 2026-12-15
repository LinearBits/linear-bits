import { defineRoute } from '@linearbits/sdk';

/**
 * Landed on from an email link carrying a one-time token, which it strips from the URL on read.
 */
export default defineRoute({
  id: 'activate',
  path: '/activate',
  label: 'Activate account',
  title: 'Activate your account',
  load: () => import('./ActivateAccountPage').then((m) => ({ default: m.ActivateAccountPage })),
  analytics: 'account_activation',
  chrome: { header: false },
  seo: {
    disallow: 'tokenized account-activation flow',
  },
});
