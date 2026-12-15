import { defineRoute } from '@linearbits/sdk';
import { prefetchMemoryAlphabetPage } from '@/shell/prefetchRouteChunks';
import { MEMORY_ALPHABET_PROMISE, pageTitle } from '@/lib/seo/site';

/**
 * The learner's own peg alphabet: a Memory companion surface, so it nests beside the house
 * rather than under it.
 */
export default defineRoute({
  id: 'memory-alphabet',
  path: '/learn/memory-alphabet',
  label: 'Memory alphabet',
  title: 'Memory alphabet — a picture for every digit and letter',
  load: () => prefetchMemoryAlphabetPage().then((m) => ({ default: m.MemoryAlphabetPage })),
  flags: { keys: ['learn', 'memory_alphabet'], feature: 'Memory alphabet' },
  core: 'learn',
  // Peg picks are choices from a fixed list, not learner prose, so the surface is replay-safe.
  analytics: 'memory_alphabet',
  nav: { items: ['memory-alphabet'], navigators: { enterMemoryAlphabet: '' }, learnMode: true },
  seo: {
    index: {
      key: 'learn-memory-alphabet',
      title: pageTitle('Memory alphabet'),
      description: MEMORY_ALPHABET_PROMISE,
      summary: `Memory alphabet: ${MEMORY_ALPHABET_PROMISE}`,
      changefreq: 'monthly',
      priority: 0.7,
      section: 'learn',
    },
  },
  prefetch: { boot: 'memory-alphabet', bootSubtree: true },
});
