import { defineRoute } from '@linearbits/sdk';

export default defineRoute({
  id: 'mobile',
  path: '/learn/mobile',
  label: 'Swipe',
  title: 'Mobile swipe practice',
  load: () => import('./MobileApp').then((m) => ({ default: m.MobileApp })),
  redirects: [{ from: '/mobile' }],
  flags: { keys: ['mobile'], feature: 'Mobile practice' },
  sync: true,
  core: 'mobile',
  analytics: 'mobile_practice',
  chrome: { sidebar: false, tabs: false },
  nav: { items: ['swipe'] },
  seo: {
    disallow: [
      { reason: 'mobile drill deck — session workspace' },
      { path: '/mobile', reason: 'legacy alias of the disallowed drill deck' },
    ],
  },
});
