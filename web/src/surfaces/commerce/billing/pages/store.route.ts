import { defineRoute } from '@linearbits/sdk';
import { prefetchPricingPage } from '@/shell/prefetchRouteChunks';

/**
 * Chrome name for the legacy `/store` alias, which opens the pricing page; `STORE_LABEL` in
 * `lib/chrome/landingCta.ts` reads it.
 */
export default defineRoute({
  id: 'store',
  path: '/store',
  label: 'Plans',
  title: 'Pricing',
  load: () => prefetchPricingPage().then((m) => ({ default: m.PricingPage })),
  flags: { keys: ['billing'], feature: 'Plans & unlocks' },
  sync: true,
  core: 'billing',
  analytics: 'store',
  nav: { items: ['store'], navigators: { enterStore: '' } },
  seo: {
    disallow: 'authenticated checkout',
  },
});
