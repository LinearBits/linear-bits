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
        'Learn how LinearBits uses Memory Rooms, coding practice, and spaced reviews to help engineers prepare for technical interviews.',
      summary:
        'Why we built LinearBits and how visual examples, coding practice, and review work together.',
      changefreq: 'monthly',
      priority: 0.5,
      section: 'product',
    },
  },
});
