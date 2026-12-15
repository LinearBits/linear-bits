import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'showcase',
  path: '/showcase',
  label: 'Sample Memory House profiles',
  title: 'Sample Memory House profiles',
  load: () =>
    import('./MemoryHouseShowcasePage').then((m) => ({ default: m.MemoryHouseShowcasePage })),
  analytics: 'landing',
  chrome: { sidebar: false, tabs: false, marketing: true },
  nav: { navigators: { enterShowcase: '' } },
  seo: {
    index: {
      key: 'showcase',
      title: pageTitle('Sample memory house profiles'),
      description:
        'Explore fictional study profiles in BigO City. Compare practice streaks, recall times and examples of how learners use Memory Rooms.',
      summary: 'Illustrative sample profiles with practice stats and featured rooms.',
      changefreq: 'weekly',
      priority: 0.8,
      section: 'product',
    },
  },
});
