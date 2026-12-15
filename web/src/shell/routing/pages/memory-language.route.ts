import { defineRoute } from '@linearbits/sdk';
import { MEMORY_LANGUAGE_PROMISE, pageTitle } from '@/lib/seo/site';

/**
 * The public Memory Language root and chapter pages (Memory Language suite). The quiz progress
 * store is a real `createServerSync` engine, but account hydrate runs only on `sync` routes, so
 * without it a learner who only visits this page keeps quiz progress on the device.
 */
export default defineRoute({
  id: 'memory-language',
  path: '/learn/memory-language',
  label: 'BigO City',
  title: 'BigO City — characters, rooms, and the memory-room field grammar',
  load: () =>
    import('@memory/reader/MemoryLanguagePage').then((m) => ({ default: m.MemoryLanguagePage })),
  nested: true,
  flags: { keys: ['learn', 'memory_language'], feature: 'BigO City' },
  sync: true,
  catalog: false,
  core: 'memory-language',
  analytics: 'memory_language',
  chrome: { sidebar: 'immersive' },
  nav: { items: ['memory-language'], navigators: { enterMemoryLanguage: '' } },
  seo: {
    index: {
      key: 'learn-memory-language',
      title: pageTitle('Memory language'),
      description: MEMORY_LANGUAGE_PROMISE,
      summary: `Memory language: ${MEMORY_LANGUAGE_PROMISE}`,
      changefreq: 'monthly',
      priority: 0.8,
      section: 'learn',
    },
  },
  prefetch: { boot: 'memory-language' },
});
