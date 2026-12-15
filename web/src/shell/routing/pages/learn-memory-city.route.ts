import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'big-o-city',
  path: '/learn/memory/city',
  label: 'Big O City 3D',
  title: 'Big O City 3D — interactive algorithm districts & room library',
  load: () => import('@memory/city/CityApp').then((m) => ({ default: m.CityApp })),
  router: true,
  nested: true,
  redirects: [{ from: '/erp/big-o-city', subtree: true }],
  flags: { keys: ['learn', 'memory_language'], feature: 'Big O City' },
  core: 'memory-language',
  analytics: 'memory_language',
  chrome: { sidebar: 'rail', sidebarHidden: true, tabs: false },
  seo: {
    index: {
      key: 'learn-memory-city',
      title: pageTitle('BigO City'),
      description:
        'Explore algorithm districts, browse illustrated memory rooms, and read the Memory Language guide.',
      summary: 'Visit Big O City to connect algorithms with familiar places and visual cues.',
      changefreq: 'weekly',
      priority: 0.8,
      section: 'learn',
    },
  },
});
