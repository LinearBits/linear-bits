import { defineRoute } from '@linearbits/sdk';

/**
 * Stripe plan checkout lands here so ads can count a confirmed Pro flip; it confirms
 * entitlements with the same sync as profile billing.
 */
export default defineRoute({
  id: 'subscribed',
  path: '/subscribed',
  label: 'Subscription',
  title: 'Subscription status',
  load: () => import('./SubscribedPage').then((m) => ({ default: m.SubscribedPage })),
  sync: true,
  analytics: 'subscribed',
  nav: { navigators: { enterSubscribed: '' } },
  seo: {
    disallow: 'checkout thank-you — session confirmation, not a marketing URL',
  },
});
