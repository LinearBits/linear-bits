import { defineRoute } from '@linearbits/sdk';

/**
 * Landed on from an email link carrying a one-time token, which it strips from the URL on read.
 */
export default defineRoute({
  id: 'redeem',
  path: '/redeem',
  label: 'Claim free access',
  title: 'Claim your free access',
  load: () => import('./RedeemGiftPage').then((m) => ({ default: m.RedeemGiftPage })),
  analytics: 'gift_redemption',
  chrome: { header: false },
  seo: {
    disallow: 'tokenized gift-redemption flow',
  },
});
