import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'palaces',
  path: '/learn/memory/palaces',
  label: 'Memory Palaces',
  title: 'Memory Palaces — walkable 2D worlds & active recall',
  load: () => import('@memory/palaces/PalacesApp').then((m) => ({ default: m.PalacesApp })),
  router: true,
  nested: true,
  redirects: [{ from: '/erp/palaces', subtree: true }],
  flags: { keys: ['learn', 'memory_language'], feature: 'Memory Palaces' },
  core: 'memory-language',
  analytics: 'memory_language',
  chrome: { sidebar: 'rail', sidebarHidden: true, tabs: false },
  seo: {
    index: {
      key: 'learn-memory-palaces',
      title: pageTitle('Memory palaces'),
      description:
        'Walk through a memory palace room by room and recall the algorithm ideas you placed along the way.',
      summary: 'Practice recall by revisiting the places where you stored each idea.',
      changefreq: 'weekly',
      priority: 0.8,
      section: 'learn',
    },
  },
});
