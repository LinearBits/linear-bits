import { defineRoute } from '@linearbits/sdk';
import { prefetchPricingPage } from '@/shell/prefetchRouteChunks';
import { LEARNING_ACCESS_CLAIM, pageTitle } from '@/lib/seo/site';

/**
 * Public pricing reads the store catalog without starting learner sync.
 */
export default defineRoute({
  id: 'pricing',
  path: '/pricing',
  label: 'Pricing',
  title: 'Pricing — plans & billing',
  load: () => prefetchPricingPage().then((m) => ({ default: m.PricingPage })),
  redirects: [{ from: '/store' }],
  flags: { keys: ['billing'], feature: 'Pricing' },
  catalog: true,
  core: 'billing',
  analytics: 'pricing',
  chrome: { sidebar: false, tabs: false, marketing: true },
  nav: { items: ['pricing'], navigators: { enterPricing: '', enterStore: '' } },
  seo: {
    index: {
      key: 'pricing',
      title: pageTitle('Pricing'),
      description:
        'Learn with free problems, solutions, Memory Rooms, and recall. Pro adds hosted code execution, learning saved to your account, AI coaching, and managed Jobs tools.',
      summary: `Plan comparison and prices. ${LEARNING_ACCESS_CLAIM}`,
      changefreq: 'monthly',
      priority: 0.8,
      section: 'product',
    },
    disallow: [{ path: '/store', reason: 'legacy alias of /pricing, which is the indexable one' }],
  },
  prefetch: { boot: 'pricing' },
});
