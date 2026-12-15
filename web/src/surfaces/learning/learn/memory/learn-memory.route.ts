import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'learn-memory',
  path: '/learn/memory',
  label: 'Memory System',
  title: 'Memory System — Big O City, Memory Palaces & Mind Maps',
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
        'Explore Big O City, build memory palaces, and connect algorithm ideas with mind maps and illustrated rooms.',
      summary: 'Choose a city district, a memory palace, a room, or a mind map to practice recall.',
      changefreq: 'weekly',
      priority: 0.8,
      section: 'learn',
    },
  },
});
