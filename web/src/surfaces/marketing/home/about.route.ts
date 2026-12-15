import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'about',
  path: '/about',
  label: 'About',
  title: 'About LinearBits',
  load: () => import('./AboutPage').then((m) => ({ default: m.AboutPage })),
  analytics: 'about',
  chrome: { sidebar: false, tabs: false, marketing: true },
  nav: { navigators: { enterAbout: '' } },
  seo: {
    index: {
      key: 'about',
      title: pageTitle('About'),
      description:
        'About LinearBits: a memory system for interview algorithms — rooms you can picture, notes-away recall, and review that lasts until interview day.',
      summary:
        'Company profile, mission, product principles, and the memory-first method behind LinearBits.',
      changefreq: 'monthly',
      priority: 0.5,
      section: 'product',
    },
  },
});
