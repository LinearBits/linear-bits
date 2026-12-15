import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'learn-memory',
  path: '/learn/memory',
  label: 'Memory System',
  title: 'Memory System',
  load: () => import('./MemorySystemPage').then((m) => ({ default: m.MemorySystemPage })),
  flags: { keys: ['learn', 'memory_language'], feature: 'Memory System' },
  core: 'memory-language',
  analytics: 'memory_language',
  chrome: { sidebar: 'rail', tabs: false },
  seo: {
    index: {
      key: 'learn-memory',
      title: pageTitle('Memory system'),
      description:
        'Explore BigO City, revisit problems in illustrated rooms and use mind maps to connect coding patterns.',
      summary: 'Choose a city district, a memory palace, a room, or a mind map to practice recall.',
      changefreq: 'weekly',
      priority: 0.8,
      section: 'learn',
    },
  },
});
